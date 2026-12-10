import base64
import secrets
import sys
from pathlib import Path
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient
from langgraph.checkpoint.memory import InMemorySaver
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
)
from app.core.config import DEFAULT_RAW_DIR, Settings, settings  # noqa: E402
from app.core.security import create_access_token  # noqa: E402
from app.db.base import Base  # noqa: E402
from app.db.checkpointer import CheckpointManager, build_checkpoint_serializer  # noqa: E402
from app.db.models import AuditEvent, Grievance, HumanReview, IntakeSession  # noqa: E402
from app.db.session import SessionLocal, build_engine, get_db  # noqa: E402
from app.main import app  # noqa: E402
from app.services.llm_client import GeminiStructuredClient  # noqa: E402
from import_data import import_data  # noqa: E402


class _FakeModels:
    def __init__(self, handler):
        self._handler = handler

    def generate_content(self, *, model, contents, config):
        return self._handler(model=model, contents=contents, config=config)


class _FakeGenAiClient:
    def __init__(self, handler):
        self.models = _FakeModels(handler)


class _IsolatedEncryptedCheckpointManager:
    """Test CheckpointManager backed by a shared AES-GCM encrypted InMemorySaver."""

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


def _auth_header(role: str, actor_id: str, session_id: str | None = None) -> dict[str, str]:
    token = create_access_token(
        actor_type=role,  # type: ignore[arg-type]
        actor_id=actor_id,
        session_id=session_id,
    )
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture()
def integrated_api_env(tmp_path: Path):
    """Provide isolated SQLite DB seeded with official CSVs + encrypted InMemorySaver + TestClient."""
    db_file = tmp_path / "layer38_api.db"
    db_url = f"sqlite:///{db_file.as_posix()}"
    import_data(raw_dir=DEFAULT_RAW_DIR, database_url=db_url)
    engine = build_engine(database_url=db_url)
    Base.metadata.create_all(bind=engine)
    TestingSession = sessionmaker(bind=engine, autoflush=False, autocommit=False, future=True)

    key_b64 = base64.urlsafe_b64encode(secrets.token_bytes(32)).decode("ascii")
    test_cfg = Settings(
        database_url="",
        gemini_api_key="",
        checkpoint_encryption_key=key_b64,
        confidence_threshold=0.75,
    )
    mgr = _IsolatedEncryptedCheckpointManager(key_b64)

    def override_get_db():
        db = TestingSession()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_checkpoint_manager] = lambda: mgr
    app.dependency_overrides[get_intake_settings] = lambda: test_cfg
    app.dependency_overrides[get_intake_llm_client] = lambda: None

    with TestClient(app) as client:
        yield client, TestingSession, mgr
    app.dependency_overrides.clear()


def test_workflow_start_resume_clarify_confirm_and_idempotency(integrated_api_env):
    client, TestingSession, _mgr = integrated_api_env
    citizen_hdr = _auth_header("CITIZEN", "cit-38-a", session_id="sess-38-a")

    # 1. Start workflow with incomplete grievance requiring clarification
    start_resp = client.post(
        "/api/intake/text",
        headers=citizen_hdr,
        json={"text": "Potholes on the road are severe.", "language_hint": "en"},
    )
    assert start_resp.status_code == 200
    draft_data = start_resp.json()
    request_id = draft_data["request_id"]
    assert request_id.startswith("req-")
    assert draft_data["requires_confirmation"] is True
    assert draft_data["clarification_required"] is True
    assert len(draft_data["clarification_questions"]) >= 1
    assert draft_data["original_text"] == "Potholes on the road are severe."
    assert len(draft_data["workflow_trace"]) == 5

    # Zero grievances persisted before explicit confirmation
    with TestingSession() as db:
        assert db.query(Grievance).count() == 0

    # 2. Retrieve state via session retrieval endpoint
    get_resp = client.get(f"/api/intake/sessions/{request_id}", headers=citizen_hdr)
    assert get_resp.status_code == 200
    assert get_resp.json()["request_id"] == request_id

    # 3. Resume workflow with citizen clarification
    clarify_resp = client.post(
        f"/api/intake/{request_id}/clarify",
        headers=citizen_hdr,
        json={"response_text": "It is in Ward 4, Market Road since 2026-12-09."},
    )
    assert clarify_resp.status_code == 200
    clarified = clarify_resp.json()
    assert clarified["clarification_turn_count"] == 1
    assert clarified["clarification_complete"] is True
    assert clarified["clarification_required"] is False
    assert clarified["classification"]["category_id"] == "C001"
    assert clarified["policy"]["decision"] == "AUTO_ELIGIBLE"

    # 4. Reject confirmation when confirmed is False
    reject_resp = client.post(
        f"/api/intake/{request_id}/confirm",
        headers=citizen_hdr,
        json={"confirmed": False, "language": "en", "draft": clarified["draft"]},
    )
    assert reject_resp.status_code == 400
    with TestingSession() as db:
        assert db.query(Grievance).count() == 0

    # 5. Confirm explicitly and persist grievance
    edited_draft = dict(clarified["draft"])
    edited_draft["broad_location_taluka"] = "Haveli"
    edited_draft["broad_location_locality"] = "Ward 4, Market Road"
    confirm_resp = client.post(
        f"/api/intake/{request_id}/confirm",
        headers={**citizen_hdr, "Idempotency-Key": request_id},
        json={"confirmed": True, "language": "en", "draft": edited_draft},
    )
    assert confirm_resp.status_code == 200
    submitted = confirm_resp.json()
    assert submitted["public_reference"].startswith("GRV-")
    assert submitted["original_text"] == "Potholes on the road are severe."
    assert submitted["category_id"] == "C001"
    assert submitted["department_id"] == "D001"
    assert submitted["status"] == "ASSIGNED"
    assert len(submitted["status_history"]) >= 2
    assert len(submitted["audit_events"]) >= 3

    # 6. Duplicate confirmation retry does NOT create a duplicate grievance
    retry_resp = client.post(
        f"/api/intake/{request_id}/confirm",
        headers={**citizen_hdr, "Idempotency-Key": request_id},
        json={"confirmed": True, "language": "en", "draft": edited_draft},
    )
    assert retry_resp.status_code == 200
    assert retry_resp.json()["grievance_id"] == submitted["grievance_id"]
    assert retry_resp.json()["public_reference"] == submitted["public_reference"]
    with TestingSession() as db:
        assert db.query(Grievance).count() == 1
        session_row = db.get(IntakeSession, request_id)
        assert session_row is not None
        assert session_row.status == "SUBMITTED"
        assert session_row.grievance_id == submitted["grievance_id"]

    # 7. Clarifying after submission returns 409 Conflict
    post_clarify = client.post(
        f"/api/intake/{request_id}/clarify",
        headers=citizen_hdr,
        json={"response_text": "Extra note"},
    )
    assert post_clarify.status_code == 409


def test_rbac_and_citizen_session_ownership_isolation(integrated_api_env):
    client, _TestingSession, _mgr = integrated_api_env
    citizen_a = _auth_header("CITIZEN", "cit-a", session_id="sess-a")
    citizen_b = _auth_header("CITIZEN", "cit-b", session_id="sess-b")
    officer = _auth_header("OFFICER", "off-1")

    # Unauthenticated access rejected
    assert client.post("/api/intake/text", json={"text": "Water leak", "language_hint": "en"}).status_code == 401
    # Officer cannot invoke citizen intake endpoints
    assert client.post(
        "/api/intake/text", headers=officer, json={"text": "Water leak", "language_hint": "en"}
    ).status_code == 403

    # Extra client-supplied citizen_session_id rejected by strict schema
    spoof_resp = client.post(
        "/api/intake/text",
        headers=citizen_a,
        json={"text": "Water leak in Ward 2", "language_hint": "en", "citizen_session_id": "forged"},
    )
    assert spoof_resp.status_code == 422

    start = client.post(
        "/api/intake/sessions",
        headers=citizen_a,
        json={"text": "Water leak in Ward 2 since yesterday.", "language_hint": "en"},
    )
    assert start.status_code == 201
    req_id = start.json()["request_id"]

    # Citizen B cannot inspect, clarify, or confirm Citizen A's intake session (IDOR blocked)
    assert client.get(f"/api/intake/sessions/{req_id}", headers=citizen_b).status_code == 403
    assert client.post(
        f"/api/intake/{req_id}/clarify", headers=citizen_b, json={"response_text": "Ward 2"}
    ).status_code == 403
    assert client.post(
        f"/api/intake/{req_id}/confirm", headers=citizen_b, json={"confirmed": True}
    ).status_code == 403

    # Secrets and checkpoint internals must not leak in response
    body_text = start.text
    assert "checkpoint_encryption_key" not in body_text.lower()
    assert "aes256gcm" not in body_text.lower()


def test_sensitive_grievance_routing_privacy_and_ai_auto_close_prohibition(integrated_api_env):
    client, TestingSession, _mgr = integrated_api_env
    citizen_hdr = _auth_header("CITIZEN", "cit-sens", session_id="sess-sens")
    ai_hdr = _auth_header("AI_SYSTEM", "agent-worker")
    reviewer_hdr = _auth_header("HUMAN_REVIEWER", "rev-1")

    start = client.post(
        "/api/intake/text",
        headers=citizen_hdr,
        json={
            "text": "Official asked for bribe near bus stop; please hide my identity and phone 9876543210.",
            "language_hint": "en",
        },
    )
    assert start.status_code == 200
    data = start.json()
    req_id = data["request_id"]
    assert data["policy"]["sensitive"] is True
    assert data["policy"]["identity_hiding"] is True
    assert data["policy"]["human_review_required"] is True
    assert data["policy"]["ai_resolution_allowed"] is False
    assert data["draft"]["broad_location_locality"] == "Protected (Identity Masked)"
    assert "9876543210" not in data["normalised_text"]

    # Even if citizen tries passing a routine non-sensitive category override (C001) on confirm,
    # server-side policy gate still detects sensitivity and routes to HUMAN_REVIEW
    confirm = client.post(
        f"/api/intake/{req_id}/confirm",
        headers=citizen_hdr,
        json={
            "confirmed": True,
            "language": "en",
            "draft": {
                "category_id": "C001",
                "description": data["draft"]["description"],
                "broad_location_taluka": "Haveli",
                "broad_location_locality": "Bus Stop Area",
                "urgency": "high",
            },
        },
    )
    assert confirm.status_code == 200
    submitted = confirm.json()
    assert submitted["sensitive"] is True
    assert submitted["identity_hiding"] is True
    assert submitted["status"] == "HUMAN_REVIEW"
    assert submitted["broad_location_locality"] == "Protected (Identity Masked)"
    assert submitted["complainant_display"] == "Identity Masked (Policy Protected)"

    # Confirm HumanReview task created and AI_SYSTEM closure blocked with 403
    with TestingSession() as db:
        hr = db.query(HumanReview).filter(HumanReview.grievance_id == submitted["grievance_id"]).first()
        assert hr is not None
        assert hr.decision == "PENDING"

    block_close = client.patch(
        f"/api/grievances/{submitted['public_reference']}/status",
        headers=ai_hdr,
        json={"status": "CLOSED", "reason": "Attempt auto-close"},
    )
    assert block_close.status_code == 403

    # Authorized human reviewer can inspect and decide via existing Layer 2 API
    reviews = client.get("/api/reviews", headers=reviewer_hdr)
    assert reviews.status_code == 200
    assert any(r["grievance_id"] == submitted["grievance_id"] for r in reviews.json())


def test_orchestrated_workflow_with_mocked_gemini_and_supabase_postgres_checkpointing():
    if not settings.is_postgres_configured():
        pytest.skip("DATABASE_URL is not configured for live Supabase PostgreSQL API verification.")
    settings.resolved_checkpoint_encryption_key()

    def _gemini_handler(*, model, contents, config):
        if "Masked citizen complaint" in contents:
            return SimpleNamespace(
                parsed=GeminiLanguageSchema(
                    primary_language="mr",
                    is_code_mixed=False,
                    detected_languages=["mr"],
                    normalised_english_text="Water pipeline leakage in Ward 6 since 2026-12-09.",
                    intent_summary="Report pipeline leakage.",
                    confidence=0.92,
                )
            )
        if "Normalized English text" in contents:
            return SimpleNamespace(
                parsed=GeminiExtractionSchema(
                    grievance_description="Water pipeline leakage in Ward 6 since 2026-12-09.",
                    issue_type="water_supply_or_leakage",
                    location="Ward 6",
                    affected_area="Ward 6",
                    incident_date="2026-12-09",
                    incident_time=None,
                    department_hint="Water Supply",
                    urgency="high",
                    people_affected=None,
                    available_evidence=[],
                    missing_information=["incident_time", "people_affected", "available_evidence"],
                    extraction_confidence=0.91,
                )
            )
        if "Official Category Master" in contents:
            return SimpleNamespace(
                parsed=GeminiClassificationSchema(
                    category_id="C003",
                    classification_confidence=0.93,
                    alternative_categories=[],
                    classification_reason="Complaint describes pipeline water leakage.",
                    evidence_phrases=["Water pipeline leakage"],
                )
            )
        raise AssertionError(f"Unexpected Gemini call: {contents}")

    test_cfg = Settings(
        database_url=settings.database_url,
        gemini_api_key="mocked-key",
        checkpoint_encryption_key=settings.checkpoint_encryption_key,
        confidence_threshold=0.75,
    )
    mock_client = GeminiStructuredClient(
        app_settings=test_cfg,
        client_factory=lambda _k, _t: _FakeGenAiClient(_gemini_handler),
    )

    mgr_live = CheckpointManager(app_settings=settings, allow_in_memory_fallback=False, min_pool_size=1, max_pool_size=2)
    app.dependency_overrides[get_checkpoint_manager] = lambda: mgr_live
    app.dependency_overrides[get_intake_settings] = lambda: test_cfg
    app.dependency_overrides[get_intake_llm_client] = lambda: mock_client

    created_req_id: str | None = None
    created_grv_id: str | None = None
    citizen_hdr = _auth_header("CITIZEN", "cit-pg-test", session_id="sess-pg-test")

    try:
        with TestClient(app) as client:
            start = client.post(
                "/api/intake/text",
                headers=citizen_hdr,
                json={"text": "प्रभाग ६ मध्ये पाइप गळती होत आहे 2026-12-09 पासून.", "language_hint": "mr"},
            )
            assert start.status_code == 200
            draft_data = start.json()
            created_req_id = draft_data["request_id"]
            assert draft_data["classification"]["category_id"] == "C003"
            assert draft_data["policy"]["decision"] == "AUTO_ELIGIBLE"

            confirm = client.post(
                f"/api/intake/{created_req_id}/confirm",
                headers=citizen_hdr,
                json={"confirmed": True, "language": "mr", "draft": draft_data["draft"]},
            )
            assert confirm.status_code == 200
            created_grv_id = confirm.json()["grievance_id"]
            assert confirm.json()["category_id"] == "C003"
            assert confirm.json()["department_id"] == "D002"
            assert confirm.json()["status"] == "ASSIGNED"
    finally:
        app.dependency_overrides.clear()
        # Clean up synthetic test records from Supabase PostgreSQL
        with SessionLocal() as db:
            if created_req_id:
                session_obj = db.get(IntakeSession, created_req_id)
                if session_obj is not None:
                    db.delete(session_obj)
                    db.flush()
            if created_grv_id:
                from app.db.models import (
                    CaseLink,
                    Escalation,
                    Notification,
                    PrecedentLink,
                    SlaPrediction,
                    StatusHistory,
                )

                db.query(PrecedentLink).filter(PrecedentLink.grievance_id == created_grv_id).delete()
                db.query(CaseLink).filter(
                    (CaseLink.grievance_id == created_grv_id)
                    | (CaseLink.related_grievance_id == created_grv_id)
                ).delete(synchronize_session=False)
                db.query(SlaPrediction).filter(SlaPrediction.grievance_id == created_grv_id).delete()
                db.query(Escalation).filter(Escalation.grievance_id == created_grv_id).delete()
                db.query(HumanReview).filter(HumanReview.grievance_id == created_grv_id).delete()
                db.query(Notification).filter(Notification.grievance_id == created_grv_id).delete()
                db.query(StatusHistory).filter(StatusHistory.grievance_id == created_grv_id).delete()
                db.query(AuditEvent).filter(
                    AuditEvent.entity_id.in_([created_grv_id, created_req_id or ""])
                ).delete(synchronize_session=False)
                grv_obj = db.get(Grievance, created_grv_id)
                if grv_obj is not None:
                    db.delete(grv_obj)
            db.commit()
        if created_req_id and mgr_live._pool is not None:
            with mgr_live._pool.connection() as conn:
                for table in ("checkpoint_writes", "checkpoint_blobs", "checkpoints"):
                    conn.execute(f"DELETE FROM {table} WHERE thread_id = %s", (created_req_id,))
        mgr_live.shutdown()
