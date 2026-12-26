from __future__ import annotations

import base64
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from pathlib import Path
import secrets
import sys
import threading
import time
from types import SimpleNamespace

from fastapi.testclient import TestClient
from langgraph.checkpoint.memory import InMemorySaver
import pytest
from sqlalchemy import create_engine, func, select
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import QueuePool

PROJECT_ROOT = Path(__file__).resolve().parents[1]
BACKEND_DIR = PROJECT_ROOT / "backend"
SCRIPTS_DIR = PROJECT_ROOT / "scripts"
for path_str in (str(BACKEND_DIR), str(SCRIPTS_DIR)):
    if path_str not in sys.path:
        sys.path.insert(0, path_str)

from app.agents.policy_agent import validate_intake_policy  # noqa: E402
from app.api.intake_routes import (  # noqa: E402
    get_checkpoint_manager,
    get_intake_llm_client,
    get_intake_settings,
    get_langsmith_trace_manager,
)
from app.core.config import DEFAULT_RAW_DIR, Settings, settings as live_settings  # noqa: E402
from app.core.security import ActorContext, create_access_token  # noqa: E402
from app.db.base import Base  # noqa: E402
from app.db.checkpointer import CheckpointManager, build_checkpoint_serializer  # noqa: E402
from app.db.models import AuditEvent, Grievance, HistoricalGrievance, IntakeSession, PrecedentLink  # noqa: E402
from app.db.session import build_engine, get_db  # noqa: E402
from app.main import create_application  # noqa: E402
from app.services.grievance_service import create_confirmed_grievance  # noqa: E402
from app.services.intake_session_service import (  # noqa: E402
    IntakeLeaseLostError,
    acquire_intake_clarification_lease,
    acquire_intake_confirmation_lease,
    commit_fenced_clarification_sync,
    renew_intake_lease,
    restore_intake_session_status_if_locked,
)
from app.services.langsmith_service import LangSmithTraceManager  # noqa: E402
from app.services.llm_client import GeminiStructuredClient  # noqa: E402
from app.workflows.fenced_checkpointer import ensure_fenced_checkpointer  # noqa: E402
from import_data import import_data  # noqa: E402


class _IsolatedCheckpointerManager:
    def __init__(self, key_b64: str) -> None:
        self._saver = InMemorySaver(
            serde=build_checkpoint_serializer(
                Settings(_env_file=None, checkpoint_encryption_key=key_b64),
                require_encryption=True,
            )
        )

    def get_checkpointer(self):
        return self._saver

    def shutdown(self) -> None:
        return None


@pytest.fixture()
def lease_env(tmp_path: Path):
    db_file = tmp_path / "phase2_step3_1.db"
    db_url = f"sqlite:///{db_file.as_posix()}"
    import_data(raw_dir=DEFAULT_RAW_DIR, database_url=db_url)
    engine = create_engine(
        db_url,
        poolclass=QueuePool,
        pool_size=4,
        max_overflow=2,
        pool_timeout=10.0,
        connect_args={"check_same_thread": False},
        future=True,
    )
    Base.metadata.create_all(bind=engine)
    TestingSession = sessionmaker(bind=engine, autoflush=False, autocommit=False, future=True)

    key_b64 = base64.urlsafe_b64encode(secrets.token_bytes(32)).decode("ascii")
    test_settings = Settings(
        _env_file=None,
        app_env="development",
        database_url="",
        gemini_api_key="fake-step3-1-key",
        auth_secret_key="phase2-step3-1-secret",
        checkpoint_encryption_key=key_b64,
        langchain_tracing_v2=False,
        sla_sweep_enabled=False,
        rate_limit_enabled=False,
        intake_lease_ttl_seconds=30.0,
        intake_lease_renew_interval_seconds=10.0,
    )
    local_app = create_application(test_settings, db_engine=engine)
    mgr = _IsolatedCheckpointerManager(key_b64)

    def _override_get_db():
        session = TestingSession()
        try:
            yield session
        finally:
            session.close()

    local_app.dependency_overrides[get_db] = _override_get_db
    local_app.dependency_overrides[get_checkpoint_manager] = lambda: mgr
    local_app.dependency_overrides[get_intake_settings] = lambda: test_settings
    local_app.dependency_overrides[get_intake_llm_client] = lambda: None
    local_app.dependency_overrides[get_langsmith_trace_manager] = lambda: LangSmithTraceManager(
        app_settings=test_settings
    )
    try:
        yield local_app, engine, TestingSession, test_settings, mgr
    finally:
        local_app.dependency_overrides.clear()
        engine.dispose()


def _citizen_headers(auth_secret: str, actor_id: str = "cit-31", session_id: str = "sess-31") -> dict[str, str]:
    token = create_access_token(
        actor_type="CITIZEN",
        actor_id=actor_id,
        session_id=session_id,
        auth_secret=auth_secret,
    )
    return {"Authorization": f"Bearer {token}"}


def _start_intake(client: TestClient, hdr: dict[str, str], text: str = "Streetlight outage.") -> dict:
    resp = client.post(
        "/api/intake/text",
        headers=hdr,
        json={"text": text, "language_hint": "en"},
    )
    assert resp.status_code == 200
    return resp.json()


def test_confirmation_crash_recovery_and_simultaneous_takeover(lease_env):
    """Scenarios 1, 2, 8, 10: Crash in CONFIRMING is blocked while active, recovered once expired without duplicates."""
    local_app, _engine, TestingSession, test_settings, _mgr = lease_env
    hdr = _citizen_headers(test_settings.auth_secret_key, "cit-c1", "sess-c1")

    with TestClient(local_app) as client:
        draft = _start_intake(client, hdr)
        req_id = draft["request_id"]
        orig_status = draft["status"]

        # Scenario 1: Simulate worker crashing immediately after committing CONFIRMING lease
        with TestingSession() as db:
            row = db.get(IntakeSession, req_id)
            assert row is not None
            row.prior_status = orig_status
            row.status = "CONFIRMING"
            row.lease_token = "crashed-confirm-tok-1"
            row.lease_owner = "crashed-worker-pid-100"
            row.lease_expires_at = datetime.now(timezone.utc) + timedelta(seconds=30)
            db.commit()

        # Active unexpired lease blocks concurrent confirmation cleanly with 409
        active_blocked = client.post(
            f"/api/intake/{req_id}/confirm",
            headers=hdr,
            json={"confirmed": True, "language": "en", "draft": draft["draft"]},
        )
        assert active_blocked.status_code == 409

        # Expire the abandoned CONFIRMING lease (worker terminated permanently)
        with TestingSession() as db:
            row = db.get(IntakeSession, req_id)
            assert row is not None
            row.lease_expires_at = datetime.now(timezone.utc) - timedelta(seconds=5)
            db.commit()

        # Scenarios 2, 8, 10: Two workers simultaneously attempt expired-lease recovery -> [200, 409], 1 grievance
        barrier = threading.Barrier(2)

        def _recover(_idx: int):
            barrier.wait(timeout=5)
            return client.post(
                f"/api/intake/{req_id}/confirm",
                headers=hdr,
                json={"confirmed": True, "language": "en", "draft": draft["draft"]},
            )

        with ThreadPoolExecutor(max_workers=2) as pool:
            responses = list(pool.map(_recover, range(2)))

        codes = sorted(r.status_code for r in responses)
        assert codes == [200, 409]

        ok_data = next(r for r in responses if r.status_code == 200).json()
        with TestingSession() as db:
            row = db.get(IntakeSession, req_id)
            assert row is not None
            assert row.status == "SUBMITTED"
            assert row.grievance_id == ok_data["grievance_id"]
            assert row.lease_token is None
            assert row.lease_expires_at is None
            assert row.prior_status is None
            assert db.scalar(select(func.count(Grievance.grievance_id))) == 1

        # Replay after recovery returns exact same grievance with zero duplicates
        replay = client.post(
            f"/api/intake/{req_id}/confirm",
            headers=hdr,
            json={"confirmed": True, "language": "en", "draft": draft["draft"]},
        )
        assert replay.status_code == 200
        assert replay.json()["grievance_id"] == ok_data["grievance_id"]
        with TestingSession() as db:
            assert db.scalar(select(func.count(Grievance.grievance_id))) == 1


def test_confirmation_crash_after_grievance_commit_recovers_existing_without_duplicate_side_effects(lease_env):
    """Scenario 9 & 10: If Grievance committed before crash (linked or unlinked), retry recovers without side effects."""
    local_app, _engine, TestingSession, test_settings, _mgr = lease_env
    hdr = _citizen_headers(test_settings.auth_secret_key, "cit-c9", "sess-c9")

    with TestClient(local_app) as client:
        draft = _start_intake(client, hdr, "Broken water pipeline in Shivaji Nagar.")
        req_id = draft["request_id"]

        # Case A: Worker crashed after creating Grievance(idempotency_key=req_id) before linking IntakeSession
        with TestingSession() as db:
            created = create_confirmed_grievance(
                db,
                actor=ActorContext(actor_type="AI_SYSTEM", actor_id="langgraph_intake_coordinator"),
                citizen_session_id="sess-c9",
                original_text="Broken water pipeline in Shivaji Nagar.",
                normalised_text="Broken water pipeline in Shivaji Nagar.",
                language="en",
                category_id="C001",
                broad_location_taluka="Nanded",
                broad_location_locality="Shivaji Nagar",
                urgency="high",
                confidence=0.9,
                citizen_confirmed=True,
                idempotency_key=req_id,
            )
            hist_id = db.scalar(select(HistoricalGrievance.grievance_id))
            assert hist_id is not None
            db.add(
                PrecedentLink(
                    grievance_id=created.grievance_id,
                    historical_case_id=hist_id,
                    similarity_score=0.88,
                    evidence_summary="Seeded historical precedent link.",
                )
            )
            row = db.get(IntakeSession, req_id)
            assert row is not None
            row.status = "CONFIRMING"
            row.prior_status = "POLICY_APPROVED"
            row.lease_token = "crashed-post-grievance-tok"
            row.lease_expires_at = datetime.now(timezone.utc) - timedelta(seconds=10)
            db.commit()
            gid = created.grievance_id
            pub_ref = created.public_reference
            audit_count_before = db.scalar(select(func.count(AuditEvent.event_id)))

        # Subsequent confirm recovers exact existing grievance cleanly
        recover = client.post(
            f"/api/intake/{req_id}/confirm",
            headers=hdr,
            json={"confirmed": True, "language": "en", "draft": draft["draft"]},
        )
        assert recover.status_code == 200
        assert recover.json()["grievance_id"] == gid
        assert recover.json()["public_reference"] == pub_ref

        with TestingSession() as db:
            row = db.get(IntakeSession, req_id)
            assert row is not None and row.grievance_id == gid and row.status == "SUBMITTED"
            assert db.scalar(select(func.count(Grievance.grievance_id))) == 1
            assert (
                db.scalar(
                    select(func.count(PrecedentLink.id)).where(
                        PrecedentLink.grievance_id == gid
                    )
                )
                == 1
            )
            assert db.scalar(select(func.count(AuditEvent.event_id))) == audit_count_before


def test_clarification_crash_recovery_preserves_history_and_handles_unsynced_checkpoint(lease_env):
    """Scenarios 3, 4, 8, 13: Abandoned CLARIFYING leases recover safely and preserve all clarification turns."""
    local_app, _engine, TestingSession, test_settings, mgr = lease_env
    hdr = _citizen_headers(test_settings.auth_secret_key, "cit-cl1", "sess-cl1")

    with TestClient(local_app) as client:
        draft = _start_intake(client, hdr, "Streetlights are dark.")
        req_id = draft["request_id"]

        # Turn 1 completes normally
        t1 = client.post(
            f"/api/intake/{req_id}/clarify",
            headers=hdr,
            json={"response_text": "Near Vazirabad Road"},
        )
        assert t1.status_code == 200
        assert t1.json()["clarification_turn_count"] == 1

        # Scenario 3: Worker crashes immediately after claiming CLARIFYING lease on Turn 2
        with TestingSession() as db:
            row = db.get(IntakeSession, req_id)
            assert row is not None
            row.prior_status = row.status
            row.status = "CLARIFYING"
            row.lease_token = "crashed-clarify-tok"
            row.lease_owner = "crashed-pid-202"
            row.lease_expires_at = datetime.now(timezone.utc) + timedelta(seconds=30)
            db.commit()

        # Unexpired active CLARIFYING lease blocks takeover
        assert (
            client.post(
                f"/api/intake/{req_id}/clarify",
                headers=hdr,
                json={"response_text": "Should block while active"},
            ).status_code
            == 409
        )

        # Expire CLARIFYING lease
        with TestingSession() as db:
            row = db.get(IntakeSession, req_id)
            assert row is not None
            row.lease_expires_at = datetime.now(timezone.utc) - timedelta(seconds=5)
            db.commit()

        # Scenario 8 & 4: Two workers race expired clarification takeover -> [200, 409]
        barrier = threading.Barrier(2)

        def _takeover(_i: int):
            barrier.wait(timeout=5)
            return client.post(
                f"/api/intake/{req_id}/clarify",
                headers=hdr,
                json={"response_text": "Ward 6 since 2026-12-24"},
            )

        with ThreadPoolExecutor(max_workers=2) as pool:
            resps = list(pool.map(_takeover, range(2)))

        assert sorted(r.status_code for r in resps) == [200, 409]
        ok_t2 = next(r for r in resps if r.status_code == 200).json()
        assert ok_t2["clarification_turn_count"] == 2
        ckpt_t2 = mgr.get_checkpointer().get_tuple({"configurable": {"thread_id": req_id}})
        assert ckpt_t2 is not None
        history = ckpt_t2.checkpoint["channel_values"]["clarification_history"]
        citizen_entries = [entry for entry in history if entry.get("role") == "citizen"]
        assert len(citizen_entries) == 2
        assert any("Vazirabad" in str(entry) for entry in citizen_entries)
        assert any("Ward 6" in str(entry) for entry in citizen_entries)

        # Simulate crash *after* checkpoint advanced (turn 2 saved) BEFORE Scope 3 synced IntakeSession
        with TestingSession() as db:
            row = db.get(IntakeSession, req_id)
            assert row is not None
            row.clarification_round = 1  # out-of-sync older DB round
            row.prior_status = "CLARIFICATION_REQUIRED"
            row.status = "CLARIFYING"
            row.lease_token = "crashed-post-ckpt-tok"
            row.lease_expires_at = datetime.now(timezone.utc) - timedelta(seconds=5)
            db.commit()

        # Turn 3 recovers expired unsynced lease, reconciles turn 2, preserves Turn 1+2+3 history
        t3 = client.post(
            f"/api/intake/{req_id}/clarify",
            headers=hdr,
            json={"response_text": "Near Railway Station gate"},
        )
        assert t3.status_code == 200
        t3_data = t3.json()
        assert t3_data["clarification_turn_count"] == 3
        ckpt_t3 = mgr.get_checkpointer().get_tuple({"configurable": {"thread_id": req_id}})
        assert ckpt_t3 is not None
        history_3 = ckpt_t3.checkpoint["channel_values"]["clarification_history"]
        citizen_entries_3 = [entry for entry in history_3 if entry.get("role") == "citizen"]
        assert len(citizen_entries_3) == 3
        assert any("Vazirabad" in str(entry) for entry in citizen_entries_3)
        assert any("Ward 6" in str(entry) for entry in citizen_entries_3)
        assert any("Railway Station" in str(entry) for entry in citizen_entries_3)


def test_stale_worker_fenced_from_http_resume_db_sync_policy_and_checkpoint(lease_env):
    """Scenarios 5, 6, 7: Obsolete worker is fenced out of DB sync, rollback, policy update, and checkpoint writes."""
    local_app, engine, TestingSession, test_settings, mgr = lease_env
    hdr = _citizen_headers(test_settings.auth_secret_key, "cit-fence", "sess-fence")
    actor = ActorContext(actor_type="CITIZEN", actor_id="cit-fence", session_id="sess-fence")

    with TestClient(local_app) as client:
        draft = _start_intake(client, hdr, "Drainage overflow reported.")
        req_id = draft["request_id"]

    # Scenario 6 & 7 direct fencing checks
    with TestingSession() as db:
        lease_a = acquire_intake_clarification_lease(
            db,
            request_id=req_id,
            actor=actor,
            lease_ttl_seconds=0.1,
            now=datetime.now(timezone.utc) - timedelta(seconds=10),
        )

    # Worker B recovers expired lease_a cleanly
    with TestingSession() as db:
        lease_b = acquire_intake_clarification_lease(
            db,
            request_id=req_id,
            actor=actor,
            lease_ttl_seconds=30.0,
        )
        assert lease_b.recovered_stale_lease is True
        assert lease_b.lease_token != lease_a.lease_token

    # Scenario 6: Old Worker A attempts Scope 3 DB sync with obsolete token -> IntakeLeaseLostError (409)
    with TestingSession() as db:
        with pytest.raises(IntakeLeaseLostError):
            commit_fenced_clarification_sync(
                db,
                request_id=req_id,
                actor=actor,
                lease_token=lease_a.lease_token,
                expected_round=lease_a.current_round,
                state_values={"status": "POLICY_APPROVED", "clarification_turn_count": 1},
            )
        db.rollback()

    # Old Worker A attempts rollback/restore with obsolete token -> ignored (Worker B remains intact)
    with TestingSession() as db:
        reverted = restore_intake_session_status_if_locked(
            db,
            request_id=req_id,
            lease_token=lease_a.lease_token,
            expected_inflight_status="CLARIFYING",
            restore_status=lease_a.prior_status,
        )
        assert reverted is False

    # Old Worker A attempts policy DB update with obsolete token -> IntakeLeaseLostError
    with TestingSession() as db:
        with pytest.raises(IntakeLeaseLostError):
            validate_intake_policy(
                db,
                state={"request_id": req_id, "original_text": "Drainage", "classification_confidence": 0.9},
                actor=actor,
                app_settings=test_settings,
                commit_audit=False,
                lease_token=lease_a.lease_token,
            )
        db.rollback()

    # Scenario 7: Old Worker A attempts checkpoint persistence using obsolete token -> IntakeLeaseLostError
    fenced_saver = ensure_fenced_checkpointer(mgr.get_checkpointer())
    before_tuples = list(fenced_saver.list({"configurable": {"thread_id": req_id}}))
    with pytest.raises(IntakeLeaseLostError):
        fenced_saver.put(
            {
                "configurable": {
                    "thread_id": req_id,
                    "checkpoint_ns": "",
                    "checkpoint_id": "stale-parent",
                    "lease_token": lease_a.lease_token,
                    "lease_expected_statuses": ("CLARIFYING",),
                    "lease_db_bind": engine,
                }
            },
            {
                "v": 1,
                "id": "stale-ckpt-should-fail",
                "ts": datetime.now(timezone.utc).isoformat(),
                "channel_values": {"clarification_turn_count": 99},
                "channel_versions": {},
                "versions_seen": {},
            },
            {"source": "loop", "step": 99, "writes": {}},
            {},
        )
    with pytest.raises(IntakeLeaseLostError):
        fenced_saver.put_writes(
            {
                "configurable": {
                    "thread_id": req_id,
                    "checkpoint_ns": "",
                    "checkpoint_id": "stale-parent",
                    "lease_token": lease_a.lease_token,
                    "lease_expected_statuses": ("CLARIFYING",),
                    "lease_db_bind": engine,
                }
            },
            [("clarification_turn_count", 99)],
            task_id="stale-task",
        )
    after_tuples = list(fenced_saver.list({"configurable": {"thread_id": req_id}}))
    assert len(after_tuples) == len(before_tuples)

    # Verify Worker B STILL holds active lease cleanly
    with TestingSession() as db:
        row = db.get(IntakeSession, req_id)
        assert row is not None
        assert row.status == "CLARIFYING"
        assert row.lease_token == lease_b.lease_token
        assert restore_intake_session_status_if_locked(
            db,
            request_id=req_id,
            lease_token=lease_b.lease_token,
            expected_inflight_status="CLARIFYING",
            restore_status=lease_b.prior_status,
        ) is True

    # Scenario 5: End-to-end HTTP delayed Worker A resumes after Worker B takes over -> Worker A gets 409
    paused_in_gemini = threading.Event()
    resume_worker_a = threading.Event()

    class _PausableModels:
        def generate_content(self, **kwargs):
            s = kwargs["config"].response_schema
            n = s.__name__
            if n == "GeminiClarificationMergeSchema":
                paused_in_gemini.set()
                resume_worker_a.wait(timeout=5)
                return SimpleNamespace(
                    parsed=s(
                        location="Worker A stale location",
                        is_correction=False,
                        is_ambiguous=False,
                        ambiguous_fields=[],
                        confidence=0.9,
                    )
                )
            if n == "GeminiLanguageSchema":
                return SimpleNamespace(
                    parsed=s(
                        primary_language="en",
                        is_code_mixed=False,
                        detected_languages=["en"],
                        normalised_english_text="Drainage overflow reported.",
                        intent_summary="Report drainage issue",
                        confidence=0.9,
                    )
                )
            if n == "GeminiExtractionSchema":
                return SimpleNamespace(
                    parsed=s(
                        grievance_description="Drainage overflow reported.",
                        issue_type="drainage",
                        department_hint="Drainage",
                        urgency="medium",
                        missing_information=["location"],
                        extraction_confidence=0.85,
                    )
                )
            if n == "GeminiClarificationQuestionsSchema":
                return SimpleNamespace(parsed=s(questions=["Which ward?"]))
            return SimpleNamespace(
                parsed=s(
                    category_id="C004",
                    classification_confidence=0.9,
                    alternative_categories=[],
                    classification_reason="Drainage matches C004.",
                    evidence_phrases=["Drainage"],
                )
            )

    # Configure short TTL without heartbeat so Worker A stalls without auto-renewal while paused in Gemini
    stalled_settings = Settings(
        _env_file=None,
        app_env="development",
        database_url="",
        gemini_api_key="fake-step3-1-key",
        auth_secret_key=test_settings.auth_secret_key,
        checkpoint_encryption_key=test_settings.checkpoint_encryption_key,
        langchain_tracing_v2=False,
        sla_sweep_enabled=False,
        rate_limit_enabled=False,
        intake_lease_ttl_seconds=0.12,
        intake_lease_renew_interval_seconds=5.0,
    )
    local_app.dependency_overrides[get_intake_settings] = lambda: stalled_settings
    local_app.dependency_overrides[get_intake_llm_client] = lambda: GeminiStructuredClient(
        app_settings=stalled_settings,
        client_factory=lambda _k, _t: SimpleNamespace(models=_PausableModels()),
    )

    with TestClient(local_app) as client:
        worker_a_result: list[int] = []

        def _run_worker_a():
            r = client.post(
                f"/api/intake/{req_id}/clarify",
                headers=hdr,
                json={"response_text": "Worker A slow reply"},
            )
            worker_a_result.append(r.status_code)

        t_a = threading.Thread(target=_run_worker_a)
        t_a.start()
        assert paused_in_gemini.wait(timeout=5)

        # Wait past Worker A's 0.12s unrenewed TTL, then switch to fast non-blocking LLM for Worker B
        time.sleep(0.18)
        local_app.dependency_overrides[get_intake_llm_client] = lambda: None
        normal_settings = test_settings
        local_app.dependency_overrides[get_intake_settings] = lambda: normal_settings

        worker_b_resp = client.post(
            f"/api/intake/{req_id}/clarify",
            headers=hdr,
            json={"response_text": "Worker B recovery reply near Nanded Fort"},
        )
        assert worker_b_resp.status_code == 200

        # Wake up Worker A; checkpoint/sync fencing rejects Worker A cleanly with 409 without overwriting Worker B
        resume_worker_a.set()
        t_a.join(timeout=5)
        assert worker_a_result == [409]

        snap = client.get(f"/api/intake/sessions/{req_id}", headers=hdr).json()
        assert snap["clarification_turn_count"] == 1
        ckpt_after = mgr.get_checkpointer().get_tuple({"configurable": {"thread_id": req_id}})
        assert ckpt_after is not None
        hist_after = ckpt_after.checkpoint["channel_values"]["clarification_history"]
        citizen_hist_after = [h for h in hist_after if h.get("role") == "citizen"]
        assert len(citizen_hist_after) == 1
        assert any("Nanded Fort" in str(h) for h in citizen_hist_after)
        assert not any("Worker A slow reply" in str(h) for h in hist_after)


def test_active_lease_renewal_prevents_premature_takeover_and_exceptions_restore_status(lease_env):
    """Scenarios 11 & 12: Active heartbeat extends lease past initial TTL blocking premature takeover; exceptions restore status."""
    local_app, _engine, TestingSession, test_settings, _mgr = lease_env
    hdr = _citizen_headers(test_settings.auth_secret_key, "cit-hb", "sess-hb")

    # Direct renew_intake_lease fencing verification
    with TestClient(local_app) as client:
        draft = _start_intake(client, hdr, "Road potholes.")
        req_id = draft["request_id"]

    with TestingSession() as db:
        row = db.get(IntakeSession, req_id)
        assert row is not None
        row.prior_status = row.status
        row.status = "CLARIFYING"
        row.lease_token = "tok-active-1"
        row.lease_expires_at = datetime.now(timezone.utc) + timedelta(seconds=5)
        db.commit()

    with TestingSession() as db:
        assert renew_intake_lease(db, request_id=req_id, lease_token="wrong-tok", lease_ttl_seconds=10.0) is None
    with TestingSession() as db:
        extended = renew_intake_lease(db, request_id=req_id, lease_token="tok-active-1", lease_ttl_seconds=10.0)
        assert extended is not None
    with TestingSession() as db:
        restore_intake_session_status_if_locked(
            db,
            request_id=req_id,
            lease_token="tok-active-1",
            expected_inflight_status="CLARIFYING",
            restore_status=draft["status"],
        )

    # Scenario 12: End-to-end active heartbeat extends lease past 0.25s initial TTL during 0.55s Gemini work
    class _SlowValidModels:
        def generate_content(self, **kwargs):
            s = kwargs["config"].response_schema
            n = s.__name__
            if n == "GeminiClarificationMergeSchema":
                time.sleep(0.55)
                return SimpleNamespace(
                    parsed=s(
                        location="Ward 4 Station Road",
                        is_correction=False,
                        is_ambiguous=False,
                        ambiguous_fields=[],
                        confidence=0.92,
                    )
                )
            if n == "GeminiLanguageSchema":
                return SimpleNamespace(
                    parsed=s(
                        primary_language="en",
                        is_code_mixed=False,
                        detected_languages=["en"],
                        normalised_english_text="Road potholes.",
                        intent_summary="Report potholes",
                        confidence=0.9,
                    )
                )
            if n == "GeminiExtractionSchema":
                return SimpleNamespace(
                    parsed=s(
                        grievance_description="Road potholes.",
                        issue_type="road",
                        department_hint="Roads",
                        urgency="medium",
                        missing_information=["location"],
                        extraction_confidence=0.85,
                    )
                )
            if n == "GeminiClarificationQuestionsSchema":
                return SimpleNamespace(parsed=s(questions=["Where?"]))
            return SimpleNamespace(
                parsed=s(
                    category_id="C005",
                    classification_confidence=0.9,
                    alternative_categories=[],
                    classification_reason="Road matches C005.",
                    evidence_phrases=["potholes"],
                )
            )

    hb_settings = Settings(
        _env_file=None,
        app_env="development",
        database_url="",
        gemini_api_key="fake-step3-1-key",
        auth_secret_key=test_settings.auth_secret_key,
        checkpoint_encryption_key=test_settings.checkpoint_encryption_key,
        langchain_tracing_v2=False,
        sla_sweep_enabled=False,
        rate_limit_enabled=False,
        intake_lease_ttl_seconds=0.25,
        intake_lease_renew_interval_seconds=0.06,
    )
    local_app.dependency_overrides[get_intake_settings] = lambda: hb_settings
    local_app.dependency_overrides[get_intake_llm_client] = lambda: GeminiStructuredClient(
        app_settings=hb_settings,
        client_factory=lambda _k, _t: SimpleNamespace(models=_SlowValidModels()),
    )

    with TestClient(local_app) as client:
        results: dict[str, int] = {}

        def _worker_a():
            r = client.post(
                f"/api/intake/{req_id}/clarify",
                headers=hdr,
                json={"response_text": "Station Road Ward 4"},
            )
            results["a"] = r.status_code

        t_a = threading.Thread(target=_worker_a)
        t_a.start()
        # Wait PAST the initial 0.25s TTL (heartbeat must have renewed it multiple times!)
        time.sleep(0.35)
        r_b = client.post(
            f"/api/intake/{req_id}/clarify",
            headers=hdr,
            json={"response_text": "Competing worker"},
        )
        results["b"] = r_b.status_code
        t_a.join(timeout=5)

        assert results["b"] == 409
        assert results["a"] == 200

        # Scenario 11: Normal exception still restores legitimate prior_status cleanly
        from app.api.intake_routes import get_intake_graph
        from app.workflows.intake_graph import build_intake_graph

        real_graph = build_intake_graph(
            local_app.dependency_overrides[get_checkpoint_manager]().get_checkpointer()
        )

        class _FailGraph:
            def get_state(self, config):
                return real_graph.get_state(config)

            def invoke(self, *args, **kwargs):
                raise RuntimeError("normal transient workflow error")

        with TestingSession() as db:
            pre = db.get(IntakeSession, req_id)
            assert pre is not None
            pre_status = pre.status

        local_app.dependency_overrides[get_intake_graph] = lambda: _FailGraph()
        try:
            err = client.post(
                f"/api/intake/{req_id}/clarify",
                headers=hdr,
                json={"response_text": "Follow up landmark"},
            )
            assert err.status_code == 500
        finally:
            local_app.dependency_overrides.pop(get_intake_graph, None)

        with TestingSession() as db:
            after = db.get(IntakeSession, req_id)
            assert after is not None
            assert after.status == pre_status
            assert after.lease_token is None
            assert after.prior_status is None


@pytest.mark.skipif(
    not live_settings.is_postgres_configured() or not live_settings.checkpoint_encryption_key.strip(),
    reason="Requires live PostgreSQL + checkpoint encryption key",
)
def test_cross_process_postgresql_atomic_lease_takeover_and_checkpoint_fencing():
    """Verify PostgreSQL SELECT FOR UPDATE lease takeover and atomic PostgresSaver checkpoint fencing across two independent pools."""
    engine_a = build_engine(app_settings=live_settings, pool_size=1, max_overflow=0)
    engine_b = build_engine(app_settings=live_settings, pool_size=1, max_overflow=0)
    SessionA = sessionmaker(bind=engine_a, autoflush=False, autocommit=False, future=True)
    SessionB = sessionmaker(bind=engine_b, autoflush=False, autocommit=False, future=True)

    mgr_a = CheckpointManager(live_settings, min_pool_size=1, max_pool_size=1)
    mgr_b = CheckpointManager(live_settings, min_pool_size=1, max_pool_size=1)
    saver_a = ensure_fenced_checkpointer(mgr_a.startup())
    saver_b = ensure_fenced_checkpointer(mgr_b.startup())

    actor = ActorContext(actor_type="CITIZEN", actor_id="cit-pg-31", session_id="sess-pg-31")
    req_id = f"req-pg-fence-{secrets.token_hex(8)}"
    now = datetime.now(timezone.utc)

    try:
        # Worker A creates session and claims an expired/short lease on PostgreSQL
        with SessionA() as db_a:
            db_a.add(
                IntakeSession(
                    request_id=req_id,
                    citizen_session_id="sess-pg-31",
                    owner_actor_id="cit-pg-31",
                    intake_mode="text",
                    language_hint="en",
                    status="CLARIFICATION_REQUIRED",
                    clarification_round=0,
                    created_at=now,
                    updated_at=now,
                    expires_at=now + timedelta(hours=24),
                )
            )
            db_a.commit()

        with SessionA() as db_a:
            lease_a = acquire_intake_clarification_lease(
                db_a,
                request_id=req_id,
                actor=actor,
                lease_ttl_seconds=0.1,
                lease_owner="process-a-pid-1",
                now=now - timedelta(seconds=10),
            )

        # Separate PostgreSQL engine/checkpointer Process B recovers the expired lease atomically
        with SessionB() as db_b:
            lease_b = acquire_intake_clarification_lease(
                db_b,
                request_id=req_id,
                actor=actor,
                lease_ttl_seconds=30.0,
                lease_owner="process-b-pid-2",
            )
            assert lease_b.recovered_stale_lease is True
            assert lease_b.lease_token != lease_a.lease_token

        # Process B writes a valid checkpoint via PostgresSaver
        cfg_b = saver_b.put(
            {
                "configurable": {
                    "thread_id": req_id,
                    "checkpoint_ns": "",
                    "lease_token": lease_b.lease_token,
                    "lease_expected_statuses": ("CLARIFYING",),
                }
            },
            {
                "v": 1,
                "id": "pg-ckpt-valid-b",
                "ts": datetime.now(timezone.utc).isoformat(),
                "channel_values": {"clarification_turn_count": 1},
                "channel_versions": {},
                "versions_seen": {},
            },
            {"source": "loop", "step": 1, "writes": {}},
            {},
        )
        assert cfg_b["configurable"]["checkpoint_id"] == "pg-ckpt-valid-b"

        # Process A attempts atomic PostgreSQL PostgresSaver checkpoint write with obsolete lease_a -> fenced!
        with pytest.raises(IntakeLeaseLostError):
            saver_a.put(
                {
                    "configurable": {
                        "thread_id": req_id,
                        "checkpoint_ns": "",
                        "checkpoint_id": "pg-ckpt-valid-b",
                        "lease_token": lease_a.lease_token,
                        "lease_expected_statuses": ("CLARIFYING",),
                    }
                },
                {
                    "v": 1,
                    "id": "pg-ckpt-stale-a",
                    "ts": datetime.now(timezone.utc).isoformat(),
                    "channel_values": {"clarification_turn_count": 0},
                    "channel_versions": {},
                    "versions_seen": {},
                },
                {"source": "loop", "step": 99, "writes": {}},
                {},
            )

        with pytest.raises(IntakeLeaseLostError):
            saver_a.put_writes(
                {
                    "configurable": {
                        "thread_id": req_id,
                        "checkpoint_ns": "",
                        "checkpoint_id": "pg-ckpt-valid-b",
                        "lease_token": lease_a.lease_token,
                        "lease_expected_statuses": ("CLARIFYING",),
                    }
                },
                [("clarification_turn_count", 0)],
                task_id="pg-stale-task",
            )

        # Latest persisted checkpoint in PostgreSQL remains Process B's checkpoint
        latest = saver_b.get_tuple({"configurable": {"thread_id": req_id, "checkpoint_ns": ""}})
        assert latest is not None
        assert latest.checkpoint["id"] == "pg-ckpt-valid-b"
        assert latest.checkpoint["channel_values"]["clarification_turn_count"] == 1
    finally:
        try:
            saver_b.delete_thread(req_id)
        except Exception:
            pass
        try:
            with SessionB() as cleanup_db:
                row = cleanup_db.get(IntakeSession, req_id)
                if row is not None:
                    cleanup_db.delete(row)
                    cleanup_db.commit()
        except Exception:
            pass
        mgr_a.shutdown()
        mgr_b.shutdown()
        engine_a.dispose()
        engine_b.dispose()
