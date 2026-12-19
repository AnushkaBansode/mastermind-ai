import base64
from datetime import datetime, timedelta, timezone
import secrets
import sys
from pathlib import Path
from uuid import uuid4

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
from app.db.models import AuditEvent, Escalation, Grievance, HistoricalGrievance, SlaPrediction  # noqa: E402
from app.db.session import build_engine, get_db  # noqa: E402
from app.main import app  # noqa: E402
from app.services.grievance_service import create_confirmed_grievance, update_grievance_status  # noqa: E402
from app.services.langsmith_service import LangSmithTraceManager  # noqa: E402
from app.services.sla_service import (  # noqa: E402
    LEAKAGE_FORBIDDEN_COLUMNS,
    SLA_FALLBACK_MODEL_VERSION,
    calculate_breach_probability,
    classify_sla_risk,
    explain_sla_risk,
    persist_sla_prediction_and_escalation,
    predict_sla_breach,
    prepare_historical_sla_dataset,
    train_and_evaluate_sla_models,
)
from import_data import import_data  # noqa: E402


class _TestEncryptedCheckpointerManager:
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
def sla_env(tmp_path: Path):
    db_file = tmp_path / "layer4_sla.db"
    db_url = f"sqlite:///{db_file.as_posix()}"
    chroma_dir = tmp_path / "empty_chroma"
    model_path = tmp_path / "models" / "sla_test_model.joblib"

    import_data(raw_dir=DEFAULT_RAW_DIR, database_url=db_url)
    engine = build_engine(database_url=db_url)
    Base.metadata.create_all(bind=engine)
    TestingSession = sessionmaker(bind=engine, autoflush=False, autocommit=False, future=True)

    with TestingSession() as db:
        hist_rows = list(
            db.scalars(
                select(HistoricalGrievance).order_by(HistoricalGrievance.grievance_id.asc())
            ).all()
        )
    train_report = train_and_evaluate_sla_models(hist_rows, model_output_path=model_path, random_state=42)

    key_b64 = base64.urlsafe_b64encode(secrets.token_bytes(32)).decode("ascii")
    test_settings = Settings(
        database_url="",
        chroma_persist_directory=str(chroma_dir),
        sla_model_path=str(model_path),
        gemini_api_key="",
        checkpoint_encryption_key=key_b64,
        langchain_tracing_v2=False,
        confidence_threshold=0.75,
    )
    mgr = _TestEncryptedCheckpointerManager(key_b64)
    ls_mgr = LangSmithTraceManager(app_settings=test_settings)

    def override_get_db():
        db = TestingSession()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_checkpoint_manager] = lambda: mgr
    app.dependency_overrides[get_intake_settings] = lambda: test_settings
    app.dependency_overrides[get_intake_llm_client] = lambda: None
    app.dependency_overrides[get_langsmith_trace_manager] = lambda: ls_mgr

    with TestClient(app) as client:
        yield client, TestingSession, model_path, train_report
    app.dependency_overrides.clear()


def test_dataset_preparation_leakage_prevention_and_reproducible_training(sla_env, tmp_path: Path):
    _client, TestingSession, _model_path, report1 = sla_env

    with TestingSession() as db:
        rows = list(
            db.scalars(
                select(HistoricalGrievance).order_by(HistoricalGrievance.grievance_id.asc())
            ).all()
        )

    feat_rows, targets, summary = prepare_historical_sla_dataset(rows)
    assert summary["total_historical_records"] == 800
    assert summary["completed_training_records"] == 496
    assert summary["open_excluded_records"] == 304
    assert summary["breached_count"] == 324
    assert summary["within_sla_count"] == 172
    assert summary["is_synthetic_dataset"] is True

    # Strict target-leakage check
    used_cols = set(feat_rows[0].keys())
    assert used_cols.isdisjoint(LEAKAGE_FORBIDDEN_COLUMNS)
    assert len(feat_rows) == len(targets) == 496

    # Reproducibility check with second run
    report2 = train_and_evaluate_sla_models(
        rows,
        model_output_path=tmp_path / "models" / "sla_repro.joblib",
        random_state=42,
    )
    assert report1["selected_model"] == report2["selected_model"]
    assert report1["logistic_regression"] == report2["logistic_regression"]
    assert report1["random_forest"] == report2["random_forest"]
    assert report1["train_samples"] == 372
    assert report1["test_samples"] == 124
    assert 0.5 < report1["logistic_regression"]["roc_auc"] <= 1.0
    assert 0.5 < report1["random_forest"]["roc_auc"] <= 1.0


def test_sla_prediction_probabilities_risk_bands_and_missing_model_fallback(sla_env, tmp_path: Path):
    _client, TestingSession, model_path, _report = sla_env

    assert classify_sla_risk(0.84) == "CRITICAL"
    assert classify_sla_risk(0.65) == "HIGH"
    assert classify_sla_risk(0.45) == "MEDIUM"
    assert classify_sla_risk(0.20) == "LOW"
    assert classify_sla_risk(0.40, remaining_hours=4.0) == "CRITICAL"

    with TestingSession() as db:
        grv = create_confirmed_grievance(
            db,
            actor=ActorContext(actor_type="AI_SYSTEM", actor_id="test_sla"),
            citizen_session_id="sess-sla-1",
            original_text="Major water pipeline rupture on Market Road.",
            normalised_text="Major water pipeline rupture on Market Road.",
            language="en",
            category_id="C003",
            broad_location_taluka="Nanded",
            broad_location_locality="Market Road",
            urgency="high",
            confidence=0.92,
            citizen_confirmed=True,
            idempotency_key=f"idem-{uuid4()}",
        )
        # Simulate near-deadline condition (< 10h remaining)
        grv.due_at = datetime.now(timezone.utc) + timedelta(hours=4.5)
        db.commit()
        db.refresh(grv)

        ml_pred = predict_sla_breach(db, grievance=grv, model_path=model_path)
        assert ml_pred.model_source == "trained_ml_model"
        assert "sklearn-sla-predictor-v1" in ml_pred.predicted_model
        assert 0.0 <= ml_pred.breach_probability <= 1.0
        assert ml_pred.risk_level == "CRITICAL"
        assert ml_pred.escalation_triggered is True
        assert any("Scikit-learn ML model" in factor for factor in ml_pred.risk_factors)
        assert ml_pred.prediction_timestamp

        # Test persistence + proactive escalation + idempotency
        pred1, esc1 = persist_sla_prediction_and_escalation(
            db, grievance=grv, prediction=ml_pred, commit_audit=True
        )
        assert pred1 is not None and esc1 is not None
        assert esc1.acknowledged is False

        persist_sla_prediction_and_escalation(
            db, grievance=grv, prediction=ml_pred, commit_audit=True
        )
        assert db.query(SlaPrediction).filter(SlaPrediction.grievance_id == grv.grievance_id).count() == 1
        assert db.query(Escalation).filter(Escalation.grievance_id == grv.grievance_id).count() == 1

        # Missing-model deterministic fallback verification
        fb_pred = predict_sla_breach(db, grievance=grv, model_path=tmp_path / "nonexistent_model.joblib")
        assert fb_pred.model_source == "deterministic_fallback"
        assert fb_pred.predicted_model == SLA_FALLBACK_MODEL_VERSION
        assert 0.0 <= fb_pred.breach_probability <= 1.0
        assert any("Deterministic SLA rule fallback" in f for f in fb_pred.risk_factors)

    # Direct helper check when artifact missing
    p_val, p_model, p_src = calculate_breach_probability(
        {
            "category_id": "C001",
            "department_id": "D001",
            "priority": "HIGH",
            "broad_location_taluka": "Nanded",
            "sla_days": 5,
            "sensitive": 0,
            "identity_hiding": 0,
            "complaint_length": 45,
            "submission_month": 12,
            "submission_dayofweek": 3,
        },
        model_path=tmp_path / "missing.joblib",
    )
    assert p_src == "deterministic_fallback"
    assert p_model == SLA_FALLBACK_MODEL_VERSION
    assert 0.05 <= p_val <= 0.98
    assert explain_sla_risk({"priority": "HIGH", "sla_days": 5}, breach_probability=p_val, risk_level="MEDIUM", remaining_hours=40.0, model_source=p_src)


def test_sensitive_safeguards_langgraph_node_rbac_and_supervisor_escalation_flow(sla_env):
    client, TestingSession, _model_path, _report = sla_env

    cit_tok = client.post(
        "/api/auth/token",
        json={"actor_type": "CITIZEN", "actor_id": "cit-sla", "session_id": "sess-sla"},
    ).json()["access_token"]
    cit_hdr = {"Authorization": f"Bearer {cit_tok}"}
    sup_hdr = {"Authorization": f"Bearer {create_access_token(actor_type='SUPERVISOR', actor_id='sup-sla')}"}
    ai_hdr = {"Authorization": f"Bearer {create_access_token(actor_type='AI_SYSTEM', actor_id='sla_agent')}"}

    # Citizen submits a sensitive women-safety complaint (must remain HUMAN_REVIEW + trigger proactive critical escalation if high risk)
    start = client.post(
        "/api/intake/text",
        headers=cit_hdr,
        json={
            "text": "Urgent women safety harassment threat near Vazirabad bus stop, hide my identity please.",
            "language_hint": "en",
        },
    )
    assert start.status_code == 200
    draft_data = start.json()
    edited = dict(draft_data["draft"])
    edited["category_id"] = "C017"
    edited["urgency"] = "high"

    confirm = client.post(
        f"/api/intake/{draft_data['request_id']}/confirm",
        headers={**cit_hdr, "Idempotency-Key": draft_data["request_id"]},
        json={"confirmed": True, "language": "en", "draft": edited},
    )
    assert confirm.status_code == 200
    receipt = confirm.json()
    assert receipt["status"] == "HUMAN_REVIEW"
    assert receipt["sensitive"] is True
    assert receipt["identity_hiding"] is True
    assert any(step["node_name"] == "sla_prediction" for step in receipt["workflow_trace"])
    assert receipt["sla_prediction"]["model_source"] == "trained_ml_model"
    assert "sklearn-sla-predictor-v1" in receipt["sla_prediction"]["model_version"]

    # AI_SYSTEM must STILL be hard-blocked from resolving/closing sensitive grievance after SLA prediction
    blocked = client.patch(
        f"/api/grievances/{receipt['public_reference']}/status",
        headers=ai_hdr,
        json={"status": "CLOSED", "reason": "Automated attempt"},
    )
    assert blocked.status_code == 403

    # Citizen cannot access Supervisor SLA dashboard (RBAC check)
    assert client.get("/api/dashboard/sla-risk", headers=cit_hdr).status_code == 403

    # Verify DB persistence & audit trail + force pre-deadline escalation visibility if needed
    with TestingSession() as db:
        pred_row = db.scalar(select(SlaPrediction).where(SlaPrediction.grievance_id == receipt["grievance_id"]))
        assert pred_row is not None
        assert "sklearn-sla-predictor-v1" in pred_row.model_version

        audit = db.scalar(
            select(AuditEvent).where(
                AuditEvent.entity_id == receipt["grievance_id"],
                AuditEvent.agent_name == "sla_prediction_agent",
                AuditEvent.action == "PREDICT_SLA_RISK",
            )
        )
        assert audit is not None

        # Ensure due_at within 5h generates/verifies proactive escalation without exposing sensitive text
        grv = db.get(Grievance, receipt["grievance_id"])
        assert grv is not None
        grv.due_at = datetime.now(timezone.utc) + timedelta(hours=5.0)
        db.commit()
        res = predict_sla_breach(db, grievance=grv, model_path=_model_path)
        _p, esc = persist_sla_prediction_and_escalation(db, grievance=grv, prediction=res, commit_audit=True)
        assert esc is not None
        assert "Vazirabad" not in esc.reason_summary
        assert grv.status == "HUMAN_REVIEW"

    # Supervisor sees escalation alert and acknowledges it persistently
    sup_dash = client.get("/api/dashboard/sla-risk", headers=sup_hdr)
    assert sup_dash.status_code == 200
    escs = sup_dash.json()["escalations"]
    assert any(e["public_reference"] == receipt["public_reference"] for e in escs)
    target_esc_id = next(e["escalation_id"] for e in escs if e["public_reference"] == receipt["public_reference"])

    ack = client.post(f"/api/dashboard/sla-risk/{target_esc_id}/acknowledge", headers=sup_hdr)
    assert ack.status_code == 200
    assert ack.json()["acknowledged"] is True

    sup_after = client.get("/api/dashboard/sla-risk", headers=sup_hdr).json()
    matched = next(e for e in sup_after["escalations"] if e["escalation_id"] == target_esc_id)
    assert matched["acknowledged"] is True


def test_sla_missing_features_resolved_exclusion_escalation_stage_audit_and_rbac(sla_env):
    client, TestingSession, model_path, _report = sla_env
    actor = ActorContext(actor_type="AI_SYSTEM", actor_id="test_seeder")

    with TestingSession() as db:
        # 1. Missing optional features (category_id=None, taluka="", created_at=None) handled safely
        partial_grv = Grievance(
            grievance_id=str(uuid4()),
            public_reference="GRV-PARTIAL-01",
            citizen_session_id="sess-partial",
            original_text="Streetlight not working",
            normalised_text="Streetlight not working",
            language="en",
            category_id=None,
            department_id=None,
            broad_location_taluka="",
            broad_location_locality="",
            urgency="high",
            status="HUMAN_REVIEW",
            confidence=0.5,
            sensitive=False,
            identity_hiding=False,
            policy_decision="HUMAN_REVIEW",
            policy_reason_codes_json="[]",
            created_at=None,  # type: ignore[arg-type]
            due_at=datetime.now(timezone.utc) + timedelta(hours=14),
        )
        res_partial = predict_sla_breach(db, grievance=partial_grv, model_path=model_path)
        assert 0.0 <= res_partial.breach_probability <= 1.0
        assert res_partial.risk_level in {"HIGH", "CRITICAL"}

        # 2. Escalation stage upgrade HIGH -> CRITICAL records ESCALATION_STAGE_UPDATED audit event
        grv = create_confirmed_grievance(
            db,
            actor=actor,
            citizen_session_id="sess-stage",
            original_text="Water pipe burst in Nanded",
            normalised_text="Water pipe burst in Nanded",
            language="en",
            category_id="C003",
            broad_location_taluka="Nanded",
            broad_location_locality="Station Road",
            urgency="high",
            confidence=0.92,
            citizen_confirmed=True,
            idempotency_key=f"idem-{uuid4()}",
        )
        grv.due_at = datetime.now(timezone.utc) + timedelta(hours=15)
        db.commit()

        pred_high = predict_sla_breach(db, grievance=grv, model_path=model_path)
        pred_high.risk_level = "HIGH"
        pred_high.escalation_triggered = True
        _p1, esc1 = persist_sla_prediction_and_escalation(db, grievance=grv, prediction=pred_high, commit_audit=True)
        assert esc1 is not None and esc1.risk_band == "HIGH"

        grv.due_at = datetime.now(timezone.utc) + timedelta(hours=2)
        db.commit()
        pred_crit = predict_sla_breach(db, grievance=grv, model_path=model_path)
        assert pred_crit.risk_level == "CRITICAL"
        _p2, esc2 = persist_sla_prediction_and_escalation(db, grievance=grv, prediction=pred_crit, commit_audit=True)
        assert esc2 is not None and esc2.risk_band == "CRITICAL"

        stage_audit = db.scalar(
            select(AuditEvent).where(
                AuditEvent.action == "ESCALATION_STAGE_UPDATED",
                AuditEvent.entity_id == esc2.escalation_id,
            )
        )
        assert stage_audit is not None
        assert stage_audit.input_ref == "HIGH"
        assert stage_audit.output_ref == "CRITICAL"

        # 3. Resolved grievance never triggers new escalation
        update_grievance_status(
            db,
            id_or_ref=grv.public_reference,
            new_status="RESOLVED",
            reason="Pipe repaired",
            actor=ActorContext(actor_type="OFFICER", actor_id="off-1"),
        )
        db.refresh(grv)
        pred_resolved = predict_sla_breach(db, grievance=grv, model_path=model_path)
        assert pred_resolved.escalation_triggered is False

    # 4. RBAC: citizen cannot access supervisor SLA dashboard or trigger sweep
    cit_tok = create_access_token(actor_type="CITIZEN", actor_id="cit-1", session_id="sess-1")
    cit_hdr = {"Authorization": f"Bearer {cit_tok}"}
    assert client.get("/api/dashboard/sla-risk", headers=cit_hdr).status_code == 403
    assert client.post("/api/dashboard/sla-risk/sweep", headers=cit_hdr).status_code == 403
