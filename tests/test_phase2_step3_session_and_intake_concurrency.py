from __future__ import annotations

import base64
from concurrent.futures import ThreadPoolExecutor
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
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import QueuePool

PROJECT_ROOT = Path(__file__).resolve().parents[1]
BACKEND_DIR = PROJECT_ROOT / "backend"
SCRIPTS_DIR = PROJECT_ROOT / "scripts"
for path_str in (str(BACKEND_DIR), str(SCRIPTS_DIR)):
    if path_str not in sys.path:
        sys.path.insert(0, path_str)

from app.api.intake_routes import (  # noqa: E402
    get_checkpoint_manager,
    get_intake_graph,
    get_intake_llm_client,
    get_intake_settings,
    get_langsmith_trace_manager,
)
from app.core.config import DEFAULT_RAW_DIR, Settings  # noqa: E402
from app.core.security import create_access_token  # noqa: E402
from app.db.base import Base  # noqa: E402
from app.db.checkpointer import build_checkpoint_serializer  # noqa: E402
from app.db.models import AuditEvent, Grievance, IntakeSession  # noqa: E402
from app.db.session import get_db  # noqa: E402
from app.main import create_application  # noqa: E402
from app.services.langsmith_service import LangSmithTraceManager  # noqa: E402
from app.services.llm_client import GeminiStructuredClient  # noqa: E402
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
def step3_env(tmp_path: Path):
    db_file = tmp_path / "phase2_step3.db"
    db_url = f"sqlite:///{db_file.as_posix()}"
    import_data(raw_dir=DEFAULT_RAW_DIR, database_url=db_url)
    engine = create_engine(
        db_url,
        poolclass=QueuePool,
        pool_size=3,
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
        gemini_api_key="fake-step3-gemini-key",
        auth_secret_key="phase2-step3-secret-key",
        checkpoint_encryption_key=key_b64,
        langchain_tracing_v2=True,
        langchain_api_key="lsv2_test_step3_fake_key",
        langchain_project="mastermind-ai",
        sla_sweep_enabled=False,
        rate_limit_enabled=False,
    )
    local_app = create_application(test_settings, db_engine=engine)
    mgr = _IsolatedCheckpointerManager(key_b64)

    def _override_get_db():
        db = TestingSession()
        try:
            yield db
        finally:
            db.close()

    local_app.dependency_overrides[get_db] = _override_get_db
    local_app.dependency_overrides[get_checkpoint_manager] = lambda: mgr
    local_app.dependency_overrides[get_intake_settings] = lambda: test_settings

    yield local_app, engine, TestingSession, test_settings
    local_app.dependency_overrides.clear()
    engine.dispose()


def test_db_connections_released_during_gemini_and_langsmith_network_calls(step3_env):
    """Task A: Zero SQLAlchemy pool connections are held checked out during Gemini or LangSmith HTTP I/O."""
    local_app, engine, TestingSession, test_settings = step3_env
    checkedout_during_gemini: list[tuple[str, int]] = []
    checkedout_during_langsmith: list[tuple[str, str | None, int]] = []
    ls_runs: dict[str, str | None] = {}

    class _ObservingModels:
        def generate_content(self, **kwargs):
            schema = kwargs["config"].response_schema
            name = schema.__name__
            time.sleep(0.05)
            # Sample after network I/O wait so brief sub-ms background checkpoint lease checks have settled
            checkedout_during_gemini.append((name, engine.pool.checkedout()))
            if name == "GeminiLanguageSchema":
                return SimpleNamespace(
                    parsed=schema(
                        primary_language="en",
                        is_code_mixed=False,
                        detected_languages=["en"],
                        normalised_english_text="Streetlight outage reported.",
                        intent_summary="Report streetlight outage",
                        confidence=0.92,
                    )
                )
            if name == "GeminiExtractionSchema":
                return SimpleNamespace(
                    parsed=schema(
                        grievance_description="Streetlight outage on main road.",
                        issue_type="streetlight",
                        location=None,
                        affected_area=None,
                        incident_date=None,
                        incident_time=None,
                        department_hint="Electrical",
                        urgency="medium",
                        people_affected=None,
                        available_evidence=[],
                        missing_information=["location", "incident_date"],
                        extraction_confidence=0.88,
                    )
                )
            if name == "GeminiClarificationQuestionsSchema":
                return SimpleNamespace(
                    parsed=schema(
                        questions=["Which ward or landmark is affected, and since when?"],
                    )
                )
            if name == "GeminiClarificationMergeSchema":
                return SimpleNamespace(
                    parsed=schema(
                        location="Ward 5 near Bus Stand",
                        affected_area="Bus Stand",
                        incident_date="2026-12-25",
                        incident_time=None,
                        is_correction=False,
                        is_ambiguous=False,
                        ambiguous_fields=[],
                        confidence=0.93,
                    )
                )
            return SimpleNamespace(
                parsed=schema(
                    category_id="C009",
                    classification_confidence=0.91,
                    alternative_categories=[],
                    classification_reason="Streetlight outage matches C009.",
                    evidence_phrases=["Streetlight outage"],
                )
            )

    class _ObservingLangSmithClient:
        def create_run(self, **kwargs):
            run_id = str(kwargs.get("id") or kwargs.get("run_id") or "")
            run_name = kwargs.get("name")
            if run_id:
                ls_runs[run_id] = run_name
            if engine.pool.checkedout() > 0 and run_name in {
                "language_understanding",
                "information_extraction",
                "clarification",
                "category_classification",
            }:
                time.sleep(0.02)
            checkedout_during_langsmith.append(("create_run", run_name, engine.pool.checkedout()))

        def update_run(self, run_id=None, *_args, **kwargs):
            resolved_id = str(run_id or kwargs.get("id") or "")
            run_name = ls_runs.get(resolved_id, kwargs.get("name"))
            if engine.pool.checkedout() > 0 and run_name in {
                "language_understanding",
                "information_extraction",
                "clarification",
                "category_classification",
            }:
                time.sleep(0.02)
            checkedout_during_langsmith.append(("update_run", run_name, engine.pool.checkedout()))

    llm = GeminiStructuredClient(
        app_settings=test_settings,
        client_factory=lambda _k, _t: SimpleNamespace(models=_ObservingModels()),
    )
    ls_mgr = LangSmithTraceManager(
        app_settings=test_settings,
        client_factory=lambda _cfg: _ObservingLangSmithClient(),
    )
    local_app.dependency_overrides[get_intake_llm_client] = lambda: llm
    local_app.dependency_overrides[get_langsmith_trace_manager] = lambda: ls_mgr

    token = create_access_token(
        actor_type="CITIZEN",
        actor_id="cit-p2s3-life",
        session_id="sess-p2s3-life",
        auth_secret=test_settings.auth_secret_key,
    )
    hdr = {"Authorization": f"Bearer {token}"}

    with TestClient(local_app) as client:
        start_resp = client.post(
            "/api/intake/text",
            headers=hdr,
            json={"text": "Streetlight is not working.", "language_hint": "en"},
        )
        assert start_resp.status_code == 200
        req_id = start_resp.json()["request_id"]
        assert engine.pool.checkedout() == 0

        clarify_resp = client.post(
            f"/api/intake/{req_id}/clarify",
            headers=hdr,
            json={"response_text": "Ward 5 near Bus Stand since 2026-12-25."},
        )
        assert clarify_resp.status_code == 200
        assert clarify_resp.json()["clarification_turn_count"] == 1
        assert engine.pool.checkedout() == 0

        confirm_resp = client.post(
            f"/api/intake/{req_id}/confirm",
            headers=hdr,
            json={"confirmed": True, "language": "en", "draft": clarify_resp.json()["draft"]},
        )
        assert confirm_resp.status_code == 200
        assert engine.pool.checkedout() == 0

    assert len(checkedout_during_gemini) >= 4
    assert all(count == 0 for _schema_name, count in checkedout_during_gemini)
    root_workflow_spans = [
        entry
        for entry in checkedout_during_langsmith
        if entry[1] in {"intake_start_workflow", "intake_clarify_workflow", "intake_confirm_workflow"}
    ]
    llm_node_spans = [
        entry
        for entry in checkedout_during_langsmith
        if entry[1]
        in {
            "language_understanding",
            "information_extraction",
            "clarification",
            "category_classification",
        }
    ]
    assert len(root_workflow_spans) == 6
    assert all(count == 0 for _op, _name, count in root_workflow_spans)
    assert len(llm_node_spans) >= 4
    assert all(count == 0 for _op, _name, count in llm_node_spans)

    with TestingSession() as db:
        audits = list(
            db.scalars(
                select(AuditEvent).where(AuditEvent.entity_id == req_id)
            ).all()
        )
        actions = {a.action for a in audits}
        assert "INTAKE_WORKFLOW_STARTED" in actions
        assert "INTAKE_CLARIFICATION_APPLIED" in actions


def test_concurrent_intake_confirmation_prevents_duplicates_and_recovers_safely(
    step3_env,
    monkeypatch: pytest.MonkeyPatch,
):
    """Task B: Simultaneous /confirm calls serialize cleanly, never create duplicate grievances, and handle conflicts."""
    local_app, _engine, TestingSession, test_settings = step3_env
    local_app.dependency_overrides[get_intake_llm_client] = lambda: None
    local_app.dependency_overrides[get_langsmith_trace_manager] = lambda: LangSmithTraceManager(
        app_settings=Settings(_env_file=None, langchain_tracing_v2=False)
    )

    token = create_access_token(
        actor_type="CITIZEN",
        actor_id="cit-p2s3-conf",
        session_id="sess-p2s3-conf",
        auth_secret=test_settings.auth_secret_key,
    )
    other_token = create_access_token(
        actor_type="CITIZEN",
        actor_id="cit-p2s3-other",
        session_id="sess-p2s3-other",
        auth_secret=test_settings.auth_secret_key,
    )
    hdr = {"Authorization": f"Bearer {token}"}
    other_hdr = {"Authorization": f"Bearer {other_token}"}

    with TestClient(local_app) as client:
        start_resp = client.post(
            "/api/intake/text",
            headers=hdr,
            json={"text": "Severe water pipeline leakage on Main Road Ward 4.", "language_hint": "en"},
        )
        assert start_resp.status_code == 200
        draft = start_resp.json()
        req_id = draft["request_id"]

        # Ownership still enforced
        forbidden = client.post(
            f"/api/intake/{req_id}/confirm",
            headers=other_hdr,
            json={"confirmed": True, "language": "en", "draft": draft["draft"]},
        )
        assert forbidden.status_code == 403

        # Slow down confirm persistence slightly so 2 concurrent workers collide cleanly
        import app.workflows.intake_graph as graph_mod

        orig_create = graph_mod.create_confirmed_grievance

        def _slow_create(*args, **kwargs):
            time.sleep(0.25)
            return orig_create(*args, **kwargs)

        monkeypatch.setattr(graph_mod, "create_confirmed_grievance", _slow_create)

        barrier = threading.Barrier(2)

        def _confirm_concurrent(_idx: int):
            barrier.wait(timeout=5)
            return client.post(
                f"/api/intake/{req_id}/confirm",
                headers={**hdr, "Idempotency-Key": req_id},
                json={"confirmed": True, "language": "en", "draft": draft["draft"]},
            )

        with ThreadPoolExecutor(max_workers=2) as pool:
            responses = list(pool.map(_confirm_concurrent, range(2)))

        codes = sorted(r.status_code for r in responses)
        assert codes == [200, 409]
        winner = next(r for r in responses if r.status_code == 200)
        winner_json = winner.json()

        # Subsequent replay after completion returns identical Grievance idempotently
        replay = client.post(
            f"/api/intake/{req_id}/confirm",
            headers={**hdr, "Idempotency-Key": req_id},
            json={"confirmed": True, "language": "en", "draft": draft["draft"]},
        )
        assert replay.status_code == 200
        assert replay.json()["grievance_id"] == winner_json["grievance_id"]
        assert replay.json()["public_reference"] == winner_json["public_reference"]

    with TestingSession() as db:
        grv_count = db.scalar(select(func.count()).select_from(Grievance))
        assert grv_count == 1
        sess = db.get(IntakeSession, req_id)
        assert sess is not None and sess.status == "SUBMITTED"

    # IntegrityError before persistence reverts CONFIRMING -> prior status cleanly and returns 409
    with TestClient(local_app) as client:
        s2 = client.post(
            "/api/intake/text",
            headers=hdr,
            json={"text": "Drainage overflow near Station Road.", "language_hint": "en"},
        ).json()
        req2 = s2["request_id"]
        prior_stat = s2["status"]

        import app.workflows.intake_graph as graph_mod

        def _raise_integrity(*_args, **_kwargs):
            raise IntegrityError("INSERT INTO grievances ...", {}, Exception("simulated unique conflict"))

        monkeypatch.setattr(graph_mod, "create_confirmed_grievance", _raise_integrity)
        conflict_resp = client.post(
            f"/api/intake/{req2}/confirm",
            headers=hdr,
            json={"confirmed": True, "language": "en", "draft": s2["draft"]},
        )
        assert conflict_resp.status_code == 409

        with TestingSession() as db:
            row2 = db.get(IntakeSession, req2)
            assert row2 is not None and row2.status == prior_stat and row2.grievance_id is None


def test_concurrent_intake_clarification_serializes_turns_and_blocks_stale_updates(
    step3_env,
):
    """Task C: Simultaneous /clarify calls reject overlapping requests cleanly, block stale turns, and recover on error."""
    local_app, _engine, TestingSession, test_settings = step3_env
    local_app.dependency_overrides[get_langsmith_trace_manager] = lambda: LangSmithTraceManager(
        app_settings=Settings(_env_file=None, langchain_tracing_v2=False)
    )

    fail_merge = {"flag": False}

    class _SlowClarifyModels:
        def generate_content(self, **kwargs):
            schema = kwargs["config"].response_schema
            name = schema.__name__
            if name == "GeminiClarificationMergeSchema":
                time.sleep(0.25)
                if fail_merge["flag"]:
                    raise RuntimeError("simulated clarification merge outage")
                return SimpleNamespace(
                    parsed=schema(
                        location="Ward 7 near Railway Crossing",
                        affected_area="Railway Crossing",
                        incident_date="2026-12-25",
                        incident_time=None,
                        is_correction=False,
                        is_ambiguous=False,
                        ambiguous_fields=[],
                        confidence=0.92,
                    )
                )
            if name == "GeminiLanguageSchema":
                return SimpleNamespace(
                    parsed=schema(
                        primary_language="en",
                        is_code_mixed=False,
                        detected_languages=["en"],
                        normalised_english_text="Streetlight outage reported.",
                        intent_summary="Report streetlight outage",
                        confidence=0.9,
                    )
                )
            if name == "GeminiExtractionSchema":
                return SimpleNamespace(
                    parsed=schema(
                        grievance_description="Streetlight outage.",
                        issue_type="streetlight",
                        location=None,
                        affected_area=None,
                        incident_date=None,
                        incident_time=None,
                        department_hint="Electrical",
                        urgency="medium",
                        people_affected=None,
                        available_evidence=[],
                        missing_information=["location"],
                        extraction_confidence=0.85,
                    )
                )
            if name == "GeminiClarificationQuestionsSchema":
                return SimpleNamespace(
                    parsed=schema(
                        questions=["Where is the outage?"],
                    )
                )
            return SimpleNamespace(
                parsed=schema(
                    category_id="C009",
                    classification_confidence=0.9,
                    alternative_categories=[],
                    classification_reason="Streetlight matches C009.",
                    evidence_phrases=["Streetlight"],
                )
            )

    llm = GeminiStructuredClient(
        app_settings=test_settings,
        client_factory=lambda _k, _t: SimpleNamespace(models=_SlowClarifyModels()),
    )
    local_app.dependency_overrides[get_intake_llm_client] = lambda: llm

    token = create_access_token(
        actor_type="CITIZEN",
        actor_id="cit-p2s3-clar",
        session_id="sess-p2s3-clar",
        auth_secret=test_settings.auth_secret_key,
    )
    hdr = {"Authorization": f"Bearer {token}"}

    with TestClient(local_app) as client:
        start = client.post(
            "/api/intake/text",
            headers=hdr,
            json={"text": "Streetlights are dark.", "language_hint": "en"},
        )
        assert start.status_code == 200
        req_id = start.json()["request_id"]
        assert start.json()["clarification_turn_count"] == 0

        barrier = threading.Barrier(2)

        def _send_clarify(idx: int):
            barrier.wait(timeout=5)
            return client.post(
                f"/api/intake/{req_id}/clarify",
                headers=hdr,
                json={"response_text": f"Ward {idx + 7} near Railway Crossing since 2026-12-25."},
            )

        with ThreadPoolExecutor(max_workers=2) as pool:
            responses = list(pool.map(_send_clarify, range(2)))

        codes = sorted(r.status_code for r in responses)
        assert codes == [200, 409]
        ok_resp = next(r for r in responses if r.status_code == 200).json()
        assert ok_resp["clarification_turn_count"] == 1

        # Stale expected_clarification_turn=0 after turn advanced to 1 must fail with 409 Conflict
        stale_resp = client.post(
            f"/api/intake/{req_id}/clarify",
            headers=hdr,
            json={"response_text": "Stale duplicate reply", "expected_clarification_turn": 0},
        )
        assert stale_resp.status_code == 409

        # Failure inside clarify workflow restores status cleanly instead of leaving session stuck in CLARIFYING
        from app.workflows.intake_graph import build_intake_graph

        cached_graph = getattr(local_app.state, "_cached_intake_graph", None)
        real_graph = (
            cached_graph[1]
            if cached_graph is not None
            else build_intake_graph(local_app.dependency_overrides[get_checkpoint_manager]().get_checkpointer())
        )

        class _BoomGraph:
            def get_state(self, config):
                return real_graph.get_state(config)

            def invoke(self, *args, **kwargs):
                raise RuntimeError("simulated clarification workflow failure")

        local_app.dependency_overrides[get_intake_graph] = lambda: _BoomGraph()
        try:
            err_resp = client.post(
                f"/api/intake/{req_id}/clarify",
                headers=hdr,
                json={"response_text": "Additional landmark near Shivaji Nagar"},
            )
            assert err_resp.status_code == 500
        finally:
            local_app.dependency_overrides.pop(get_intake_graph, None)

        with TestingSession() as db:
            row = db.get(IntakeSession, req_id)
            assert row is not None and row.status != "CLARIFYING"

        # Retry succeeds cleanly after automatic recovery from CLARIFYING
        retry_ok = client.post(
            f"/api/intake/{req_id}/clarify",
            headers=hdr,
            json={"response_text": "Additional landmark near Shivaji Nagar"},
        )
        assert retry_ok.status_code == 200
