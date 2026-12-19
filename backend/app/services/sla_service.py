"""Scikit-learn SLA Breach Prediction and Proactive Escalation Service (Layer 4.4).

Trained strictly on pre-resolution features from historical grievances (preventing any target
leakage from resolution_date, resolution_text, status, citizen_feedback, or resolution_actor).

Notice: The 800-record dataset is synthetic (mock_grievance_history.csv); evaluation metrics reflect
performance on synthetic historical cases only and do not establish real-world accuracy.
"""

import asyncio
from dataclasses import dataclass
from datetime import datetime, timezone
import json
import logging
from pathlib import Path
import threading
import time
from typing import Any, Callable
from uuid import uuid4

import joblib
from langchain_core.runnables import RunnableConfig
from pydantic import BaseModel, ConfigDict, Field
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
)
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.agents.intake_state import IntakeState, WorkflowStepTraceEntry
from app.core.config import Settings, settings
from app.db.models import CategoryMaster, Escalation, Grievance, HistoricalGrievance, SlaPrediction
from app.services.audit_service import write_audit_event
from app.services.notification_service import has_recent_notification, send_mock_notification

logger = logging.getLogger(__name__)

SLA_FALLBACK_MODEL_VERSION = "deterministic-sla-fallback-v1"
SLA_ML_MODEL_VERSION = "sklearn-sla-predictor-v1"

PREDICTIVE_CATEGORICAL_COLS = [
    "category_id",
    "department_id",
    "priority",
    "broad_location_taluka",
]
PREDICTIVE_NUMERIC_COLS = [
    "sla_days",
    "sensitive",
    "identity_hiding",
    "complaint_length",
    "submission_month",
    "submission_dayofweek",
]
PREDICTIVE_FEATURE_COLUMNS = PREDICTIVE_CATEGORICAL_COLS + PREDICTIVE_NUMERIC_COLS

# Post-resolution fields strictly banned from predictive features to prevent target leakage
LEAKAGE_FORBIDDEN_COLUMNS = frozenset(
    {
        "resolution_date",
        "resolution_text",
        "status",
        "citizen_feedback",
        "resolution_actor",
        "ai_auto_closed",
        "resolved_at",
        "resolution_duration_days",
    }
)

_PRIORITY_TO_CANONICAL = {
    "low": "LOW",
    "medium": "MEDIUM",
    "high": "HIGH",
    "critical": "CRITICAL",
}


class SlaPredictionResult(BaseModel):
    """Structured explainable SLA prediction payload."""

    model_config = ConfigDict(extra="forbid")

    breach_probability: float = Field(ge=0.0, le=1.0)
    risk_level: str
    predicted_model: str
    model_source: str  # "trained_ml_model" | "deterministic_fallback"
    risk_factors: list[str]
    prediction_timestamp: str
    predicted_resolution_hours: float | None = None
    due_at: str | None = None
    remaining_hours: float | None = None
    escalation_triggered: bool = False
    recommended_action: str = ""
    synthetic_training_disclaimer: str = (
        "Trained on synthetic HackFusion dataset only; metrics do not establish real-world accuracy."
    )


@dataclass(frozen=True)
class ModelComparisonMetrics:
    model_name: str
    accuracy: float
    precision: float
    recall: float
    f1: float
    roc_auc: float
    confusion_matrix: list[list[int]]


def _build_feature_row(
    *,
    category_id: str | None,
    department_id: str | None,
    priority_or_urgency: str,
    taluka: str,
    sla_days: int,
    sensitive: bool,
    identity_hiding: bool,
    text_length: int,
    submitted_at: datetime,
) -> dict[str, Any]:
    norm_priority = _PRIORITY_TO_CANONICAL.get(priority_or_urgency.strip().lower(), priority_or_urgency.strip().upper())
    if norm_priority not in {"LOW", "MEDIUM", "HIGH", "CRITICAL"}:
        norm_priority = "MEDIUM"
    safe_taluka = "PROTECTED" if identity_hiding else (taluka.strip() or "Unspecified")
    return {
        "category_id": category_id or "UNRESOLVED",
        "department_id": department_id or "UNASSIGNED",
        "priority": norm_priority,
        "broad_location_taluka": safe_taluka,
        "sla_days": int(max(1, sla_days)),
        "sensitive": int(bool(sensitive)),
        "identity_hiding": int(bool(identity_hiding)),
        "complaint_length": int(max(0, text_length)),
        "submission_month": int(submitted_at.month),
        "submission_dayofweek": int(submitted_at.weekday()),
    }


def _to_columnar_matrix(feature_rows: list[dict[str, Any]]) -> list[list[Any]]:
    return [[row[col] for col in PREDICTIVE_FEATURE_COLUMNS] for row in feature_rows]


def prepare_historical_sla_dataset(
    rows: list[HistoricalGrievance],
) -> tuple[list[dict[str, Any]], list[int], dict[str, Any]]:
    """Build leakage-free supervised training dataset from completed HistoricalGrievance records."""
    completed = [r for r in rows if r.resolution_date is not None and r.submission_date is not None]
    feature_rows: list[dict[str, Any]] = []
    targets: list[int] = []

    for row in completed:
        duration_days = (row.resolution_date - row.submission_date).days  # type: ignore[operator]
        sla_breached = 1 if duration_days > int(row.sla_days) else 0
        sub_dt = datetime(row.submission_date.year, row.submission_date.month, row.submission_date.day, tzinfo=timezone.utc)
        feat = _build_feature_row(
            category_id=row.category_id,
            department_id=row.department_id,
            priority_or_urgency=row.priority,
            taluka=row.broad_location_taluka,
            sla_days=row.sla_days,
            sensitive=bool(row.sensitive),
            identity_hiding=bool(row.identity_hiding),
            text_length=len(row.complaint_text or ""),
            submitted_at=sub_dt,
        )
        assert not (set(feat.keys()) & LEAKAGE_FORBIDDEN_COLUMNS), "Leakage feature detected!"
        feature_rows.append(feat)
        targets.append(sla_breached)

    positives = sum(targets)
    negatives = len(targets) - positives
    summary = {
        "total_historical_records": len(rows),
        "completed_training_records": len(completed),
        "open_excluded_records": len(rows) - len(completed),
        "breached_count": positives,
        "within_sla_count": negatives,
        "breach_rate": round(positives / max(1, len(targets)), 4),
        "predictive_features": list(PREDICTIVE_FEATURE_COLUMNS),
        "leakage_excluded_columns": sorted(LEAKAGE_FORBIDDEN_COLUMNS),
        "is_synthetic_dataset": True,
    }
    return feature_rows, targets, summary


def _build_preprocessor() -> ColumnTransformer:
    cat_indices = list(range(len(PREDICTIVE_CATEGORICAL_COLS)))
    num_indices = list(
        range(
            len(PREDICTIVE_CATEGORICAL_COLS),
            len(PREDICTIVE_CATEGORICAL_COLS) + len(PREDICTIVE_NUMERIC_COLS),
        )
    )
    return ColumnTransformer(
        transformers=[
            ("cat", OneHotEncoder(handle_unknown="ignore"), cat_indices),
            ("num", StandardScaler(), num_indices),
        ]
    )


def _evaluate_binary_classifier(name: str, pipeline: Pipeline, X_test: list[list[Any]], y_test: list[int]) -> ModelComparisonMetrics:
    y_pred = pipeline.predict(X_test)
    y_prob = pipeline.predict_proba(X_test)[:, 1]
    cm = confusion_matrix(y_test, y_pred, labels=[0, 1])
    roc = float(roc_auc_score(y_test, y_prob)) if len(set(y_test)) > 1 else 0.5
    return ModelComparisonMetrics(
        model_name=name,
        accuracy=round(float(accuracy_score(y_test, y_pred)), 4),
        precision=round(float(precision_score(y_test, y_pred, zero_division=0)), 4),
        recall=round(float(recall_score(y_test, y_pred, zero_division=0)), 4),
        f1=round(float(f1_score(y_test, y_pred, zero_division=0)), 4),
        roc_auc=round(roc, 4),
        confusion_matrix=[[int(v) for v in row] for row in cm.tolist()],
    )


def train_and_evaluate_sla_models(
    rows: list[HistoricalGrievance],
    *,
    model_output_path: Path | str | None = None,
    random_state: int = 42,
    test_size: float = 0.25,
) -> dict[str, Any]:
    """Train Logistic Regression & Random Forest on completed synthetic history, evaluate, and save best."""
    feature_rows, targets, dataset_summary = prepare_historical_sla_dataset(rows)
    if len(feature_rows) < 20 or len(set(targets)) < 2:
        raise ValueError("Insufficient completed class-balanced historical data to train SLA predictor.")

    X_mat = _to_columnar_matrix(feature_rows)
    X_train, X_test, y_train, y_test = train_test_split(
        X_mat,
        targets,
        test_size=test_size,
        random_state=random_state,
        stratify=targets,
    )

    lr_pipeline = Pipeline(
        [
            ("prep", _build_preprocessor()),
            ("clf", LogisticRegression(max_iter=1000, class_weight="balanced", random_state=random_state)),
        ]
    )
    rf_pipeline = Pipeline(
        [
            ("prep", _build_preprocessor()),
            (
                "clf",
                RandomForestClassifier(
                    n_estimators=160,
                    max_depth=8,
                    min_samples_leaf=3,
                    class_weight="balanced_subsample",
                    random_state=random_state,
                ),
            ),
        ]
    )

    lr_pipeline.fit(X_train, y_train)
    rf_pipeline.fit(X_train, y_train)

    lr_metrics = _evaluate_binary_classifier("logistic_regression", lr_pipeline, X_test, y_test)
    rf_metrics = _evaluate_binary_classifier("random_forest", rf_pipeline, X_test, y_test)

    if rf_metrics.roc_auc > lr_metrics.roc_auc or (
        rf_metrics.roc_auc == lr_metrics.roc_auc and rf_metrics.f1 >= lr_metrics.f1
    ):
        selected_name = "random_forest"
        selected_pipeline = rf_pipeline
        selected_metrics = rf_metrics
    else:
        selected_name = "logistic_regression"
        selected_pipeline = lr_pipeline
        selected_metrics = lr_metrics

    model_version = f"{SLA_ML_MODEL_VERSION}-{selected_name}"
    trained_at = datetime.now(timezone.utc).isoformat()
    artifact = {
        "pipeline": selected_pipeline,
        "selected_model": selected_name,
        "model_version": model_version,
        "feature_columns": list(PREDICTIVE_FEATURE_COLUMNS),
        "dataset_summary": dataset_summary,
        "train_samples": len(X_train),
        "test_samples": len(X_test),
        "trained_at": trained_at,
        "is_synthetic_data": True,
        "evaluation": {
            "selected": selected_metrics.__dict__,
            "logistic_regression": lr_metrics.__dict__,
            "random_forest": rf_metrics.__dict__,
        },
        "disclaimer": (
            "Trained and evaluated on synthetic historical records (mock_grievance_history.csv). "
            "Metrics do not establish real-world operational accuracy."
        ),
    }

    target_path = Path(model_output_path) if model_output_path is not None else Path(settings.sla_model_path)
    target_path.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(artifact, target_path)

    return {
        "model_path": str(target_path),
        "model_version": model_version,
        "selected_model": selected_name,
        "dataset_summary": dataset_summary,
        "train_samples": len(X_train),
        "test_samples": len(X_test),
        "logistic_regression": lr_metrics.__dict__,
        "random_forest": rf_metrics.__dict__,
        "trained_at": trained_at,
    }


_SLA_ARTIFACT_LOCK = threading.Lock()
_SLA_ARTIFACT_CACHE: dict[str, tuple[int, dict[str, Any]]] = {}


def clear_sla_artifact_cache() -> None:
    """Clear in-memory cached Joblib SLA model artifacts."""
    with _SLA_ARTIFACT_LOCK:
        _SLA_ARTIFACT_CACHE.clear()


def _load_sla_artifact(model_path: Path | str | None = None) -> dict[str, Any] | None:
    path = Path(model_path) if model_path is not None else Path(settings.sla_model_path)
    if not path.exists():
        return None
    try:
        cache_key = str(path.resolve())
        mtime_ns = path.stat().st_mtime_ns
        with _SLA_ARTIFACT_LOCK:
            cached = _SLA_ARTIFACT_CACHE.get(cache_key)
            if cached is not None and cached[0] == mtime_ns:
                return cached[1]
        loaded = joblib.load(path)
        if isinstance(loaded, dict) and "pipeline" in loaded and "model_version" in loaded:
            with _SLA_ARTIFACT_LOCK:
                _SLA_ARTIFACT_CACHE[cache_key] = (mtime_ns, loaded)
            return loaded
    except Exception:
        return None
    return None


def check_sla_model_readiness(model_path: Path | str | None = None) -> dict[str, object]:
    """Return non-secret readiness status for the local Scikit-learn SLA prediction artifact."""
    artifact = _load_sla_artifact(model_path=model_path)
    if artifact is None:
        return {
            "status": "degraded",
            "model_loaded": False,
            "model_version": SLA_FALLBACK_MODEL_VERSION,
        }
    return {
        "status": "ready",
        "model_loaded": True,
        "model_version": str(artifact.get("model_version") or SLA_ML_MODEL_VERSION),
    }


def calculate_breach_probability(
    feature_row: dict[str, Any],
    *,
    remaining_hours: float | None = None,
    model_path: Path | str | None = None,
) -> tuple[float, str, str]:
    """Compute SLA breach probability via trained Scikit-learn model or deterministic fallback."""
    artifact = _load_sla_artifact(model_path=model_path)
    if artifact is not None:
        try:
            pipeline: Pipeline = artifact["pipeline"]
            X_input = _to_columnar_matrix([feature_row])
            prob = float(pipeline.predict_proba(X_input)[0][1])
            # Blend slight deterministic urgency near deadline (< 12h remaining) while preserving ML score
            if remaining_hours is not None and remaining_hours <= 6.0:
                prob = max(prob, 0.85)
            elif remaining_hours is not None and remaining_hours <= 18.0:
                prob = max(prob, 0.68)
            return round(max(0.0, min(1.0, prob)), 4), str(artifact["model_version"]), "trained_ml_model"
        except Exception:
            pass

    # Deterministic fallback when model artifact is unavailable or fails to load
    base = 0.28
    prio = str(feature_row.get("priority", "MEDIUM")).upper()
    if prio == "CRITICAL":
        base += 0.36
    elif prio == "HIGH":
        base += 0.24
    elif prio == "LOW":
        base -= 0.08
    if int(feature_row.get("sensitive", 0)) == 1:
        base += 0.14
    if int(feature_row.get("sla_days", 5)) <= 2:
        base += 0.12
    if remaining_hours is not None:
        if remaining_hours <= 6.0:
            base = max(base, 0.86)
        elif remaining_hours <= 24.0:
            base = max(base, 0.66)
    return round(max(0.05, min(0.98, base)), 4), SLA_FALLBACK_MODEL_VERSION, "deterministic_fallback"


def classify_sla_risk(
    breach_probability: float,
    *,
    remaining_hours: float | None = None,
) -> str:
    """Classify SLA breach risk into LOW, MEDIUM, HIGH, or CRITICAL."""
    if breach_probability >= 0.80 or (remaining_hours is not None and remaining_hours <= 6.0):
        return "CRITICAL"
    if breach_probability >= 0.60 or (remaining_hours is not None and remaining_hours <= 24.0):
        return "HIGH"
    if breach_probability >= 0.35:
        return "MEDIUM"
    return "LOW"


def explain_sla_risk(
    feature_row: dict[str, Any],
    *,
    breach_probability: float,
    risk_level: str,
    remaining_hours: float | None,
    model_source: str,
) -> list[str]:
    """Generate transparent, non-PII risk drivers for citizens, officers, and supervisors."""
    drivers: list[str] = [
        f"Source: {'Scikit-learn ML model (trained on synthetic history)' if model_source == 'trained_ml_model' else 'Deterministic SLA rule fallback'}",
        f"Predicted breach likelihood: {round(breach_probability * 100)}% ({risk_level})",
        f"Priority tier: {feature_row.get('priority', 'MEDIUM')} | Configured SLA window: {feature_row.get('sla_days', 5)} day(s)",
    ]
    if remaining_hours is not None:
        if remaining_hours < 0:
            drivers.append(f"Overdue past SLA deadline by {abs(remaining_hours):.1f} hrs")
        else:
            drivers.append(f"Remaining SLA window: {remaining_hours:.1f} hrs")
    if int(feature_row.get("sensitive", 0)) == 1:
        drivers.append("Protected human-review safeguard active (no autonomous closure)")
    return drivers


def _compute_remaining_hours(due_at: datetime | None) -> float | None:
    if due_at is None:
        return None
    due = due_at.replace(tzinfo=timezone.utc) if due_at.tzinfo is None else due_at.astimezone(timezone.utc)
    return round((due - datetime.now(timezone.utc)).total_seconds() / 3600.0, 1)


def predict_sla_breach(
    db: Session,
    *,
    grievance: Grievance,
    model_path: Path | str | None = None,
) -> SlaPredictionResult:
    """Predict SLA breach probability, risk band, and non-PII drivers for a Grievance."""
    cat = db.get(CategoryMaster, grievance.category_id) if grievance.category_id else None
    sla_days = int(cat.sla_days) if cat is not None else 5
    raw_created_at = grievance.created_at or datetime.now(timezone.utc)
    created_at = (
        raw_created_at.replace(tzinfo=timezone.utc)
        if raw_created_at.tzinfo is None
        else raw_created_at.astimezone(timezone.utc)
    )
    remaining_hours = _compute_remaining_hours(grievance.due_at)
    raw_urgency = (grievance.urgency or "medium").strip().lower() or "medium"
    effective_priority = cat.default_priority if cat is not None and raw_urgency == "medium" else raw_urgency

    feature_row = _build_feature_row(
        category_id=grievance.category_id,
        department_id=grievance.department_id,
        priority_or_urgency=effective_priority,
        taluka=grievance.broad_location_taluka or "Unspecified",
        sla_days=sla_days,
        sensitive=bool(grievance.sensitive),
        identity_hiding=bool(grievance.identity_hiding),
        text_length=len(grievance.normalised_text or grievance.original_text or ""),
        submitted_at=created_at,
    )
    prob, predicted_model, model_source = calculate_breach_probability(
        feature_row,
        remaining_hours=remaining_hours,
        model_path=model_path,
    )
    risk_level = classify_sla_risk(prob, remaining_hours=remaining_hours)
    risk_factors = explain_sla_risk(
        feature_row,
        breach_probability=prob,
        risk_level=risk_level,
        remaining_hours=remaining_hours,
        model_source=model_source,
    )
    escalation_triggered = (
        risk_level in {"HIGH", "CRITICAL"}
        and grievance.status not in {"RESOLVED", "CLOSED"}
    )
    if grievance.status == "HUMAN_REVIEW":
        recommended_action = "Authorized human reviewer & supervisor review prior to SLA deadline."
    elif escalation_triggered:
        recommended_action = "Proactive supervisor escalation: prioritize department action before SLA breach."
    else:
        recommended_action = "Track within standard department SLA queue."

    due_iso = grievance.due_at.isoformat() if grievance.due_at else None
    return SlaPredictionResult(
        breach_probability=prob,
        risk_level=risk_level,
        predicted_model=predicted_model,
        model_source=model_source,
        risk_factors=risk_factors,
        prediction_timestamp=datetime.now(timezone.utc).isoformat(),
        predicted_resolution_hours=round(float(sla_days * 24) * (0.65 + 0.5 * prob), 1),
        due_at=due_iso,
        remaining_hours=remaining_hours,
        escalation_triggered=escalation_triggered,
        recommended_action=recommended_action,
    )


def persist_sla_prediction_and_escalation(
    db: Session,
    *,
    grievance: Grievance,
    prediction: SlaPredictionResult,
    commit_audit: bool = False,
) -> tuple[SlaPrediction, Escalation | None]:
    """Idempotently persist SlaPrediction and trigger proactive Escalation without duplicates."""
    now = datetime.now(timezone.utc)
    existing_pred = db.scalar(
        select(SlaPrediction)
        .where(SlaPrediction.grievance_id == grievance.grievance_id)
        .order_by(SlaPrediction.created_at.desc())
    )
    if existing_pred is None:
        pred_row = SlaPrediction(
            id=str(uuid4()),
            grievance_id=grievance.grievance_id,
            predicted_risk=prediction.breach_probability,
            risk_band=prediction.risk_level,
            predicted_resolution_hours=prediction.predicted_resolution_hours,
            model_version=prediction.predicted_model,
            drivers_json=json.dumps(prediction.risk_factors),
            created_at=now,
        )
        db.add(pred_row)
    else:
        existing_pred.predicted_risk = prediction.breach_probability
        existing_pred.risk_band = prediction.risk_level
        existing_pred.predicted_resolution_hours = prediction.predicted_resolution_hours
        existing_pred.model_version = prediction.predicted_model
        existing_pred.drivers_json = json.dumps(prediction.risk_factors)
        pred_row = existing_pred

    escalation_row: Escalation | None = db.scalar(
        select(Escalation)
        .where(Escalation.grievance_id == grievance.grievance_id)
        .order_by(Escalation.created_at.desc())
    )

    created_new_escalation = False
    if prediction.escalation_triggered:
        reason_summary = (
            f"Deadline: {prediction.due_at or 'Pending category SLA'} | "
            + "; ".join(prediction.risk_factors)
        )
        if escalation_row is None:
            created_new_escalation = True
            escalation_row = Escalation(
                escalation_id=f"ESC-{grievance.public_reference}",
                grievance_id=grievance.grievance_id,
                risk_band=prediction.risk_level,
                reason_summary=reason_summary,
                acknowledged=False,
                created_at=now,
            )
            db.add(escalation_row)
            write_audit_event(
                db,
                actor_type="AI_SYSTEM",
                actor_id="sla_prediction_agent",
                agent_name="sla_prediction_agent",
                model_version=prediction.predicted_model,
                action="PROACTIVE_SLA_ESCALATION",
                entity_type="escalation",
                entity_id=escalation_row.escalation_id,
                confidence=prediction.breach_probability,
                reasoning_summary=(
                    f"Proactive SLA alert created for {grievance.public_reference} "
                    f"(risk_band={prediction.risk_level}, p={prediction.breach_probability})."
                ),
                policy_rule="PROACTIVE_SLA_PRE_DEADLINE_ALERT",
                input_ref=grievance.public_reference,
                output_ref=prediction.risk_level,
                result="SUCCESS",
            )
        else:
            previous_band = escalation_row.risk_band
            if previous_band != prediction.risk_level:
                write_audit_event(
                    db,
                    actor_type="AI_SYSTEM",
                    actor_id="sla_prediction_agent",
                    agent_name="sla_prediction_agent",
                    model_version=prediction.predicted_model,
                    action="ESCALATION_STAGE_UPDATED",
                    entity_type="escalation",
                    entity_id=escalation_row.escalation_id,
                    confidence=prediction.breach_probability,
                    reasoning_summary=(
                        f"Escalation stage transitioned from {previous_band} to {prediction.risk_level} "
                        f"for {grievance.public_reference}."
                    ),
                    policy_rule="PROACTIVE_SLA_PRE_DEADLINE_ALERT",
                    input_ref=previous_band,
                    output_ref=prediction.risk_level,
                    result="SUCCESS",
                )
            escalation_row.risk_band = prediction.risk_level
            escalation_row.reason_summary = reason_summary

        # Idempotent simulated SLA escalation notifications for Supervisor & Officer
        if not has_recent_notification(
            db,
            grievance_id=grievance.grievance_id,
            event_type="SLA_ESCALATED",
            recipient_role="SUPERVISOR",
        ):
            send_mock_notification(
                db,
                grievance=grievance,
                event_type="SLA_ESCALATED",
                recipient_role="SUPERVISOR",
                channel="SIMULATED_SUPERVISOR_ALERT",
                message=(
                    f"Proactive {prediction.risk_level} SLA escalation for {grievance.public_reference} "
                    f"(remaining_hours={prediction.remaining_hours})."
                ),
                record_audit=True,
            )
        if not has_recent_notification(
            db,
            grievance_id=grievance.grievance_id,
            event_type="SLA_ESCALATED",
            recipient_role="OFFICER",
        ):
            send_mock_notification(
                db,
                grievance=grievance,
                event_type="SLA_ESCALATED",
                recipient_role="OFFICER",
                channel="SIMULATED_PORTAL_SINK",
                message=(
                    f"Prioritize {grievance.public_reference}: {prediction.risk_level} SLA escalation active."
                ),
            )
    elif prediction.remaining_hours is not None and prediction.remaining_hours <= settings.sla_warning_hours:
        if not has_recent_notification(
            db,
            grievance_id=grievance.grievance_id,
            event_type="SLA_WARNING",
            recipient_role="SUPERVISOR",
        ):
            send_mock_notification(
                db,
                grievance=grievance,
                event_type="SLA_WARNING",
                recipient_role="SUPERVISOR",
                channel="SIMULATED_SUPERVISOR_ALERT",
                message=(
                    f"Approaching SLA deadline warning for {grievance.public_reference} "
                    f"({prediction.remaining_hours:.1f}h remaining)."
                ),
                record_audit=True,
            )

    if existing_pred is None or created_new_escalation:
        write_audit_event(
            db,
            actor_type="AI_SYSTEM",
            actor_id="sla_prediction_agent",
            agent_name="sla_prediction_agent",
            model_version=prediction.predicted_model,
            action="PREDICT_SLA_RISK",
            entity_type="grievance",
            entity_id=grievance.grievance_id,
            confidence=prediction.breach_probability,
            reasoning_summary=(
                f"SLA breach risk evaluated as {prediction.risk_level} ({prediction.breach_probability:.2f}) "
                f"via {prediction.model_source}."
            ),
            policy_rule="ADVISORY_SLA_NO_AUTO_CLOSURE",
            input_ref=grievance.public_reference,
            output_ref=prediction.risk_level,
            result="SUCCESS",
        )
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        existing_esc = db.scalar(
            select(Escalation)
            .where(Escalation.grievance_id == grievance.grievance_id)
            .order_by(Escalation.created_at.desc())
        )
        existing_p = db.scalar(
            select(SlaPrediction)
            .where(SlaPrediction.grievance_id == grievance.grievance_id)
            .order_by(SlaPrediction.created_at.desc())
        )
        return existing_p or pred_row, existing_esc
    if commit_audit:
        db.commit()
    return pred_row, escalation_row


def _serialize_sla_payload_from_rows(
    db: Session,
    *,
    grievance: Grievance,
    pred_row: SlaPrediction | None,
    esc_row: Escalation | None,
    model_path: Path | str | None = None,
) -> dict[str, Any]:
    if pred_row is None:
        computed = predict_sla_breach(db, grievance=grievance, model_path=model_path)
        return {
            "predicted_risk": computed.breach_probability,
            "risk_band": computed.risk_level,
            "predicted_resolution_hours": computed.predicted_resolution_hours,
            "due_at": computed.due_at,
            "remaining_hours": computed.remaining_hours,
            "model_version": computed.predicted_model,
            "model_source": computed.model_source,
            "drivers": computed.risk_factors,
            "escalation_triggered": computed.escalation_triggered,
            "recommended_action": computed.recommended_action,
            "prediction_timestamp": computed.prediction_timestamp,
        }

    try:
        drivers = json.loads(pred_row.drivers_json)
        if not isinstance(drivers, list):
            drivers = []
    except json.JSONDecodeError:
        drivers = []

    remaining_hours = _compute_remaining_hours(grievance.due_at)
    escalation_triggered = (
        esc_row is not None
        or (pred_row.risk_band in {"HIGH", "CRITICAL"} and grievance.status not in {"RESOLVED", "CLOSED"})
    )
    model_source = (
        "deterministic_fallback"
        if pred_row.model_version == SLA_FALLBACK_MODEL_VERSION
        else "trained_ml_model"
    )
    return {
        "predicted_risk": round(float(pred_row.predicted_risk), 4),
        "risk_band": pred_row.risk_band,
        "predicted_resolution_hours": pred_row.predicted_resolution_hours,
        "due_at": grievance.due_at.isoformat() if grievance.due_at else None,
        "remaining_hours": remaining_hours,
        "model_version": pred_row.model_version,
        "model_source": model_source,
        "drivers": drivers,
        "escalation_triggered": escalation_triggered,
        "recommended_action": (
            "Authorized human reviewer & supervisor review prior to SLA deadline."
            if grievance.status == "HUMAN_REVIEW"
            else (
                "Proactive supervisor escalation: prioritize department action before SLA breach."
                if escalation_triggered
                else "Track within standard department SLA queue."
            )
        ),
        "prediction_timestamp": pred_row.created_at.isoformat(),
    }


def build_sla_prediction_payload_batch(
    db: Session,
    *,
    grievances: list[Grievance],
    model_path: Path | str | None = None,
) -> dict[str, dict[str, Any]]:
    """Batch-load SlaPrediction + Escalation rows for multiple grievances in 2 queries."""
    if not grievances:
        return {}
    gids = [g.grievance_id for g in grievances]
    pred_map: dict[str, SlaPrediction] = {}
    for pred in db.scalars(
        select(SlaPrediction)
        .where(SlaPrediction.grievance_id.in_(gids))
        .order_by(SlaPrediction.created_at.asc())
    ).all():
        pred_map[pred.grievance_id] = pred

    esc_map: dict[str, Escalation] = {}
    for esc in db.scalars(
        select(Escalation)
        .where(Escalation.grievance_id.in_(gids))
        .order_by(Escalation.created_at.asc())
    ).all():
        esc_map[esc.grievance_id] = esc

    return {
        g.grievance_id: _serialize_sla_payload_from_rows(
            db,
            grievance=g,
            pred_row=pred_map.get(g.grievance_id),
            esc_row=esc_map.get(g.grievance_id),
            model_path=model_path,
        )
        for g in grievances
    }


def build_sla_prediction_payload_for_grievance(
    db: Session,
    *,
    grievance: Grievance,
    model_path: Path | str | None = None,
) -> dict[str, Any]:
    """Serialize persisted SlaPrediction + Escalation into frontend SlaPrediction contract."""
    return build_sla_prediction_payload_batch(
        db,
        grievances=[grievance],
        model_path=model_path,
    )[grievance.grievance_id]


def sla_prediction_node(
    state: IntakeState,
    config: RunnableConfig | None = None,
) -> dict[str, Any]:
    """LangGraph post-confirmation node running SLA risk prediction and proactive escalation."""
    started = time.perf_counter()
    configurable = (config or {}).get("configurable", {})
    db: Session | None = configurable.get("db")
    model_path = configurable.get("sla_model_path") or settings.sla_model_path
    grievance_id = state.get("grievance_id")

    sla_payload: dict[str, Any] = {}
    sla_ok = True
    summary_text = ""
    if db is not None and grievance_id:
        try:
            grievance = db.get(Grievance, str(grievance_id))
            if grievance is not None:
                result = predict_sla_breach(db, grievance=grievance, model_path=model_path)
                persist_sla_prediction_and_escalation(
                    db,
                    grievance=grievance,
                    prediction=result,
                    commit_audit=False,
                )
                db.commit()
                sla_payload = build_sla_prediction_payload_for_grievance(
                    db,
                    grievance=grievance,
                    model_path=model_path,
                )
        except Exception as exc:
            sla_ok = False
            db.rollback()
            summary_text = f"SLA prediction fallback active ({type(exc).__name__}); grievance preserved."

    if not summary_text:
        summary_text = (
            f"SLA risk predicted as {sla_payload.get('risk_band', 'UNKNOWN')} "
            f"({round(float(sla_payload.get('predicted_risk', 0.0)) * 100)}%, "
            f"model={sla_payload.get('model_version', SLA_FALLBACK_MODEL_VERSION)})."
        )

    duration_ms = int((time.perf_counter() - started) * 1000)
    return {
        "sla_prediction": sla_payload,
        "sla_prediction_complete": sla_ok,
        "workflow_trace": [
            WorkflowStepTraceEntry(
                node_name="sla_prediction",
                status="completed",
                summary=summary_text,
                confidence=float(sla_payload.get("predicted_risk")) if sla_payload else None,
                duration_ms=duration_ms,
                timestamp=datetime.now(timezone.utc).isoformat(),
            ).model_dump()
        ],
    }


def run_periodic_sla_sweep(
    db: Session,
    *,
    model_path: Path | str | None = None,
    warning_hours: float | None = None,
    escalation_hours: float | None = None,
    now: datetime | None = None,
) -> dict[str, Any]:
    """Scan open grievances for approaching/overdue SLA deadlines and generate idempotent escalations.

    Strict invariants:
    - Never modifies sensitive or human-review protections.
    - Never auto-resolves or auto-closes any grievance.
    - Safe against repeated executions: updates existing records without duplicate alerts.
    """
    current_time = now or datetime.now(timezone.utc)
    warn_window = float(warning_hours if warning_hours is not None else settings.sla_warning_hours)
    esc_window = float(escalation_hours if escalation_hours is not None else settings.sla_escalation_hours)
    active_model_path = model_path or settings.sla_model_path

    open_grievances = list(
        db.scalars(
            select(Grievance)
            .where(Grievance.status.notin_(["RESOLVED", "CLOSED"]))
            .order_by(Grievance.due_at.asc(), Grievance.created_at.asc())
        ).all()
    )

    open_gids = [g.grievance_id for g in open_grievances]
    existing_esc_gids: set[str] = (
        set(
            db.scalars(
                select(Escalation.grievance_id).where(Escalation.grievance_id.in_(open_gids))
            ).all()
        )
        if open_gids
        else set()
    )

    scanned_count = 0
    warning_count = 0
    escalated_count = 0
    new_escalations_created = 0
    overdue_count = 0
    errors_count = 0

    for grievance in open_grievances:
        scanned_count += 1
        try:
            remaining: float | None = None
            if grievance.due_at is not None:
                due_utc = (
                    grievance.due_at.replace(tzinfo=timezone.utc)
                    if grievance.due_at.tzinfo is None
                    else grievance.due_at.astimezone(timezone.utc)
                )
                remaining = round((due_utc - current_time).total_seconds() / 3600.0, 2)
                if remaining < 0:
                    overdue_count += 1

            has_existing_esc = grievance.grievance_id in existing_esc_gids

            should_evaluate = (
                (remaining is not None and remaining <= warn_window)
                or grievance.urgency == "high"
                or has_existing_esc
            )
            if not should_evaluate:
                continue

            result = predict_sla_breach(db, grievance=grievance, model_path=active_model_path)
            if remaining is not None:
                result.remaining_hours = remaining
                if remaining <= esc_window and result.risk_level in {"LOW", "MEDIUM"}:
                    result.risk_level = "CRITICAL" if remaining <= 6.0 else "HIGH"
                    result.escalation_triggered = True
                    result.risk_factors = list(result.risk_factors) + [
                        f"Approaching SLA deadline window ({remaining:.1f}h remaining <= {esc_window:.1f}h)"
                    ]

            _pred_row, esc_row = persist_sla_prediction_and_escalation(
                db,
                grievance=grievance,
                prediction=result,
                commit_audit=False,
            )
            if esc_row is not None and result.escalation_triggered:
                escalated_count += 1
                if not has_existing_esc:
                    new_escalations_created += 1
                    existing_esc_gids.add(grievance.grievance_id)
            elif remaining is not None and remaining <= warn_window:
                warning_count += 1

            db.commit()
        except Exception as exc:
            errors_count += 1
            db.rollback()
            logger.warning(
                "SLA sweep skipped grievance safely (%s); scheduler continues.",
                type(exc).__name__,
            )

    if new_escalations_created > 0:
        try:
            write_audit_event(
                db,
                actor_type="AI_SYSTEM",
                actor_id="sla_sweep_scheduler",
                agent_name="sla_sweep_scheduler",
                model_version="periodic-sla-sweep-v1",
                action="SLA_PERIODIC_SWEEP",
                entity_type="sla_sweep",
                entity_id=current_time.strftime("%Y%m%dT%H%M%SZ"),
                reasoning_summary=(
                    f"Scanned {scanned_count} open grievance(s); created {new_escalations_created} new escalation(s), "
                    f"{overdue_count} overdue."
                ),
                policy_rule="PROACTIVE_SLA_SWEEP_NO_AUTO_CLOSURE",
                result="SUCCESS",
            )
            db.commit()
        except Exception:
            db.rollback()

    return {
        "scanned_count": scanned_count,
        "warning_count": warning_count,
        "escalated_count": escalated_count,
        "new_escalations_created": new_escalations_created,
        "overdue_count": overdue_count,
        "errors_count": errors_count,
        "completed_at": datetime.now(timezone.utc),
    }


class SlaSweepScheduler:
    """Lifecycle-managed asyncio scheduler running periodic SLA sweeps cleanly."""

    def __init__(
        self,
        *,
        session_factory: Callable[[], Session],
        app_settings: Settings = settings,
        initial_delay_seconds: float | None = None,
    ) -> None:
        self._session_factory = session_factory
        self._settings = app_settings
        self._interval = max(0.05, float(app_settings.sla_sweep_interval_seconds))
        self._initial_delay = (
            self._interval if initial_delay_seconds is None else max(0.0, float(initial_delay_seconds))
        )
        self._stop_event: asyncio.Event | None = None
        self._task: asyncio.Task[None] | None = None
        self.run_count: int = 0
        self.error_count: int = 0
        self.last_summary: dict[str, Any] | None = None

    def run_once_sync(self) -> dict[str, Any]:
        """Execute a single isolated DB sweep safely, counting transient errors without raising."""
        db: Session | None = None
        try:
            db = self._session_factory()
            summary = run_periodic_sla_sweep(
                db,
                model_path=self._settings.sla_model_path,
                warning_hours=self._settings.sla_warning_hours,
                escalation_hours=self._settings.sla_escalation_hours,
            )
            self.run_count += 1
            self.last_summary = summary
            return summary
        except Exception as exc:
            self.error_count += 1
            if db is not None:
                try:
                    db.rollback()
                except Exception:
                    pass
            logger.warning("Periodic SLA sweep execution failed (%s); will retry next interval.", type(exc).__name__)
            return {
                "scanned_count": 0,
                "warning_count": 0,
                "escalated_count": 0,
                "new_escalations_created": 0,
                "overdue_count": 0,
                "errors_count": 1,
                "completed_at": datetime.now(timezone.utc),
            }
        finally:
            if db is not None:
                try:
                    db.close()
                except Exception:
                    pass

    async def _loop(self) -> None:
        assert self._stop_event is not None
        delay = self._initial_delay
        while not self._stop_event.is_set():
            try:
                await asyncio.wait_for(self._stop_event.wait(), timeout=delay)
                break
            except asyncio.TimeoutError:
                pass
            if self._stop_event.is_set():
                break
            await asyncio.to_thread(self.run_once_sync)
            delay = self._interval

    async def start(self) -> None:
        if not self._settings.sla_sweep_enabled or self._task is not None:
            return
        self._stop_event = asyncio.Event()
        self._task = asyncio.create_task(self._loop(), name="mastermind-sla-sweep")

    async def stop(self) -> None:
        if self._stop_event is not None:
            self._stop_event.set()
        if self._task is not None:
            try:
                await asyncio.wait_for(self._task, timeout=2.0)
            except (asyncio.TimeoutError, asyncio.CancelledError):
                self._task.cancel()
                try:
                    await self._task
                except asyncio.CancelledError:
                    pass
            finally:
                self._task = None
                self._stop_event = None
