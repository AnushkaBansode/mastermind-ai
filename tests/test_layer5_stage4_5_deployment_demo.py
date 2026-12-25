import base64
from datetime import datetime, timedelta, timezone
import os
from pathlib import Path
import secrets
import sys
from types import SimpleNamespace

from fastapi.testclient import TestClient
from langgraph.checkpoint.memory import InMemorySaver
import pytest
from sqlalchemy import func, select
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
from app.core.security import create_access_token, hash_password  # noqa: E402
from app.db.base import Base  # noqa: E402
from app.db.checkpointer import build_checkpoint_serializer  # noqa: E402
from app.db.models import (  # noqa: E402
    AuditEvent,
    Grievance,
    HistoricalGrievance,
    HumanReview,
    Incident,
    IntakeSession,
)
from app.db.session import build_engine, get_db  # noqa: E402
from app.main import create_application  # noqa: E402
from app.services.grievance_service import create_confirmed_grievance  # noqa: E402
from app.services.langsmith_service import LangSmithTraceManager  # noqa: E402
from app.services.llm_client import GeminiStructuredClient  # noqa: E402
from app.services.rag_service import clear_rag_cache  # noqa: E402
from app.services.sla_service import clear_sla_artifact_cache, train_and_evaluate_sla_models  # noqa: E402
from demo_seed import DEMO_INCIDENT_ID, DEMO_PUBLIC_REFS, seed_demo_scenarios  # noqa: E402
from import_data import import_data  # noqa: E402
from index_historical_grievances import index_historical_grievances_from_db  # noqa: E402


class _MockLangSmithClient:
    def __init__(self) -> None:
        self.created_runs: list[dict] = []
        self.updated_runs: list[dict] = []

    def create_run(self, **kwargs):
        self.created_runs.append(kwargs)

    def update_run(self, run_id, **kwargs):
        self.updated_runs.append({"run_id": run_id, **kwargs})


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


def test_stage5_4_deployment_artifacts_and_secret_hygiene():
    required_files = [
        PROJECT_ROOT / "backend" / "Dockerfile",
        PROJECT_ROOT / "backend" / "docker-entrypoint.sh",
        PROJECT_ROOT / "frontend" / "Dockerfile",
        PROJECT_ROOT / "frontend" / "nginx.conf",
        PROJECT_ROOT / "docker-compose.yml",
        PROJECT_ROOT / ".dockerignore",
        PROJECT_ROOT / "frontend" / ".dockerignore",
        PROJECT_ROOT / ".env.example",
        PROJECT_ROOT / "docs" / "DEMO_AND_DEPLOYMENT.md",
    ]
    for path in required_files:
        assert path.exists(), f"Missing deployment artifact: {path}"

    dockerignore = (PROJECT_ROOT / ".dockerignore").read_text(encoding="utf-8")
    assert ".env" in dockerignore
    assert "data/chroma/" in dockerignore
    assert "data/models/" in dockerignore

    backend_dockerfile = (PROJECT_ROOT / "backend" / "Dockerfile").read_text(encoding="utf-8")
    assert "FROM python:3.13-slim AS builder" in backend_dockerfile
    assert "FROM python:3.13-slim AS runtime" in backend_dockerfile
    assert "/api/health/ready" in backend_dockerfile
    assert "USER mastermind" in backend_dockerfile

    entrypoint = (PROJECT_ROOT / "backend" / "docker-entrypoint.sh").read_text(encoding="utf-8")
    assert "python -m alembic -c /app/backend/alembic.ini upgrade head" in entrypoint
    assert "uvicorn app.main:app" in entrypoint

    frontend_dockerfile = (PROJECT_ROOT / "frontend" / "Dockerfile").read_text(encoding="utf-8")
    assert "FROM node:22-alpine AS build" in frontend_dockerfile
    assert "FROM nginx:1.27-alpine AS runtime" in frontend_dockerfile
    assert "/nginx-health" in frontend_dockerfile

    nginx_conf = (PROJECT_ROOT / "frontend" / "nginx.conf").read_text(encoding="utf-8")
    assert "proxy_pass http://backend:8000/api/;" in nginx_conf
    assert "try_files $uri $uri/ /index.html;" in nginx_conf

    compose = (PROJECT_ROOT / "docker-compose.yml").read_text(encoding="utf-8")
    assert "mastermind_chroma:/app/data/chroma" in compose
    assert "mastermind_models:/app/data/models" in compose
    assert "condition: service_healthy" in compose
    assert "env_file:" in compose


def test_stage5_5_demo_seed_idempotent_and_non_destructive_reset(tmp_path: Path):
    db_file = tmp_path / "demo_seed_test.db"
    db_url = f"sqlite:///{db_file.as_posix()}"

    import_data(raw_dir=DEFAULT_RAW_DIR, database_url=db_url)
    engine = build_engine(database_url=db_url)
    Base.metadata.create_all(bind=engine)
    TestingSession = sessionmaker(bind=engine, autoflush=False, autocommit=False, future=True)

    with TestingSession() as db:
        # Insert an unrelated pre-existing grievance that must NEVER be deleted by demo reset
        cit_actor = create_access_token(
            actor_type="CITIZEN",
            actor_id="cit-keep",
            session_id="sess-keep",
        )
        assert cit_actor
        from app.core.security import ActorContext

        keep_record = create_confirmed_grievance(
            db,
            actor=ActorContext(actor_type="CITIZEN", actor_id="cit-keep", session_id="sess-keep"),
            citizen_session_id="sess-keep",
            original_text="Streetlight not working near Municipal Market.",
            normalised_text="Streetlight outage near Municipal Market.",
            language="en",
            category_id="C009",
            broad_location_taluka="Nanded",
            broad_location_locality="Municipal Market",
            urgency="medium",
            confidence=0.91,
            citizen_confirmed=True,
            idempotency_key="keep-prod-record-001",
        )
        keep_ref = keep_record.public_reference

        first = seed_demo_scenarios(db, reset_first=False)
        assert set(first.seeded_references) == set(DEMO_PUBLIC_REFS)
        assert first.skipped_references == []
        assert first.incident_id == DEMO_INCIDENT_ID

        second = seed_demo_scenarios(db, reset_first=False)
        assert second.seeded_references == []
        assert set(second.skipped_references) == set(DEMO_PUBLIC_REFS)

        reset_summary = seed_demo_scenarios(db, reset_first=True)
        assert set(reset_summary.removed_references) == set(DEMO_PUBLIC_REFS)
        assert set(reset_summary.seeded_references) == set(DEMO_PUBLIC_REFS)

        # Verify unrelated grievance and 800 synthetic historical rows remain intact
        assert db.scalar(select(Grievance).where(Grievance.public_reference == keep_ref)) is not None
        assert (db.scalar(select(func.count()).select_from(HistoricalGrievance)) or 0) == 800
        assert (db.scalar(select(func.count()).select_from(Grievance).where(Grievance.public_reference.in_(DEMO_PUBLIC_REFS))) or 0) == 4
        assert db.get(Incident, DEMO_INCIDENT_ID) is not None


@pytest.fixture()
def stage5_final_validation_env(tmp_path: Path):
    db_file = tmp_path / "stage5_5_validation.db"
    db_url = f"sqlite:///{db_file.as_posix()}"
    chroma_dir = tmp_path / "chroma_store"
    model_path = tmp_path / "models" / "sla_model.joblib"

    import_data(raw_dir=DEFAULT_RAW_DIR, database_url=db_url)
    index_historical_grievances_from_db(database_url=db_url, persist_directory=chroma_dir, batch_size=200)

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

    key_b64 = base64.urlsafe_b64encode(secrets.token_bytes(32)).decode("ascii")
    test_settings = Settings(
        app_env="development",
        database_url="",
        chroma_persist_directory=str(chroma_dir),
        sla_model_path=str(model_path),
        gemini_api_key="test-gemini-key",
        auth_secret_key="stage5-5-test-signing-secret-key",
        checkpoint_encryption_key=key_b64,
        officer_login_password=hash_password("off-demo-pass"),
        supervisor_login_password=hash_password("sup-demo-pass"),
        human_reviewer_login_password=hash_password("rev-demo-pass"),
        langchain_tracing_v2=True,
        langchain_api_key="ls-test-key",
        langchain_project="mastermind-ai",
        confidence_threshold=0.75,
        rate_limit_enabled=False,
        sla_sweep_enabled=False,
    )

    gemini_calls: list[str] = []

    def _gemini_handler(*, model, contents, config):
        text_payload = str(contents)
        gemini_calls.append(text_payload)
        if "Masked citizen complaint" in text_payload:
            # First turn omits locality to exercise clarification loop when requested
            incomplete = "incomplete-case" in text_payload.lower()
            return SimpleNamespace(
                parsed=GeminiLanguageSchema(
                    primary_language="mr" if "पाणी" in text_payload else "en",
                    is_code_mixed=False,
                    detected_languages=["mr"] if "पाणी" in text_payload else ["en"],
                    normalised_english_text=(
                        "Drinking water pipeline leaking urgently near Station Road."
                        if not incomplete
                        else "Drinking water pipeline leaking urgently."
                    ),
                    intent_summary="Report urgent water supply pipeline leak.",
                    confidence=0.93,
                )
            )
        if "Normalized English text" in text_payload:
            incomplete = "station road" not in text_payload.lower() and "mudkhed" not in text_payload.lower()
            return SimpleNamespace(
                parsed=GeminiExtractionSchema(
                    grievance_description=text_payload[:200],
                    issue_type="water_supply_or_leakage",
                    location="Station Road" if not incomplete else None,
                    affected_area="Station Road" if not incomplete else None,
                    incident_date="2026-12-10",
                    incident_time=None,
                    department_hint="Water Supply",
                    urgency="high",
                    people_affected=None,
                    available_evidence=[],
                    missing_information=["location"] if incomplete else [],
                    extraction_confidence=0.92 if not incomplete else 0.78,
                )
            )
        if "Official Category Master" in text_payload:
            return SimpleNamespace(
                parsed=GeminiClassificationSchema(
                    category_id="C003",
                    classification_confidence=0.94,
                    alternative_categories=[],
                    classification_reason="Complaint describes water supply pipeline leakage.",
                    evidence_phrases=["pipeline leaking"],
                )
            )
        # Voice transcription branch
        return SimpleNamespace(text="Water pipeline leaking near Station Road Mudkhed")

    mock_gemini = GeminiStructuredClient(
        app_settings=test_settings,
        client_factory=lambda _k, _t: _FakeGenAiClient(_gemini_handler),
    )
    mock_ls = _MockLangSmithClient()
    mgr = _IsolatedCheckpointerManager(key_b64)
    trace_mgr = LangSmithTraceManager(app_settings=test_settings, client_factory=lambda _cfg: mock_ls)

    local_app = create_application(test_settings)

    def override_get_db():
        db = TestingSession()
        try:
            yield db
        finally:
            db.close()

    local_app.dependency_overrides[get_db] = override_get_db
    local_app.dependency_overrides[get_checkpoint_manager] = lambda: mgr
    local_app.dependency_overrides[get_intake_settings] = lambda: test_settings
    local_app.dependency_overrides[get_intake_llm_client] = lambda: mock_gemini
    local_app.dependency_overrides[get_langsmith_trace_manager] = lambda: trace_mgr

    clear_rag_cache()
    clear_sla_artifact_cache()
    with TestClient(local_app) as client:
        yield client, TestingSession, mock_ls, gemini_calls, test_settings
    local_app.dependency_overrides.clear()
    clear_rag_cache()
    clear_sla_artifact_cache()


def test_stage5_5_complete_three_scenarios_security_and_resilience(stage5_final_validation_env):
    client, TestingSession, mock_ls, gemini_calls, test_settings = stage5_final_validation_env

    # Auth endpoints: citizen session + staff logins
    cit1_resp = client.post("/api/auth/citizen-session", json={})
    cit2_resp = client.post("/api/auth/citizen-session", json={})
    assert cit1_resp.status_code == 200
    assert cit2_resp.status_code == 200
    cit1_hdr = {"Authorization": f"Bearer {cit1_resp.json()['access_token']}"}
    cit2_hdr = {"Authorization": f"Bearer {cit2_resp.json()['access_token']}"}

    off_tok = client.post(
        "/api/auth/login",
        json={"role": "OFFICER", "username": "officer_demo", "password": "off-demo-pass", "department_id": "D002"},
    ).json()["access_token"]
    off_d017_tok = client.post(
        "/api/auth/login",
        json={"role": "OFFICER", "username": "officer_wcd", "password": "off-demo-pass", "department_id": "D017"},
    ).json()["access_token"]
    sup_tok = client.post(
        "/api/auth/login",
        json={"role": "SUPERVISOR", "username": "supervisor_demo", "password": "sup-demo-pass"},
    ).json()["access_token"]
    rev_tok = client.post(
        "/api/auth/login",
        json={"role": "HUMAN_REVIEWER", "username": "reviewer_demo", "password": "rev-demo-pass"},
    ).json()["access_token"]
    off_hdr = {"Authorization": f"Bearer {off_tok}"}
    off_d017_hdr = {"Authorization": f"Bearer {off_d017_tok}"}
    sup_hdr = {"Authorization": f"Bearer {sup_tok}"}
    rev_hdr = {"Authorization": f"Bearer {rev_tok}"}

    # ------------------------------------------------------------------
    # SCENARIO 1: Clarification -> Confirmation -> RAG -> SLA -> Track
    # ------------------------------------------------------------------
    s1_start = client.post(
        "/api/intake/text",
        headers=cit1_hdr,
        json={"text": "incomplete-case पाणी पाइपलाइन फुटली आहे.", "language_hint": "mr"},
    )
    assert s1_start.status_code == 200
    s1_draft = s1_start.json()
    assert s1_draft["clarification_required"] is True

    # Cross-citizen IDOR protection on session retrieval
    assert client.get(f"/api/intake/sessions/{s1_draft['request_id']}", headers=cit2_hdr).status_code == 403

    s1_clarified = client.post(
        f"/api/intake/{s1_draft['request_id']}/clarify",
        headers=cit1_hdr,
        json={"response_text": "Mudkhed Station Road near water tank"},
    )
    assert s1_clarified.status_code == 200
    assert s1_clarified.json()["clarification_turn_count"] >= 1
    s1_edit = dict(s1_clarified.json()["draft"])
    s1_edit["category_id"] = "C003"
    s1_edit["broad_location_taluka"] = "Mudkhed"
    s1_edit["broad_location_locality"] = "Station Road"

    s1_confirm = client.post(
        f"/api/intake/{s1_draft['request_id']}/confirm",
        headers={**cit1_hdr, "Idempotency-Key": s1_draft["request_id"]},
        json={"confirmed": True, "language": "mr", "draft": s1_edit},
    )
    assert s1_confirm.status_code == 200
    s1_payload = s1_confirm.json()
    s1_ref = s1_payload["public_reference"]
    assert s1_ref.startswith("GRV-")
    assert s1_payload["department_id"] == "D002"
    assert len(s1_payload["precedents"]) >= 1
    assert s1_payload["sla_prediction"]["risk_band"] in {"LOW", "MEDIUM", "HIGH", "CRITICAL"}

    # Citizen tracking + cross-citizen ownership + simulated notification check + DB persistence
    s1_track = client.get(f"/api/grievances/{s1_ref}", headers=cit1_hdr)
    assert s1_track.status_code == 200
    assert s1_track.json()["department_id"] == "D002"
    assert client.get(f"/api/grievances/{s1_ref}", headers=cit2_hdr).status_code == 403
    cit1_notifs = client.get("/api/notifications", headers=cit1_hdr).json()
    assert any(n["public_reference"] == s1_ref and n["is_simulated"] is True for n in cit1_notifs)
    with TestingSession() as db:
        s1_row = db.scalar(select(Grievance).where(Grievance.grievance_id == s1_payload["grievance_id"]))
        assert s1_row is not None and s1_row.department_id == "D002"
        assert (
            db.scalar(
                select(func.count())
                .select_from(AuditEvent)
                .where(AuditEvent.entity_id == s1_payload["grievance_id"])
            )
            or 0
        ) >= 1

    # Voice upload validation + happy path
    bad_mime = client.post(
        "/api/intake/voice",
        headers=cit1_hdr,
        files={"audio_file": ("bad.txt", b"not audio", "text/plain")},
    )
    assert bad_mime.status_code == 415

    good_voice = client.post(
        "/api/intake/voice",
        headers=cit1_hdr,
        data={"language_hint": "en", "transcript_override": "Potholes on Station Road Mudkhed"},
        files={"audio_file": ("sample.wav", b"RIFF0000WAVEfmt ", "audio/wav")},
    )
    assert good_voice.status_code == 200
    assert "Station Road" in good_voice.json()["transcript"]

    # ------------------------------------------------------------------
    # SCENARIO 2: Sensitive Harassment Complaint -> LLM Blocked -> Reviewer
    # ------------------------------------------------------------------
    calls_before_s2 = len(gemini_calls)
    runs_before_s2 = len(mock_ls.created_runs)
    s2_start = client.post(
        "/api/intake/text",
        headers=cit1_hdr,
        json={
            "text": "Anonymous complaint: severe women harassment and safety threat at Station Road Depot call 9988776655.",
            "language_hint": "en",
        },
    )
    assert s2_start.status_code == 200
    s2_body = s2_start.json()
    assert s2_body["policy"]["human_review_required"] is True
    assert s2_body["policy"]["sensitive"] is True
    assert s2_body["policy"]["identity_hiding"] is True
    assert s2_body["langsmith_trace_url"] is None
    assert len(gemini_calls) == calls_before_s2  # Zero external Gemini calls
    assert len(mock_ls.created_runs) == runs_before_s2  # Zero LangSmith external export
    with TestingSession() as db:
        sess_row = db.scalar(select(IntakeSession).where(IntakeSession.request_id == s2_body["request_id"]))
        assert sess_row is not None and sess_row.external_tracing_enabled is False

    s2_edit = dict(s2_body["draft"])
    s2_edit["category_id"] = "C017"
    s2_edit["broad_location_taluka"] = "Mudkhed"
    s2_edit["broad_location_locality"] = "Secret Street House 9"
    s2_confirm = client.post(
        f"/api/intake/{s2_body['request_id']}/confirm",
        headers={**cit1_hdr, "Idempotency-Key": s2_body["request_id"]},
        json={"confirmed": True, "language": "en", "draft": s2_edit},
    )
    assert s2_confirm.status_code == 200
    s2_data = s2_confirm.json()
    s2_ref = s2_data["public_reference"]
    assert s2_data["status"] == "HUMAN_REVIEW"
    assert s2_data["sensitive"] is True
    assert s2_data["identity_hiding"] is True

    # AI_SYSTEM & D017 OFFICER cannot resolve sensitive case; cross-dept OFFICER D002 gets 403;
    # D017 OFFICER gets masked text/location; Audit access blocked for OFFICER on sensitive case
    ai_tok = create_access_token(
        actor_type="AI_SYSTEM",
        actor_id="workflow_engine",
        auth_secret=test_settings.resolved_auth_secret(),
    )
    assert client.patch(
        f"/api/grievances/{s2_ref}/status",
        headers={"Authorization": f"Bearer {ai_tok}"},
        json={"status": "RESOLVED", "reason": "Attempt AI auto close"},
    ).status_code == 403
    assert client.patch(
        f"/api/grievances/{s2_ref}/status",
        headers=off_d017_hdr,
        json={"status": "RESOLVED", "reason": "Attempt officer close"},
    ).status_code == 403
    assert client.get(f"/api/grievances/{s2_ref}", headers=off_hdr).status_code == 403
    assert client.get(f"/api/audit-logs?entity_id={s2_data['grievance_id']}", headers=off_d017_hdr).status_code == 403

    s2_off_view = client.get(f"/api/grievances/{s2_ref}", headers=off_d017_hdr).json()
    assert s2_off_view["original_text"] == "Protected (Identity Masked)"
    assert s2_off_view["normalised_text"] == "Protected (Identity Masked)"
    assert s2_off_view["broad_location_locality"] == "Protected (Identity Masked)"
    assert "Secret Street House 9" not in str(s2_off_view)
    assert "9988776655" not in str(s2_off_view)

    # Authorized HUMAN_REVIEWER retains unmasked original statement & approves review; CITIZEN & OFFICER blocked
    rev_view = client.get(f"/api/grievances/{s2_ref}", headers=rev_hdr).json()
    assert "women harassment" in rev_view["original_text"].lower()
    assert rev_view["broad_location_locality"] == "Protected (Identity Masked)"
    assert client.get("/api/reviews", headers=off_d017_hdr).status_code == 403
    reviews = client.get("/api/reviews", headers=rev_hdr).json()
    s2_rev = next(r for r in reviews if r["grievance_id"] == s2_data["grievance_id"])
    assert client.post(
        f"/api/reviews/{s2_rev['review_id']}/decision",
        headers=cit1_hdr,
        json={"decision": "APPROVED", "reason": "Unauthorized attempt"},
    ).status_code == 403
    rev_ok = client.post(
        f"/api/reviews/{s2_rev['review_id']}/decision",
        headers=rev_hdr,
        json={"decision": "APPROVED", "reason": "Verified confidential support routing."},
    )
    assert rev_ok.status_code == 200
    assert rev_ok.json()["decision"] == "APPROVED"

    # Supervisor audit trail records review approval & blocked attempts
    s2_audits = client.get(f"/api/audit-logs?entity_id={s2_data['grievance_id']}", headers=sup_hdr).json()
    assert any(a["action"] == "ATTEMPT_AUTO_CLOSE_SENSITIVE" and a["result"] == "BLOCKED" for a in s2_audits)
    assert any(a["action"] == "ATTEMPT_UNAUTHORIZED_CLOSE_PROTECTED" and a["result"] == "BLOCKED" for a in s2_audits)

    # ------------------------------------------------------------------
    # SCENARIO 3: Duplicate Water Complaints -> Shared Incident + SLA Sweep
    # ------------------------------------------------------------------
    s3_start = client.post(
        "/api/intake/text",
        headers=cit2_hdr,
        json={"text": "Water pipeline burst and heavy leakage near Station Road Mudkhed.", "language_hint": "en"},
    )
    assert s3_start.status_code == 200
    s3_draft = s3_start.json()
    s3_edit = dict(s3_draft["draft"])
    s3_edit["category_id"] = "C003"
    s3_edit["broad_location_taluka"] = "Mudkhed"
    s3_edit["broad_location_locality"] = "Station Road"
    s3_confirm = client.post(
        f"/api/intake/{s3_draft['request_id']}/confirm",
        headers={**cit2_hdr, "Idempotency-Key": s3_draft["request_id"]},
        json={"confirmed": True, "language": "en", "draft": s3_edit},
    )
    assert s3_confirm.status_code == 200
    s3_data = s3_confirm.json()
    assert s3_data["public_reference"] != s1_ref
    assert s3_data["grievance_id"] != s1_payload["grievance_id"]
    assert s3_data["root_incident_id"] is not None
    assert len(s3_data["duplicate_candidates"]) >= 1

    inc = client.get(f"/api/incidents/{s3_data['root_incident_id']}", headers=off_hdr)
    assert inc.status_code == 200
    assert len(inc.json()["linked_references"]) >= 2
    assert set([s1_ref, s3_data["public_reference"]]).issubset(set(inc.json()["linked_references"]))
    # Cross-department officer D017 cannot view D002 incident or D002 grievance
    assert client.get(f"/api/incidents/{s3_data['root_incident_id']}", headers=off_d017_hdr).status_code == 403
    assert client.get(f"/api/grievances/{s3_data['public_reference']}", headers=off_d017_hdr).status_code == 403

    # Independent status update preserves separate timelines for S1 vs S3
    assert (
        client.patch(
            f"/api/grievances/{s1_ref}/status",
            headers=off_hdr,
            json={"status": "IN_PROGRESS", "reason": "Crew dispatched for primary report."},
        ).status_code
        == 200
    )
    assert client.get(f"/api/grievances/{s1_ref}", headers=cit1_hdr).json()["status"] == "IN_PROGRESS"
    assert client.get(f"/api/grievances/{s3_data['public_reference']}", headers=cit2_hdr).json()["status"] == "ASSIGNED"

    # Move S3 deadline near breach and run idempotent SLA sweep + supervisor acknowledgment
    with TestingSession() as db:
        row = db.scalar(select(Grievance).where(Grievance.grievance_id == s3_data["grievance_id"]))
        assert row is not None
        row.due_at = datetime.now(timezone.utc) + timedelta(hours=3)
        db.commit()

    sweep1 = client.post("/api/dashboard/sla-risk/sweep", headers=sup_hdr)
    assert sweep1.status_code == 200
    assert sweep1.json()["new_escalations_created"] >= 1
    sweep2 = client.post("/api/dashboard/sla-risk/sweep", headers=sup_hdr)
    assert sweep2.status_code == 200
    assert sweep2.json()["new_escalations_created"] == 0

    sup_dash = client.get("/api/dashboard/sla-risk", headers=sup_hdr).json()
    esc_id = sup_dash["escalations"][0]["escalation_id"]
    assert client.post(f"/api/dashboard/sla-risk/{esc_id}/acknowledge", headers=sup_hdr).status_code == 200

    # ------------------------------------------------------------------
    # RELIABILITY: Degraded mode when optional ChromaDB & ML artifacts absent
    # ------------------------------------------------------------------
    assert client.get("/api/health/ready?strict=true").status_code == 200
    os.remove(test_settings.sla_model_path)
    clear_sla_artifact_cache()
    assert client.get("/api/health/ready").status_code == 200
    assert client.get("/api/health/ready?strict=true").status_code == 503
