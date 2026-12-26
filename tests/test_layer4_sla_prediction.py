import base64
from datetime import datetime, timedelta, timezone
import secrets
import sys
from pathlib import Path
from uuid import uuid4

from fastapi.testclient import TestClient
import joblib
from langgraph.checkpoint.memory import InMemorySaver
import pytest
from sklearn.compose import ColumnTransformer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler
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
from app.db.models import AuditEvent, CategoryMaster, Department, Escalation, Grievance, HistoricalGrievance, SlaPrediction  # noqa: E402
from app.db.session import build_engine, get_db  # noqa: E402
from app.main import app, create_application  # noqa: E402
from app.services.grievance_service import create_confirmed_grievance, update_grievance_status  # noqa: E402
from app.services.langsmith_service import LangSmithTraceManager  # noqa: E402
from app.services.sla_service import (  # noqa: E402
    LEAKAGE_FORBIDDEN_COLUMNS,
    PREDICTIVE_FEATURE_COLUMNS,
    SLA_FALLBACK_MODEL_VERSION,
    _load_sla_artifact,
    calculate_breach_probability,
    check_sla_model_readiness,
    classify_sla_risk,
    clear_sla_artifact_cache,
    explain_sla_risk,
    persist_sla_prediction_and_escalation,
    predict_sla_breach,
    prepare_historical_sla_dataset,
    resolve_sla_model_path,
    run_periodic_sla_sweep,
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


def test_real_sla_artifact_loads_across_working_dirs_and_performs_inference(monkeypatch: pytest.MonkeyPatch):
    """Real artifact smoke test verifying trained model loading from non-root CWDs and live inference."""
    real_artifact_path = PROJECT_ROOT / "data" / "models" / "sla_breach_model_v1.joblib"
    assert real_artifact_path.exists(), f"Expected trained SLA artifact at {real_artifact_path}"

    # Simulate starting backend from backend/ directory with relative default setting
    monkeypatch.chdir(BACKEND_DIR)
    clear_sla_artifact_cache()

    resolved = resolve_sla_model_path("./data/models/sla_breach_model_v1.joblib")
    assert resolved.resolve() == real_artifact_path.resolve()

    readiness = check_sla_model_readiness("./data/models/sla_breach_model_v1.joblib")
    assert readiness["status"] == "ready"
    assert readiness["artifact_available"] is True
    assert readiness["model_loaded"] is True
    assert readiness["preprocessing_ready"] is True
    assert readiness["schema_validated"] is True
    assert readiness["inference_ready"] is True
    assert "sklearn-sla-predictor-v1" in str(readiness["model_version"])
    assert readiness["reason"] == "ok"

    # Real inference smoke test using cached trained model + preprocessing pipeline
    art_1 = _load_sla_artifact("./data/models/sla_breach_model_v1.joblib")
    art_2 = _load_sla_artifact("./data/models/sla_breach_model_v1.joblib")
    assert art_1 is not None and art_1 is art_2

    sample_row = {
        "category_id": "C003",
        "department_id": "D002",
        "priority": "HIGH",
        "broad_location_taluka": "Nanded",
        "sla_days": 5,
        "sensitive": 0,
        "identity_hiding": 0,
        "complaint_length": 78,
        "submission_month": 12,
        "submission_dayofweek": 3,
    }
    prob, model_ver, model_src = calculate_breach_probability(
        sample_row,
        model_path="./data/models/sla_breach_model_v1.joblib",
    )
    assert model_src == "trained_ml_model"
    assert "sklearn-sla-predictor-v1" in model_ver
    assert 0.0 <= prob <= 1.0


def test_sla_artifact_validation_edge_cases_and_runtime_resilience(tmp_path: Path, sla_env):
    """Verify missing, corrupted, unfitted preprocessing, schema mismatch, invalid input, inference errors, and readiness."""
    _client, _TestingSession, valid_model_path, _report = sla_env
    clear_sla_artifact_cache()

    valid_row = {
        "category_id": "C001",
        "department_id": "D001",
        "priority": "HIGH",
        "broad_location_taluka": "Nanded",
        "sla_days": 5,
        "sensitive": 0,
        "identity_hiding": 0,
        "complaint_length": 55,
        "submission_month": 11,
        "submission_dayofweek": 2,
    }

    # 1. Missing model artifact
    missing_path = tmp_path / "does_not_exist.joblib"
    miss_ready = check_sla_model_readiness(missing_path)
    assert miss_ready["status"] == "degraded"
    assert miss_ready["artifact_available"] is False
    assert miss_ready["model_loaded"] is False
    assert miss_ready["preprocessing_ready"] is False
    assert miss_ready["inference_ready"] is False
    assert miss_ready["model_version"] == SLA_FALLBACK_MODEL_VERSION
    assert miss_ready["reason"] == "missing_artifact"

    # 2. Corrupted artifact bytes
    corrupt_path = tmp_path / "corrupt_sla.joblib"
    corrupt_path.write_bytes(b"not-a-valid-joblib-pickle")
    corrupt_ready = check_sla_model_readiness(corrupt_path)
    assert corrupt_ready["status"] == "degraded"
    assert corrupt_ready["artifact_available"] is True
    assert corrupt_ready["model_loaded"] is False
    assert corrupt_ready["reason"] == "corrupted_artifact"
    p_corrupt, m_corrupt, s_corrupt = calculate_breach_probability(valid_row, model_path=corrupt_path)
    assert s_corrupt == "deterministic_fallback"
    assert m_corrupt == SLA_FALLBACK_MODEL_VERSION
    assert 0.05 <= p_corrupt <= 0.98

    # 3. Feature schema mismatch
    valid_art = joblib.load(valid_model_path)
    bad_schema_path = tmp_path / "bad_schema.joblib"
    joblib.dump({**valid_art, "feature_columns": ["wrong_col_1", "wrong_col_2"]}, bad_schema_path)
    schema_ready = check_sla_model_readiness(bad_schema_path)
    assert schema_ready["status"] == "degraded"
    assert schema_ready["schema_validated"] is False
    assert schema_ready["reason"] == "schema_mismatch"

    # 4. Unfitted preprocessing pipeline
    unfitted_pipeline = Pipeline(
        [
            (
                "prep",
                ColumnTransformer(
                    [("cat", OneHotEncoder(handle_unknown="ignore"), [0, 1, 2, 3]), ("num", StandardScaler(), [4, 5, 6, 7, 8, 9])]
                ),
            ),
            ("clf", LogisticRegression()),
        ]
    )
    unfitted_path = tmp_path / "unfitted_prep.joblib"
    joblib.dump(
        {
            "pipeline": unfitted_pipeline,
            "model_version": "unfitted-test-v1",
            "feature_columns": list(PREDICTIVE_FEATURE_COLUMNS),
        },
        unfitted_path,
    )
    prep_ready = check_sla_model_readiness(unfitted_path)
    assert prep_ready["status"] == "degraded"
    assert prep_ready["preprocessing_ready"] is False
    assert prep_ready["reason"] == "preprocessing_not_ready"

    # 5. Invalid prediction inputs never crash and fall back safely
    for bad_input in (
        None,
        {},
        {"priority": "HIGH", "sla_days": "invalid"},
        {**valid_row, "sla_days": 0},
        {**valid_row, "submission_month": 99},
        {**valid_row, "complaint_length": float("nan")},
    ):
        prob, ver, src = calculate_breach_probability(bad_input, model_path=valid_model_path)  # type: ignore[arg-type]
        assert src == "deterministic_fallback"
        assert ver == SLA_FALLBACK_MODEL_VERSION
        assert 0.05 <= prob <= 0.98

    # 6. Runtime model inference failure (NaN / exception) cleanly activates deterministic fallback
    class _ExplodingPipeline:
        def predict_proba(self, _x):
            raise RuntimeError("Simulated inference crash")

    clear_sla_artifact_cache()
    with pytest.MonkeyPatch.context() as mp:
        mp.setattr(
            "app.services.sla_service._load_sla_artifact",
            lambda model_path=None: {"pipeline": _ExplodingPipeline(), "model_version": "broken-runtime-v1"},
        )
        prob_err, ver_err, src_err = calculate_breach_probability(valid_row, model_path=valid_model_path)
        assert src_err == "deterministic_fallback"
        assert ver_err == SLA_FALLBACK_MODEL_VERSION
        assert 0.05 <= prob_err <= 0.98


def test_lifespan_initializes_sla_model_and_readiness_exposes_non_secret_status(tmp_path: Path):
    """Verify FastAPI startup lifespan warms/validates SLA model and /api/health/ready reports truthfully without paths."""
    db_file = tmp_path / "lifespan_sla.db"
    db_url = f"sqlite:///{db_file.as_posix()}"
    import_data(raw_dir=DEFAULT_RAW_DIR, database_url=db_url)
    engine = build_engine(database_url=db_url)
    Base.metadata.create_all(bind=engine)
    TestingSession = sessionmaker(bind=engine, autoflush=False, autocommit=False, future=True)

    app_settings = Settings(
        app_env="development",
        database_url="",
        auth_secret_key="sla-recovery-test-secret",
        checkpoint_encryption_key=base64.urlsafe_b64encode(secrets.token_bytes(32)).decode("ascii"),
        sla_model_path="./data/models/sla_breach_model_v1.joblib",
        sla_sweep_enabled=False,
    )
    recovered_app = create_application(app_settings)

    def override_get_db():
        db = TestingSession()
        try:
            yield db
        finally:
            db.close()

    recovered_app.dependency_overrides[get_db] = override_get_db
    clear_sla_artifact_cache()

    with TestClient(recovered_app) as client:
        startup_status = getattr(recovered_app.state, "sla_model_status", None)
        assert startup_status is not None
        assert startup_status["status"] == "ready"
        assert startup_status["model_loaded"] is True
        assert startup_status["preprocessing_ready"] is True
        assert startup_status["inference_ready"] is True

        ready_resp = client.get("/api/health/ready")
        assert ready_resp.status_code == 200
        sla_check = ready_resp.json()["checks"]["sla_model"]
        assert sla_check["status"] == "ready"
        assert sla_check["artifact_available"] is True
        assert sla_check["model_loaded"] is True
        assert sla_check["preprocessing_ready"] is True
        assert sla_check["schema_validated"] is True
        assert sla_check["inference_ready"] is True
        assert "sklearn-sla-predictor-v1" in sla_check["model_version"]
        assert sla_check["reason"] == "ok"
        assert "sla_breach_model_v1.joblib" not in str(sla_check)
        assert "MASTERmind" not in str(sla_check)

    recovered_app.dependency_overrides.clear()
    engine.dispose()


def test_complete_real_sla_workflow_isolation_reassignment_and_explainability(tmp_path: Path):
    """End-to-end SLA verification using REAL data/models/sla_breach_model_v1.joblib across all actors."""
    real_model_path = PROJECT_ROOT / "data" / "models" / "sla_breach_model_v1.joblib"
    assert real_model_path.exists()

    db_file = tmp_path / "complete_sla_workflow.db"
    db_url = f"sqlite:///{db_file.as_posix()}"
    import_data(raw_dir=DEFAULT_RAW_DIR, database_url=db_url)
    engine = build_engine(database_url=db_url)
    Base.metadata.create_all(bind=engine)
    TestingSession = sessionmaker(bind=engine, autoflush=False, autocommit=False, future=True)

    secret_val = "complete-sla-workflow-secret"
    key_b64 = base64.urlsafe_b64encode(secrets.token_bytes(32)).decode("ascii")
    wf_settings = Settings(
        app_env="development",
        database_url="",
        auth_secret_key=secret_val,
        checkpoint_encryption_key=key_b64,
        sla_model_path=str(real_model_path),
        chroma_persist_directory=str(tmp_path / "empty_chroma"),
        gemini_api_key="",
        langchain_tracing_v2=False,
        langsmith_tracing=False,
        sla_sweep_enabled=False,
    )
    wf_app = create_application(wf_settings)
    mgr = _TestEncryptedCheckpointerManager(key_b64)
    ls_mgr = LangSmithTraceManager(app_settings=wf_settings)

    def override_get_db():
        db = TestingSession()
        try:
            yield db
        finally:
            db.close()

    wf_app.dependency_overrides[get_db] = override_get_db
    wf_app.dependency_overrides[get_checkpoint_manager] = lambda: mgr
    wf_app.dependency_overrides[get_intake_settings] = lambda: wf_settings
    wf_app.dependency_overrides[get_intake_llm_client] = lambda: None
    wf_app.dependency_overrides[get_langsmith_trace_manager] = lambda: ls_mgr
    clear_sla_artifact_cache()

    with TestingSession() as db:
        categories = list(db.scalars(select(CategoryMaster).where(CategoryMaster.sensitive.is_(False))).all())
        assert len(categories) >= 2
        cat_a = categories[0]
        cat_b = next(c for c in categories[1:] if c.responsible_department_id != cat_a.responsible_department_id)
        dept_a = cat_a.responsible_department_id
        dept_b = cat_b.responsible_department_id

    cit_tok = create_access_token(
        actor_type="CITIZEN",
        actor_id="cit-wf-1",
        session_id="sess-wf-1",
        auth_secret=secret_val,
    )
    cit_hdr = {"Authorization": f"Bearer {cit_tok}"}
    off_a_hdr = {
        "Authorization": f"Bearer {create_access_token(actor_type='OFFICER', actor_id='off-a', department_id=dept_a, auth_secret=secret_val)}"
    }
    off_b_hdr = {
        "Authorization": f"Bearer {create_access_token(actor_type='OFFICER', actor_id='off-b', department_id=dept_b, auth_secret=secret_val)}"
    }
    sup_hdr = {
        "Authorization": f"Bearer {create_access_token(actor_type='SUPERVISOR', actor_id='sup-admin', auth_secret=secret_val)}"
    }
    rev_hdr = {
        "Authorization": f"Bearer {create_access_token(actor_type='HUMAN_REVIEWER', actor_id='rev-wf', auth_secret=secret_val)}"
    }

    with TestClient(wf_app) as client:
        # 1. Citizen intake -> draft -> confirmation -> real Logistic Regression SLA inference
        start = client.post(
            "/api/intake/text",
            headers=cit_hdr,
            json={
                "text": "Severe road pothole and blocked drain on Station Road causing traffic hazard.",
                "language_hint": "en",
            },
        )
        assert start.status_code == 200
        req_id = start.json()["request_id"]
        draft = dict(start.json()["draft"])
        draft["category_id"] = cat_a.category_id
        draft["broad_location_taluka"] = "Nanded"
        draft["broad_location_locality"] = "Station Road"
        draft["urgency"] = "high"

        confirm = client.post(
            f"/api/intake/{req_id}/confirm",
            headers={**cit_hdr, "Idempotency-Key": req_id},
            json={"confirmed": True, "language": "en", "draft": draft},
        )
        assert confirm.status_code == 200
        receipt = confirm.json()
        ref_a = receipt["public_reference"]
        sla_a = receipt["sla_prediction"]
        assert sla_a["model_source"] == "trained_ml_model"
        assert sla_a["model_version"] == "sklearn-sla-predictor-v1-logistic_regression"
        assert 0.0 <= sla_a["predicted_risk"] <= 1.0
        assert sla_a["risk_band"] in {"LOW", "MEDIUM", "HIGH", "CRITICAL"}
        assert any("ML feature drivers (Logistic Regression):" in d for d in sla_a["drivers"])
        assert any("deadline NOT breached" in d for d in sla_a["drivers"])
        assert any("not a confirmed breach" in d for d in sla_a["drivers"])

        # 2. Direct grievance creation (POST /api/grievances) also persists SlaPrediction for Dept B
        direct = client.post(
            "/api/grievances",
            headers=cit_hdr,
            json={
                "citizen_session_id": "sess-wf-1",
                "original_text": "Garbage collection vehicle delayed in Cidco Sector 2.",
                "normalised_text": "Garbage collection vehicle delayed in Cidco Sector 2.",
                "language": "en",
                "category_id": cat_b.category_id,
                "broad_location_taluka": "Nanded",
                "broad_location_locality": "Cidco Sector 2",
                "urgency": "high",
                "confidence": 0.92,
                "citizen_confirmed": True,
            },
        )
        assert direct.status_code == 201
        ref_b = direct.json()["public_reference"]
        assert direct.json()["sla_prediction"]["model_source"] == "trained_ml_model"
        assert direct.json()["sla_prediction"]["model_version"] == "sklearn-sla-predictor-v1-logistic_regression"

        with TestingSession() as db:
            # Verify persisted SlaPrediction row exists for BOTH confirmation and direct creation
            g_a = db.scalar(select(Grievance).where(Grievance.public_reference == ref_a))
            g_b = db.scalar(select(Grievance).where(Grievance.public_reference == ref_b))
            assert g_a is not None and g_b is not None
            pred_a = db.scalar(select(SlaPrediction).where(SlaPrediction.grievance_id == g_a.grievance_id))
            pred_b = db.scalar(select(SlaPrediction).where(SlaPrediction.grievance_id == g_b.grievance_id))
            assert pred_a is not None and pred_b is not None
            assert pred_b.model_version == "sklearn-sla-predictor-v1-logistic_regression"

            # Make Dept B case approaching deadline (8h left) so escalation triggers cleanly on sweep
            g_b.due_at = datetime.now(timezone.utc) + timedelta(hours=8)
            db.commit()

            sweep = run_periodic_sla_sweep(db, model_path=real_model_path, warning_hours=24.0, escalation_hours=12.0)
            assert sweep["scanned_count"] >= 2
            assert sweep["escalated_count"] >= 1

        # 3. Officer access & strict department isolation
        off_a_list = client.get("/api/grievances", headers=off_a_hdr)
        assert off_a_list.status_code == 200
        off_a_refs = {g["public_reference"] for g in off_a_list.json()}
        assert ref_a in off_a_refs
        assert ref_b not in off_a_refs

        # Officer A forbidden from viewing Dept B grievance or Dept B escalation dashboard
        assert client.get(f"/api/grievances/{ref_b}", headers=off_a_hdr).status_code == 403
        off_a_dash = client.get("/api/dashboard/sla-risk", headers=off_a_hdr)
        assert off_a_dash.status_code == 200
        dash_a_json = off_a_dash.json()
        assert all(w["department_id"] == dept_a for w in dash_a_json["workloads"])
        assert all(e["public_reference"] != ref_b for e in dash_a_json["escalations"])
        assert client.post(f"/api/dashboard/sla-risk/ESC-{ref_b}/acknowledge", headers=off_a_hdr).status_code == 403

        # 4. Supervisor / District Admin sees ALL departments + escalations + can acknowledge & refresh prediction on reassign
        sup_dash = client.get("/api/dashboard/sla-risk", headers=sup_hdr)
        assert sup_dash.status_code == 200
        sup_json = sup_dash.json()
        assert len(sup_json["workloads"]) >= 2
        assert any(e["public_reference"] == ref_b for e in sup_json["escalations"])
        assert client.post(f"/api/dashboard/sla-risk/ESC-{ref_b}/acknowledge", headers=sup_hdr).status_code == 200

        # Supervisor reassigns grievance A -> Dept B -> SlaPrediction refreshes cleanly
        reassigned = client.patch(
            f"/api/grievances/{ref_a}/assign",
            headers=sup_hdr,
            json={"department_id": dept_b, "reason": "Transferred for coordinated departmental SLA action."},
        )
        assert reassigned.status_code == 200
        assert reassigned.json()["department_id"] == dept_b
        assert reassigned.json()["sla_prediction"]["model_source"] == "trained_ml_model"

        # Officer B now sees both A & B; Human Reviewer can also inspect SLA dashboard cleanly
        assert client.get(f"/api/grievances/{ref_a}", headers=off_b_hdr).status_code == 200
        assert client.get("/api/dashboard/sla-risk", headers=rev_hdr).status_code == 200

    wf_app.dependency_overrides.clear()
    engine.dispose()
