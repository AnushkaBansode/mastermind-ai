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
from app.core.security import create_access_token  # noqa: E402
from app.db.base import Base  # noqa: E402
from app.db.checkpointer import build_checkpoint_serializer  # noqa: E402
from app.db.models import (  # noqa: E402
    AuditEvent,
    CaseLink,
    Escalation,
    Grievance,
    HistoricalGrievance,
    Incident,
    PrecedentLink,
    SlaPrediction,
    StatusHistory,
)
from app.db.session import build_engine, get_db  # noqa: E402
from app.main import app  # noqa: E402
from app.services.langsmith_service import LangSmithTraceManager  # noqa: E402
from app.services.llm_client import GeminiStructuredClient  # noqa: E402
from app.services.sla_service import (  # noqa: E402
    persist_sla_prediction_and_escalation,
    predict_sla_breach,
    train_and_evaluate_sla_models,
)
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


@pytest.fixture()
def layer4_e2e_env(tmp_path: Path):
    db_file = tmp_path / "layer4_e2e.db"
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

    gemini_calls: list[str] = []

    def _gemini_handler(*, model, contents, config):
        gemini_calls.append(contents)
        if "Masked citizen complaint" in contents:
            return SimpleNamespace(
                parsed=GeminiLanguageSchema(
                    primary_language="en",
                    is_code_mixed=False,
                    detected_languages=["en"],
                    normalised_english_text="Water pipeline leakage disrupting street supply on Station Road.",
                    intent_summary="Report pipeline leakage.",
                    confidence=0.93,
                )
            )
        if "Normalized English text" in contents:
            return SimpleNamespace(
                parsed=GeminiExtractionSchema(
                    grievance_description="Water pipeline leakage disrupting street supply on Station Road.",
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
                    extraction_confidence=0.92,
                )
            )
        if "Official Category Master" in contents:
            return SimpleNamespace(
                parsed=GeminiClassificationSchema(
                    category_id="C003",
                    classification_confidence=0.94,
                    alternative_categories=[],
                    classification_reason="Complaint describes water supply pipeline leakage.",
                    evidence_phrases=["Water pipeline leakage"],
                )
            )
        raise AssertionError(f"Unexpected Gemini call: {contents}")

    key_b64 = base64.urlsafe_b64encode(secrets.token_bytes(32)).decode("ascii")
    test_settings = Settings(
        database_url="",
        chroma_persist_directory=str(chroma_dir),
        sla_model_path=str(model_path),
        gemini_api_key="test-gemini-key",
        checkpoint_encryption_key=key_b64,
        langchain_tracing_v2=True,
        langchain_api_key="ls-test-key",
        langchain_project="mastermind-ai",
        confidence_threshold=0.75,
    )
    mock_gemini = GeminiStructuredClient(
        app_settings=test_settings,
        client_factory=lambda _k, _t: _FakeGenAiClient(_gemini_handler),
    )
    mock_ls = _MockLangSmithClient()
    mgr = _IsolatedCheckpointerManager(key_b64)
    trace_mgr = LangSmithTraceManager(app_settings=test_settings, client_factory=lambda _cfg: mock_ls)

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
        yield client, TestingSession, mock_ls, gemini_calls
    app.dependency_overrides.clear()


def test_scenario1_normal_routine_grievance_and_execution_order(layer4_e2e_env):
    client, TestingSession, mock_ls, _gemini_calls = layer4_e2e_env

    cit_tok = client.post(
        "/api/auth/token",
        json={"actor_type": "CITIZEN", "actor_id": "cit-s1", "session_id": "sess-s1"},
    ).json()["access_token"]
    cit_hdr = {"Authorization": f"Bearer {cit_tok}"}
    other_tok = client.post(
        "/api/auth/token",
        json={"actor_type": "CITIZEN", "actor_id": "cit-s1-other", "session_id": "sess-s1-other"},
    ).json()["access_token"]

    start = client.post(
        "/api/intake/text",
        headers=cit_hdr,
        json={
            "text": "My contact is 9000000001 email demo.citizen@example.invalid. Water pipeline leakage on Station Road since 2026-12-10.",
            "language_hint": "en",
        },
    )
    assert start.status_code == 200
    draft = start.json()
    assert draft["langsmith_trace_url"] is not None
    # Verify PII scrubbed from root LangSmith payload
    start_str = str(mock_ls.created_runs[0])
    assert "9000000001" not in start_str
    assert "demo.citizen@example.invalid" not in start_str

    edited = dict(draft["draft"])
    edited["category_id"] = "C003"
    edited["broad_location_taluka"] = "Mudkhed"
    edited["broad_location_locality"] = "Station Road"

    confirm = client.post(
        f"/api/intake/{draft['request_id']}/confirm",
        headers={**cit_hdr, "Idempotency-Key": draft["request_id"]},
        json={"confirmed": True, "language": "en", "draft": edited},
    )
    assert confirm.status_code == 200
    receipt = confirm.json()
    assert receipt["public_reference"].startswith("GRV-")
    assert receipt["category_id"] == "C003"
    assert receipt["department_id"] == "D002"
    assert receipt["status"] == "ASSIGNED"
    assert len(receipt["precedents"]) == 3
    assert receipt["sla_prediction"]["model_source"] == "trained_ml_model"
    assert receipt["sla_prediction"]["risk_band"] in {"LOW", "MEDIUM", "HIGH", "CRITICAL"}

    # Verify exact post-confirmation execution ordering in workflow_trace
    node_names = [step["node_name"] for step in receipt["workflow_trace"]]
    assert node_names.index("action") < node_names.index("rag") < node_names.index("duplicate_detection") < node_names.index("sla_prediction")

    # Verify citizen session ownership & tracking API
    assert client.get(f"/api/grievances/{receipt['public_reference']}", headers=cit_hdr).status_code == 200
    assert (
        client.get(
            f"/api/grievances/{receipt['public_reference']}",
            headers={"Authorization": f"Bearer {other_tok}"},
        ).status_code
        == 403
    )

    with TestingSession() as db:
        assert db.query(PrecedentLink).filter(PrecedentLink.grievance_id == receipt["grievance_id"]).count() == 3
        assert db.query(SlaPrediction).filter(SlaPrediction.grievance_id == receipt["grievance_id"]).count() == 1
        agents = {
            a.agent_name
            for a in db.scalars(
                select(AuditEvent).where(AuditEvent.entity_id == receipt["grievance_id"])
            ).all()
        }
        assert {"grievance_coordination_agent", "rag_agent", "duplicate_detection_agent", "sla_prediction_agent"}.issubset(
            agents
        )


def test_scenario2_sensitive_harassment_privacy_human_review_and_rbac(layer4_e2e_env):
    client, _TestingSession, mock_ls, gemini_calls = layer4_e2e_env
    gemini_calls.clear()
    mock_ls.created_runs.clear()

    cit_tok = client.post(
        "/api/auth/token",
        json={"actor_type": "CITIZEN", "actor_id": "cit-s2", "session_id": "sess-s2"},
    ).json()["access_token"]
    cit_hdr = {"Authorization": f"Bearer {cit_tok}"}
    off_hdr = {"Authorization": f"Bearer {create_access_token(actor_type='OFFICER', actor_id='off-s2')}"}
    sup_hdr = {"Authorization": f"Bearer {create_access_token(actor_type='SUPERVISOR', actor_id='sup-s2')}"}
    rev_hdr = {"Authorization": f"Bearer {create_access_token(actor_type='HUMAN_REVIEWER', actor_id='rev-s2')}"}
    ai_hdr = {"Authorization": f"Bearer {create_access_token(actor_type='AI_SYSTEM', actor_id='ai-s2')}"}

    start = client.post(
        "/api/intake/text",
        headers=cit_hdr,
        json={
            "text": "Urgent workplace harassment and safety threat near Civil Lines; keep my identity anonymous (9000000002).",
            "language_hint": "en",
        },
    )
    assert start.status_code == 200
    draft = start.json()
    assert draft["policy"]["sensitive"] is True
    assert draft["policy"]["identity_hiding"] is True
    assert draft["langsmith_trace_url"] is None
    # Sensitive case must NEVER call external Gemini or external LangSmith
    assert len(gemini_calls) == 0
    assert len(mock_ls.created_runs) == 0

    confirm = client.post(
        f"/api/intake/{draft['request_id']}/confirm",
        headers={**cit_hdr, "Idempotency-Key": draft["request_id"]},
        json={"confirmed": True, "language": "en", "draft": draft["draft"]},
    )
    assert confirm.status_code == 200
    receipt = confirm.json()
    assert receipt["status"] == "HUMAN_REVIEW"
    assert receipt["broad_location_locality"] == "Protected (Identity Masked)"
    assert receipt["complainant_display"] == "Identity Masked (Policy Protected)"
    assert receipt["langsmith_trace_url"] is None
    assert len(mock_ls.created_runs) == 0
    assert receipt["duplicate_candidates"] == []

    # AI_SYSTEM must be hard-blocked from auto-resolving or auto-closing
    for target in ("RESOLVED", "CLOSED"):
        blocked = client.patch(
            f"/api/grievances/{receipt['public_reference']}/status",
            headers=ai_hdr,
            json={"status": target, "reason": "Unauthorized auto close attempt"},
        )
        assert blocked.status_code == 403

    # RBAC on Human Review queue: citizen and officer get 403; supervisor and human reviewer get 200
    assert client.get("/api/reviews", headers=cit_hdr).status_code == 403
    assert client.get("/api/reviews", headers=off_hdr).status_code == 403
    sup_reviews = client.get("/api/reviews", headers=sup_hdr)
    assert sup_reviews.status_code == 200

    rev_list = client.get("/api/reviews", headers=rev_hdr).json()
    assert len(rev_list) == 1
    assert rev_list[0]["auto_close_blocked"] is True
    assert rev_list[0]["masked_complainant_label"] == "Identity Masked (Policy Protected)"

    # Supervisor dashboard monitors human review count accurately
    sup_dash = client.get("/api/dashboard/sla-risk", headers=sup_hdr).json()
    assert sum(w["human_review_cases"] for w in sup_dash["workloads"]) >= 1

    # Human reviewer approves routing
    dec = client.post(
        f"/api/reviews/{rev_list[0]['review_id']}/decision",
        headers=rev_hdr,
        json={"decision": "APPROVED", "reason": "Verified protected intake; assigned to authorized cell."},
    )
    assert dec.status_code == 200
    assert dec.json()["decision"] == "APPROVED"


def test_scenario3_duplicate_water_complaints_supervisor_escalation_and_node_failure_safety(
    layer4_e2e_env, monkeypatch
):
    client, TestingSession, _mock_ls, _gemini_calls = layer4_e2e_env

    tok_a = client.post(
        "/api/auth/token",
        json={"actor_type": "CITIZEN", "actor_id": "cit-w1", "session_id": "sess-w1"},
    ).json()["access_token"]
    tok_b = client.post(
        "/api/auth/token",
        json={"actor_type": "CITIZEN", "actor_id": "cit-w2", "session_id": "sess-w2"},
    ).json()["access_token"]
    hdr_a = {"Authorization": f"Bearer {tok_a}"}
    hdr_b = {"Authorization": f"Bearer {tok_b}"}
    sup_hdr = {"Authorization": f"Bearer {create_access_token(actor_type='SUPERVISOR', actor_id='sup-w')}"}
    off_hdr = {"Authorization": f"Bearer {create_access_token(actor_type='OFFICER', actor_id='off-w')}"}

    # Citizen A submits first water supply complaint
    s_a = client.post(
        "/api/intake/text",
        headers=hdr_a,
        json={
            "text": "Water pipeline leakage flooding Station Road in Mudkhed since 2026-12-09.",
            "language_hint": "en",
        },
    ).json()
    d_a = dict(s_a["draft"])
    d_a["category_id"] = "C003"
    d_a["broad_location_taluka"] = "Mudkhed"
    d_a["broad_location_locality"] = "Station Road"
    d_a["urgency"] = "high"
    r_a = client.post(
        f"/api/intake/{s_a['request_id']}/confirm",
        headers={**hdr_a, "Idempotency-Key": s_a["request_id"]},
        json={"confirmed": True, "language": "en", "draft": d_a},
    ).json()

    # Citizen B submits duplicate water supply complaint
    s_b = client.post(
        "/api/intake/text",
        headers=hdr_b,
        json={
            "text": "Burst water supply pipeline leaking flood water on Station Road Mudkhed today.",
            "language_hint": "en",
        },
    ).json()
    d_b = dict(s_b["draft"])
    d_b["category_id"] = "C003"
    d_b["broad_location_taluka"] = "Mudkhed"
    d_b["broad_location_locality"] = "Station Road"
    d_b["urgency"] = "high"
    r_b = client.post(
        f"/api/intake/{s_b['request_id']}/confirm",
        headers={**hdr_b, "Idempotency-Key": s_b["request_id"]},
        json={"confirmed": True, "language": "en", "draft": d_b},
    ).json()

    assert r_b["root_incident_id"] is not None
    assert r_b["public_reference"] != r_a["public_reference"]
    assert r_b["duplicate_candidates"][0]["public_reference"] == r_a["public_reference"]

    # Individual records retain independent timelines when officer updates only ticket A
    client.patch(
        f"/api/grievances/{r_a['public_reference']}/status",
        headers=off_hdr,
        json={"status": "IN_PROGRESS", "reason": "Water crew dispatched."},
    )
    assert client.get(f"/api/grievances/{r_a['public_reference']}", headers=hdr_a).json()["status"] == "IN_PROGRESS"
    assert client.get(f"/api/grievances/{r_b['public_reference']}", headers=hdr_b).json()["status"] == "ASSIGNED"

    # Simulate pre-deadline window (4.5h before SLA deadline) to verify proactive escalation & acknowledgment
    with TestingSession() as db:
        grv_b = db.get(Grievance, r_b["grievance_id"])
        assert grv_b is not None
        grv_b.due_at = datetime.now(timezone.utc) + timedelta(hours=4.5)
        db.commit()
        model_path = Path(app.dependency_overrides[get_intake_settings]().sla_model_path)
        pred_b = predict_sla_breach(db, grievance=grv_b, model_path=model_path)
        assert pred_b.risk_level == "CRITICAL"
        assert pred_b.escalation_triggered is True
        persist_sla_prediction_and_escalation(db, grievance=grv_b, prediction=pred_b, commit_audit=True)

    # Verify Escalation & Supervisor Dashboard acknowledgment + Incident details endpoint
    inc_id = r_b["root_incident_id"]
    inc_resp = client.get(f"/api/incidents/{inc_id}", headers=sup_hdr)
    assert inc_resp.status_code == 200
    assert set(inc_resp.json()["linked_references"]) == {r_a["public_reference"], r_b["public_reference"]}

    sup_dash = client.get("/api/dashboard/sla-risk", headers=sup_hdr).json()
    assert len(sup_dash["incidents"]) == 1
    assert len(sup_dash["escalations"]) >= 1
    esc_id = sup_dash["escalations"][0]["escalation_id"]
    assert client.post(f"/api/dashboard/sla-risk/{esc_id}/acknowledge", headers=sup_hdr).json()["acknowledged"] is True

    # Failure safety test: simulated RAG failure post-confirmation must NOT lose the confirmed grievance
    from app.services import rag_service

    def _boom(*args, **kwargs):
        raise RuntimeError("Simulated ChromaDB disk failure")

    monkeypatch.setattr(rag_service, "run_post_confirmation_rag", _boom)

    tok_c = client.post(
        "/api/auth/token",
        json={"actor_type": "CITIZEN", "actor_id": "cit-fail", "session_id": "sess-fail"},
    ).json()["access_token"]
    hdr_c = {"Authorization": f"Bearer {tok_c}"}
    s_c = client.post(
        "/api/intake/text",
        headers=hdr_c,
        json={"text": "Water supply leakage near Central Chowk since today.", "language_hint": "en"},
    ).json()
    c_c = client.post(
        f"/api/intake/{s_c['request_id']}/confirm",
        headers={**hdr_c, "Idempotency-Key": s_c["request_id"]},
        json={"confirmed": True, "language": "en", "draft": s_c["draft"]},
    )
    assert c_c.status_code == 200
    assert c_c.json()["public_reference"].startswith("GRV-")
    with TestingSession() as db:
        assert db.get(Grievance, c_c.json()["grievance_id"]) is not None
