import asyncio
import base64
from datetime import datetime, timedelta, timezone
import secrets
import sys
from pathlib import Path
from types import SimpleNamespace

from fastapi.testclient import TestClient
from langgraph.checkpoint.memory import InMemorySaver
import pytest
from sqlalchemy import select
from sqlalchemy.orm import sessionmaker

PROJECT_ROOT = Path(__file__).resolve().parents[1]
BACKEND_DIR = PROJECT_ROOT / "backend"
SCRIPTS_DIR = PROJECT_ROOT / "scripts"
for p in (str(BACKEND_DIR), str(SCRIPTS_DIR)):
    if p not in sys.path:
        sys.path.insert(0, p)

from app.agents.classification_agent import GeminiClassificationSchema  # noqa: E402
from app.agents.extraction_agent import GeminiExtractionSchema  # noqa: E402
from app.agents.language_agent import GeminiLanguageSchema  # noqa: E402
from app.api.intake_routes import (  # noqa: E402
    get_checkpoint_manager,
    get_intake_llm_client,
    get_intake_settings,
    get_langsmith_trace_manager,
)
from app.core.config import DEFAULT_RAW_DIR, Settings  # noqa: E402
from app.core.security import ActorContext, create_access_token  # noqa: E402
from app.db.base import Base  # noqa: E402
from app.db.checkpointer import build_checkpoint_serializer  # noqa: E402
from app.db.models import (  # noqa: E402
    AuditEvent,
    Escalation,
    Grievance,
    HistoricalGrievance,
    Notification,
)
from app.db.session import build_engine, get_db  # noqa: E402
from app.main import app  # noqa: E402
from app.services.grievance_service import (  # noqa: E402
    assign_grievance_department,
    create_confirmed_grievance,
    record_human_review_decision,
    update_grievance_status,
)
from app.services.langsmith_service import LangSmithTraceManager  # noqa: E402
from app.services.llm_client import GeminiStructuredClient, GeminiTranscriptionSchema  # noqa: E402
from app.services.sla_service import (  # noqa: E402
    SlaSweepScheduler,
    run_periodic_sla_sweep,
    train_and_evaluate_sla_models,
)
from import_data import import_data  # noqa: E402


class _FakeModels:
    def __init__(self, handler):
        self._handler = handler

    def generate_content(self, *, model, contents, config):
        return self._handler(model=model, contents=contents, config=config)


class _FakeGenAiClient:
    def __init__(self, handler):
        self.models = _FakeModels(handler)


class _IsolatedCheckpointerManager:
    def __init__(self, key_b64: str) -> None:
        self._saver = InMemorySaver(
            serde=build_checkpoint_serializer(
                Settings(checkpoint_encryption_key=key_b64),
                require_encryption=True,
            )
        )

    def get_checkpointer(self):
        return self._saver

    def shutdown(self) -> None:
        return None


@pytest.fixture()
def stage52_env(tmp_path: Path):
    db_file = tmp_path / "stage52.db"
    db_url = f"sqlite:///{db_file.as_posix()}"
    chroma_dir = tmp_path / "chroma_store"
    model_path = tmp_path / "models" / "sla_model.joblib"

    import_data(raw_dir=DEFAULT_RAW_DIR, database_url=db_url)
    engine = build_engine(database_url=db_url)
    Base.metadata.create_all(bind=engine)
    TestingSession = sessionmaker(bind=engine, autoflush=False, autocommit=False, future=True)

    with TestingSession() as db:
        rows = list(
            db.scalars(
                select(HistoricalGrievance).order_by(HistoricalGrievance.grievance_id.asc())
            ).all()
        )
    train_and_evaluate_sla_models(rows, model_output_path=model_path, random_state=42)

    gemini_calls: list[dict] = []
    stt_state = {"transcript": "Water supply pipeline broken on Station Road Mudkhed.", "lang": "en", "fail": False}

    def _gemini_handler(*, model, contents, config):
        gemini_calls.append({"contents": contents})
        if isinstance(contents, list):
            if stt_state["fail"]:
                raise RuntimeError("Simulated STT outage")
            return SimpleNamespace(
                parsed=GeminiTranscriptionSchema(
                    transcript=stt_state["transcript"],
                    detected_language=stt_state["lang"],
                    confidence=0.91,
                )
            )
        text_prompt = str(contents)
        if "Masked citizen complaint" in text_prompt:
            return SimpleNamespace(
                parsed=GeminiLanguageSchema(
                    primary_language=stt_state["lang"],
                    is_code_mixed=False,
                    detected_languages=[stt_state["lang"]],
                    normalised_english_text="Water pipeline broken on Station Road Mudkhed.",
                    intent_summary="Report broken water pipeline.",
                    confidence=0.92,
                )
            )
        if "Normalized English text" in text_prompt:
            return SimpleNamespace(
                parsed=GeminiExtractionSchema(
                    grievance_description="Water pipeline broken on Station Road Mudkhed.",
                    issue_type="water_supply_or_leakage",
                    location="Station Road",
                    affected_area="Station Road",
                    incident_date="2026-12-10",
                    incident_time=None,
                    department_hint="Water Supply",
                    urgency="high",
                    people_affected=None,
                    available_evidence=[],
                    missing_information=[],
                    extraction_confidence=0.9,
                )
            )
        if "Official Category Master" in text_prompt:
            return SimpleNamespace(
                parsed=GeminiClassificationSchema(
                    category_id="C003",
                    classification_confidence=0.93,
                    alternative_categories=[],
                    classification_reason="Water supply disruption reported.",
                    evidence_phrases=["Water pipeline broken"],
                )
            )
        raise AssertionError(f"Unexpected Gemini contents: {text_prompt}")

    key_b64 = base64.urlsafe_b64encode(secrets.token_bytes(32)).decode("ascii")
    test_settings = Settings(
        database_url="",
        chroma_persist_directory=str(chroma_dir),
        sla_model_path=str(model_path),
        gemini_api_key="test-gemini-key",
        checkpoint_encryption_key=key_b64,
        voice_max_audio_bytes=16384,  # 16 KB tight cap for upload validation tests
        confidence_threshold=0.75,
        sla_warning_hours=24.0,
        sla_escalation_hours=12.0,
    )
    mock_gemini = GeminiStructuredClient(
        app_settings=test_settings,
        client_factory=lambda _k, _t: _FakeGenAiClient(_gemini_handler),
    )
    mgr = _IsolatedCheckpointerManager(key_b64)
    trace_mgr = LangSmithTraceManager(app_settings=test_settings)

    def override_get_db():
        db = TestingSession()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_checkpoint_manager] = lambda: mgr
    app.dependency_overrides[get_intake_settings] = lambda: test_settings
    app.dependency_overrides[get_intake_llm_client] = lambda: mock_gemini
    app.dependency_overrides[get_langsmith_trace_manager] = lambda: trace_mgr

    with TestClient(app) as client:
        yield client, TestingSession, gemini_calls, stt_state, test_settings
    app.dependency_overrides.clear()


def test_voice_intake_validation_multilingual_transcription_fallback_and_privacy(stage52_env):
    client, TestingSession, gemini_calls, stt_state, _settings = stage52_env

    cit_tok = client.post(
        "/api/auth/citizen-session",
        json={},
    ).json()["access_token"]
    cit_hdr = {"Authorization": f"Bearer {cit_tok}"}

    # 1. Reject unsupported MIME type (text/plain)
    bad_mime = client.post(
        "/api/intake/voice",
        headers=cit_hdr,
        files={"audio_file": ("notes.txt", b"not audio", "text/plain")},
        data={"language_hint": "en"},
    )
    assert bad_mime.status_code == 415

    # 2. Reject oversized audio file (> 16 KB test limit)
    too_big = client.post(
        "/api/intake/voice",
        headers=cit_hdr,
        files={"audio_file": ("huge.webm", b"x" * 20000, "audio/webm")},
        data={"language_hint": "en"},
    )
    assert too_big.status_code == 413

    # 3. Reject empty audio with no transcript override
    empty_audio = client.post(
        "/api/intake/voice",
        headers=cit_hdr,
        files={"audio_file": ("empty.webm", b"", "audio/webm")},
        data={"language_hint": "en"},
    )
    assert empty_audio.status_code == 400

    # 4. Privacy check: sensitive_hint=true MUST block external audio upload cleanly (0 Gemini calls)
    gemini_calls.clear()
    sens_blocked = client.post(
        "/api/intake/voice",
        headers=cit_hdr,
        files={"audio_file": ("sensitive.webm", b"WEBM_FAKE_BYTES", "audio/webm")},
        data={"language_hint": "mr", "sensitive_hint": "true"},
    )
    assert sens_blocked.status_code == 503
    assert len(gemini_calls) == 0

    # 5. STT failure returns 503 safely without fabricating complaint; fallback transcript_override succeeds
    stt_state["fail"] = True
    stt_outage = client.post(
        "/api/intake/voice",
        headers=cit_hdr,
        files={"audio_file": ("voice.webm", b"WEBM_AUDIO_SAMPLE", "audio/webm")},
        data={"language_hint": "en"},
    )
    assert stt_outage.status_code == 503

    # Citizen uses manual/editable transcript override in Marathi cleanly
    stt_state["fail"] = False
    mr_override = client.post(
        "/api/intake/voice",
        headers=cit_hdr,
        data={
            "language_hint": "mr",
            "transcript_override": "स्टेशन रोड मुदखेड येथे पाण्याची पाइपलाइन फुटली आहे.",
        },
    )
    assert mr_override.status_code == 200
    mr_data = mr_override.json()
    assert mr_data["requires_confirmation"] is True
    assert "पाण्याची" in mr_data["transcript"]

    # 6. Valid Hindi audio upload transcribes cleanly -> workflow pauses before persistence -> confirm submits
    stt_state["lang"] = "hi"
    stt_state["transcript"] = "स्टेशन रोड मुदखेड़ में पानी की पाइपलाइन टूट गई है।"
    hi_voice = client.post(
        "/api/intake/voice",
        headers=cit_hdr,
        files={"audio_file": ("hindi_voice.webm", b"WEBM_HI_BYTES", "audio/webm;codecs=opus")},
        data={"language_hint": "hi"},
    )
    assert hi_voice.status_code == 200
    hi_draft = hi_voice.json()
    assert hi_draft["requires_confirmation"] is True
    assert hi_draft["transcript"] == stt_state["transcript"]
    assert hi_draft["language"] == "hi"

    # Must NOT persist a Grievance before explicit confirmation
    with TestingSession() as db:
        assert db.query(Grievance).count() == 0

    confirm = client.post(
        f"/api/intake/{hi_draft['request_id']}/confirm",
        headers={**cit_hdr, "Idempotency-Key": hi_draft["request_id"]},
        json={"confirmed": True, "language": "hi", "draft": hi_draft["draft"]},
    )
    assert confirm.status_code == 200
    assert confirm.json()["public_reference"].startswith("GRV-")
    assert len(confirm.json()["notifications"]) >= 1
    assert confirm.json()["notifications"][0]["is_simulated"] is True


def test_complete_mock_notification_sink_and_rbac_isolation(stage52_env):
    client, TestingSession, _calls, _stt, _settings = stage52_env

    cit_a = client.post("/api/auth/citizen-session", json={}).json()
    cit_b = client.post("/api/auth/citizen-session", json={}).json()
    hdr_a = {"Authorization": f"Bearer {cit_a['access_token']}"}
    hdr_b = {"Authorization": f"Bearer {cit_b['access_token']}"}
    sup_hdr = {"Authorization": f"Bearer {create_access_token(actor_type='SUPERVISOR', actor_id='sup-notif')}"}
    off_hdr = {"Authorization": f"Bearer {create_access_token(actor_type='OFFICER', actor_id='off-notif')}"}

    with TestingSession() as db:
        # Routine ticket belonging to Citizen A across submission -> assignment -> status change
        grv_routine = create_confirmed_grievance(
            db,
            actor=ActorContext(actor_type="AI_SYSTEM", actor_id="coord_agent"),
            citizen_session_id=cit_a["session_id"],
            original_text="Road pothole near Market Road.",
            normalised_text="Road pothole near Market Road.",
            language="en",
            category_id="C001",
            broad_location_taluka="Mudkhed",
            broad_location_locality="Market Road",
            urgency="medium",
            confidence=0.92,
            citizen_confirmed=True,
            idempotency_key="notif-routine-1",
        )
        assign_grievance_department(
            db,
            id_or_ref=grv_routine.grievance_id,
            department_id="D001",
            assignee_id="PWD Duty Officer",
            reason="Verified jurisdiction",
            actor=ActorContext(actor_type="OFFICER", actor_id="off-notif"),
        )
        update_grievance_status(
            db,
            id_or_ref=grv_routine.grievance_id,
            new_status="WAITING_FOR_CITIZEN",
            reason="Need photo landmark",
            actor=ActorContext(actor_type="OFFICER", actor_id="off-notif"),
        )

        # Sensitive identity-hiding ticket belonging to Citizen B -> human review decision
        grv_sens = create_confirmed_grievance(
            db,
            actor=ActorContext(actor_type="AI_SYSTEM", actor_id="coord_agent"),
            citizen_session_id=cit_b["session_id"],
            original_text="Anonymous safety threat at Vazirabad Ward 9.",
            normalised_text="Anonymous safety threat reported.",
            language="en",
            category_id="C017",
            broad_location_taluka="Nanded",
            broad_location_locality="Vazirabad Secret Lane",
            urgency="high",
            confidence=0.88,
            citizen_confirmed=True,
            idempotency_key="notif-sens-1",
        )
        from app.db.models import HumanReview

        rev = db.scalar(select(HumanReview).where(HumanReview.grievance_id == grv_sens.grievance_id))
        assert rev is not None
        record_human_review_decision(
            db,
            review_id=rev.review_id,
            decision="INFO_REQUESTED",
            reason="Please share safe contact time.",
            actor=ActorContext(actor_type="HUMAN_REVIEWER", actor_id="rev-notif"),
        )
        routine_ref = grv_routine.public_reference
        sens_notifs = list(
            db.scalars(select(Notification).where(Notification.grievance_id == grv_sens.grievance_id)).all()
        )
        assert all("Vazirabad Secret Lane" not in n.payload_redacted for n in sens_notifs)
        assert all(n.channel.startswith("SIMULATED_") for n in sens_notifs)

    # Unauthenticated fails 401
    assert client.get("/api/notifications").status_code == 401

    # Citizen A only sees Citizen A's CITIZEN notifications (not Citizen B's, not OFFICER alerts)
    notifs_a = client.get("/api/notifications", headers=hdr_a).json()
    assert len(notifs_a) >= 4
    events_a = {n["event_type"] for n in notifs_a}
    assert {"GRIEVANCE_SUBMITTED", "DEPARTMENT_ASSIGNED", "STATUS_CHANGED", "CLARIFICATION_REQUESTED"}.issubset(
        events_a
    )
    assert all(n["recipient_role"] == "CITIZEN" for n in notifs_a)
    assert all(n["is_simulated"] is True for n in notifs_a)
    assert all(n["public_reference"] == routine_ref for n in notifs_a)

    # Supervisor sees full simulated lifecycle including HUMAN_REVIEW_ROUTED & OFFICER webhook events
    notifs_sup = client.get("/api/notifications", headers=sup_hdr).json()
    sup_events = {n["event_type"] for n in notifs_sup}
    assert "HUMAN_REVIEW_ROUTED" in sup_events
    assert "DEPARTMENT_ASSIGNED" in sup_events
    assert client.get("/api/notifications?recipient_role=OFFICER", headers=off_hdr).status_code == 200


def test_periodic_sla_sweep_idempotency_sensitive_safeguards_and_scheduler_recovery(stage52_env):
    client, TestingSession, _calls, _stt, test_settings = stage52_env

    sup_hdr = {"Authorization": f"Bearer {create_access_token(actor_type='SUPERVISOR', actor_id='sup-sla52')}"}
    cit_hdr = {"Authorization": f"Bearer {create_access_token(actor_type='CITIZEN', actor_id='cit-sla52', session_id='s-52')}"}

    # Citizen cannot trigger supervisor SLA sweep (RBAC)
    assert client.post("/api/dashboard/sla-risk/sweep", headers=cit_hdr).status_code == 403

    with TestingSession() as db:
        now = datetime.now(timezone.utc)
        # 1. Overdue routine grievance (-3h)
        g_overdue = create_confirmed_grievance(
            db,
            actor=ActorContext(actor_type="AI_SYSTEM", actor_id="coord"),
            citizen_session_id="s-52",
            original_text="Pothole damage blocking school bus route.",
            normalised_text="Pothole damage blocking school bus route.",
            language="en",
            category_id="C001",
            broad_location_taluka="Nanded",
            broad_location_locality="School Road",
            urgency="low",
            confidence=0.9,
            citizen_confirmed=True,
            idempotency_key="sweep-overdue",
        )
        g_overdue.due_at = now - timedelta(hours=3)

        # 2. Approaching deadline warning case (+18h <= 24h warning, > 12h escalation)
        g_warning = create_confirmed_grievance(
            db,
            actor=ActorContext(actor_type="AI_SYSTEM", actor_id="coord"),
            citizen_session_id="s-52",
            original_text="Streetlight flicker near bus stand.",
            normalised_text="Streetlight flicker near bus stand.",
            language="en",
            category_id="C001",
            broad_location_taluka="Nanded",
            broad_location_locality="Bus Stand",
            urgency="low",
            confidence=0.9,
            citizen_confirmed=True,
            idempotency_key="sweep-warn",
        )
        g_warning.due_at = now + timedelta(hours=18)

        # 3. Sensitive HUMAN_REVIEW case approaching deadline (+4h) - must remain HUMAN_REVIEW
        g_sens = create_confirmed_grievance(
            db,
            actor=ActorContext(actor_type="AI_SYSTEM", actor_id="coord"),
            citizen_session_id="s-52",
            original_text="Sensitive harassment threat near Station Chowk.",
            normalised_text="Sensitive harassment complaint.",
            language="en",
            category_id="C017",
            broad_location_taluka="Nanded",
            broad_location_locality="Station Chowk Masked",
            urgency="high",
            confidence=0.89,
            citizen_confirmed=True,
            idempotency_key="sweep-sens",
        )
        g_sens.due_at = now + timedelta(hours=4)
        db.commit()

        # First sweep via API endpoint creates escalations cleanly
        resp1 = client.post("/api/dashboard/sla-risk/sweep", headers=sup_hdr)
        assert resp1.status_code == 200
        s1 = resp1.json()
        assert s1["scanned_count"] == 3
        assert s1["overdue_count"] == 1
        assert s1["new_escalations_created"] >= 2

        esc_count_after_1 = db.query(Escalation).count()
        esc_notif_after_1 = db.query(Notification).filter(Notification.payload_redacted.contains("SLA_ESCALATED")).count()
        audit_esc_after_1 = db.query(AuditEvent).filter(AuditEvent.action == "PROACTIVE_SLA_ESCALATION").count()

        # Repeated sweep MUST be strictly idempotent (zero duplicate escalations/notifications/audits)
        s2 = run_periodic_sla_sweep(
            db,
            model_path=test_settings.sla_model_path,
            warning_hours=24.0,
            escalation_hours=12.0,
        )
        assert s2["new_escalations_created"] == 0
        assert db.query(Escalation).count() == esc_count_after_1
        assert db.query(Notification).filter(Notification.payload_redacted.contains("SLA_ESCALATED")).count() == esc_notif_after_1
        assert db.query(AuditEvent).filter(AuditEvent.action == "PROACTIVE_SLA_ESCALATION").count() == audit_esc_after_1

        # Sensitive grievance retains HUMAN_REVIEW status and masked locality in notifications
        db.refresh(g_sens)
        assert g_sens.status == "HUMAN_REVIEW"
        sens_esc_notifs = list(
            db.scalars(select(Notification).where(Notification.grievance_id == g_sens.grievance_id)).all()
        )
        assert all("Station Chowk Masked" not in n.payload_redacted for n in sens_esc_notifs)

    # Async scheduler failure handling + clean recovery + clean shutdown
    call_counter = {"count": 0}

    def _flaky_session_factory():
        call_counter["count"] += 1
        if call_counter["count"] == 1:
            raise RuntimeError("Simulated transient Supabase pool timeout")
        return TestingSession()

    fast_settings = Settings(
        database_url="",
        sla_sweep_enabled=True,
        sla_sweep_interval_seconds=0.05,
        sla_model_path=test_settings.sla_model_path,
    )
    scheduler = SlaSweepScheduler(
        session_factory=_flaky_session_factory,
        app_settings=fast_settings,
        initial_delay_seconds=0.01,
    )

    async def _exercise_scheduler():
        await scheduler.start()
        await asyncio.sleep(0.25)
        await scheduler.stop()

    asyncio.run(_exercise_scheduler())
    assert scheduler.error_count >= 1
    assert scheduler.run_count >= 1
