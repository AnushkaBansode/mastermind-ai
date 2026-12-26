from contextlib import nullcontext
from datetime import datetime, timezone
import time
from typing import Any, Literal

from fastapi import HTTPException, status
from langchain_core.runnables import RunnableConfig
from pydantic import BaseModel, ConfigDict
from sqlalchemy.orm import Session

from app.agents.intake_state import (
    IntakeState,
    PolicyDecisionType,
    WorkflowStepTraceEntry,
    mask_pii_text,
)
from app.agents.language_agent import detect_protected_complaint_flags
from app.core.config import Settings, settings
from app.core.security import ActorContext, VALID_ROLES
from app.db.models import CategoryMaster, IntakeSession
from app.db.session import SessionLocal
from app.services.audit_service import write_audit_event
from app.services.grievance_service import update_grievance_status
from app.services.intake_session_service import (
    acquire_intake_session_process_lock,
    assert_intake_lease_owner,
)
from app.services.policy_service import evaluate_category_policy

WorkflowPolicyOutcome = Literal[
    "PROCEED",
    "REQUIRES_CLARIFICATION",
    "HUMAN_REVIEW",
    "BLOCKED",
]

ALLOWED_POLICY_VALIDATION_ROLES = {"AI_SYSTEM", "CITIZEN", "OFFICER", "HUMAN_REVIEWER", "SUPERVISOR"}

# Advisory mapping between Intake extraction hints and official CategoryMaster.category names
_HINT_TO_OFFICIAL_CATEGORIES: dict[str, set[str]] = {
    "water supply": {"Water Supply", "Agriculture"},
    "public works / roads": {"Roads and Infrastructure"},
    "electricity / street lighting": {"Street Lighting and Electricity"},
    "sanitation & solid waste": {"Sanitation and Waste", "Public Health Services"},
    "drainage & sewerage": {"Drainage and Flooding", "Disaster Management"},
}


class PolicyValidationResult(BaseModel):
    """Structured deterministic outcome of the Policy Validation and Human-Review Routing Agent."""

    model_config = ConfigDict(extra="forbid")

    workflow_outcome: WorkflowPolicyOutcome
    policy_decision: PolicyDecisionType
    policy_reason: str
    policy_reason_codes: list[str]
    human_review_required: bool
    human_review_reason: str | None
    ai_resolution_allowed: bool
    policy_validation_complete: bool
    sensitive: bool
    identity_hiding: bool
    auto_close_blocked: bool
    validated_category_id: str | None
    audit_event_id: str | None = None


def _default_system_actor() -> ActorContext:
    return ActorContext(actor_type="AI_SYSTEM", actor_id="langgraph_policy_agent")


def _validate_policy_actor(actor: ActorContext | None) -> ActorContext:
    resolved = actor or _default_system_actor()
    if resolved.actor_type not in VALID_ROLES or resolved.actor_type not in ALLOWED_POLICY_VALIDATION_ROLES:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Actor role is not authorized to invoke policy validation.",
        )
    return resolved


def _detect_conflicting_signals(
    db: Session,
    *,
    category_id: str | None,
    department_hint: str | None,
) -> bool:
    if not category_id or not department_hint:
        return False
    cat = db.get(CategoryMaster, category_id)
    if cat is None:
        return False
    expected_cats = _HINT_TO_OFFICIAL_CATEGORIES.get(department_hint.strip().lower())
    if not expected_cats:
        return False
    return cat.category not in expected_cats


def validate_intake_policy(
    db: Session,
    *,
    state: IntakeState,
    actor: ActorContext | None = None,
    app_settings: Settings = settings,
    commit_audit: bool = False,
    lease_token: str | None = None,
) -> tuple[PolicyValidationResult, dict[str, Any]]:
    """Deterministically evaluate policy, safety rules, human-review routing, and audit logging.

    Reuses evaluate_category_policy(db, category_id, confidence) and CategoryMaster directly
    without performing department assignment or calling external Gemini APIs.
    """
    verified_actor = _validate_policy_actor(actor)
    threshold = float(app_settings.confidence_threshold)

    raw_category_id = state.get("category_id")
    effective_confidence = float(
        state.get("classification_confidence")
        if state.get("classification_confidence") not in (None, 0.0)
        else state.get("confidence", 0.0) or 0.0
    )

    # Reuse authoritative Layer 2 deterministic CategoryMaster evaluation
    policy_eval = evaluate_category_policy(
        db,
        category_id=raw_category_id,
        confidence=effective_confidence,
    )

    invalid_category_supplied = bool(raw_category_id) and ("CATEGORY_UNRESOLVED" in policy_eval.reason_codes)
    validated_category_id: str | None = None if invalid_category_supplied else (
        raw_category_id if "CATEGORY_UNRESOLVED" not in policy_eval.reason_codes else None
    )

    combined_text = " ".join(
        part
        for part in (
            state.get("original_text", ""),
            state.get("normalised_text", ""),
            state.get("grievance_description") or "",
        )
        if part and part.strip()
    )
    screened_sensitive, screened_identity = detect_protected_complaint_flags(
        combined_text,
        existing_sensitive=bool(state.get("sensitive", False)),
        existing_identity_hiding=bool(state.get("identity_hiding", False)),
    )

    sensitive = bool(policy_eval.sensitive or screened_sensitive)
    identity_hiding = bool(policy_eval.identity_hiding or screened_identity)
    auto_close_blocked = bool(policy_eval.auto_close_blocked or sensitive or identity_hiding)

    reason_codes: list[str] = []
    prior_sticky_codes = [
        code
        for code in (state.get("policy_reason_codes") or [])
        if code == "MAX_CLARIFICATION_ROUNDS_REACHED"
    ]
    for code in [*prior_sticky_codes, *policy_eval.reason_codes]:
        if code and code not in reason_codes:
            reason_codes.append(code)

    if invalid_category_supplied and "INVALID_CATEGORY_ID" not in reason_codes:
        reason_codes.append("INVALID_CATEGORY_ID")
    if sensitive and "SENSITIVE_CASE" not in reason_codes:
        reason_codes.append("SENSITIVE_CASE")
    if identity_hiding and "IDENTITY_HIDING_ENABLED" not in reason_codes:
        reason_codes.append("IDENTITY_HIDING_ENABLED")
    if state.get("classification_uncertain") and "UNCERTAIN_CLASSIFICATION" not in reason_codes:
        reason_codes.append("UNCERTAIN_CLASSIFICATION")
    if effective_confidence < threshold and "LOW_CONFIDENCE" not in reason_codes:
        reason_codes.append("LOW_CONFIDENCE")

    lang_conf = float(state.get("language_confidence") or 0.0)
    if state.get("language_fallback_used") and 0.0 < lang_conf < threshold:
        if "LOW_LANGUAGE_CONFIDENCE" not in reason_codes:
            reason_codes.append("LOW_LANGUAGE_CONFIDENCE")

    if _detect_conflicting_signals(
        db,
        category_id=validated_category_id,
        department_hint=state.get("department_hint"),
    ):
        if "CONFLICTING_CLASSIFICATION_SIGNALS" not in reason_codes:
            reason_codes.append("CONFLICTING_CLASSIFICATION_SIGNALS")

    max_rounds_reached = (
        state.get("status") == "HUMAN_ASSISTANCE_REQUIRED"
        or "MAX_CLARIFICATION_ROUNDS_REACHED" in reason_codes
    )
    clarification_pending = bool(state.get("clarification_required", False)) and not bool(
        state.get("clarification_complete", False)
    )

    # Remove generic POLICY_CHECKS_PASSED if any escalation/blocking condition exists
    escalation_triggers = [
        c
        for c in reason_codes
        if c != "POLICY_CHECKS_PASSED"
    ]
    if escalation_triggers and "POLICY_CHECKS_PASSED" in reason_codes:
        reason_codes.remove("POLICY_CHECKS_PASSED")

    # Determine deterministic routing outcome
    must_human_review = bool(
        policy_eval.human_review_required
        or sensitive
        or identity_hiding
        or invalid_category_supplied
        or validated_category_id is None
        or state.get("classification_uncertain")
        or max_rounds_reached
        or escalation_triggers
    )

    if clarification_pending and not (sensitive or identity_hiding or max_rounds_reached or invalid_category_supplied):
        if "CLARIFICATION_REQUIRED" not in reason_codes:
            reason_codes.append("CLARIFICATION_REQUIRED")
        workflow_outcome: WorkflowPolicyOutcome = "REQUIRES_CLARIFICATION"
        policy_decision: PolicyDecisionType = "HUMAN_REVIEW"
        human_review_required = False
        human_review_reason: str | None = None
        ai_resolution_allowed = False
        policy_reason = (
            "Essential clarification remains pending before final classification or submission."
        )
        next_status = "CLARIFICATION_REQUIRED"
    elif must_human_review:
        workflow_outcome = "HUMAN_REVIEW"
        policy_decision = "HUMAN_REVIEW"
        human_review_required = True
        ai_resolution_allowed = False
        auto_close_blocked = True
        human_review_reason = (
            f"Mandatory human review triggered by policy rules ({', '.join(reason_codes)}). "
            f"{policy_eval.explanation}"
        )
        policy_reason = human_review_reason
        next_status = "HUMAN_REVIEW_REQUIRED"
    else:
        workflow_outcome = "PROCEED"
        policy_decision = "AUTO_ELIGIBLE"
        human_review_required = False
        human_review_reason = None
        ai_resolution_allowed = not auto_close_blocked
        policy_reason = policy_eval.explanation
        next_status = "POLICY_APPROVED"

    # Persist structured non-PII audit record using existing Layer 2 audit service
    entity_type = "grievance" if state.get("grievance_id") else "intake_session"
    entity_id = str(state.get("grievance_id") or state.get("request_id") or "intake-ephemeral")
    safe_summary = mask_pii_text(policy_reason, sensitive=False, identity_hiding=False)
    if sensitive or identity_hiding:
        safe_summary = (
            f"Protected complaint routed to mandatory human review ({', '.join(reason_codes)}); "
            f"AI autonomous resolution blocked."
        )

    audit_result = "PENDING_REVIEW" if human_review_required else "SUCCESS"
    audit_event = write_audit_event(
        db,
        actor_type=verified_actor.actor_type,
        actor_id=verified_actor.actor_id,
        agent_name="policy_validation_agent",
        model_version="deterministic-category-master-v1",
        action="POLICY_VALIDATE_INTAKE",
        entity_type=entity_type,
        entity_id=entity_id,
        confidence=effective_confidence,
        reasoning_summary=safe_summary,
        policy_rule=",".join(reason_codes),
        input_ref=validated_category_id or "UNRESOLVED",
        output_ref=next_status,
        result=audit_result,
    )

    # Sync non-PII privacy/review flags on IntakeSession when present without clobbering active leases
    req_id = state.get("request_id")
    lock_ctx = acquire_intake_session_process_lock(str(req_id)) if req_id else nullcontext()
    with lock_ctx:
        if req_id:
            if lease_token is not None:
                session_row = assert_intake_lease_owner(
                    db,
                    request_id=str(req_id),
                    lease_token=lease_token,
                    expected_statuses=("CLARIFYING", "CONFIRMING"),
                )
            else:
                session_row = db.get(IntakeSession, req_id)
            if session_row is not None:
                session_row.sensitive = sensitive
                session_row.identity_hiding = identity_hiding
                if sensitive or identity_hiding:
                    session_row.external_tracing_enabled = False
                if session_row.status not in {"CLARIFYING", "CONFIRMING", "SUBMITTED"}:
                    session_row.status = next_status
                session_row.updated_at = datetime.now(timezone.utc)

        if commit_audit:
            db.commit()

    result = PolicyValidationResult(
        workflow_outcome=workflow_outcome,
        policy_decision=policy_decision,
        policy_reason=policy_reason,
        policy_reason_codes=reason_codes,
        human_review_required=human_review_required,
        human_review_reason=human_review_reason,
        ai_resolution_allowed=ai_resolution_allowed,
        policy_validation_complete=True,
        sensitive=sensitive,
        identity_hiding=identity_hiding,
        auto_close_blocked=auto_close_blocked,
        validated_category_id=validated_category_id,
        audit_event_id=audit_event.event_id,
    )

    state_update: dict[str, Any] = {
        "policy_decision": result.policy_decision,
        "policy_reason": result.policy_reason,
        "policy_reason_codes": result.policy_reason_codes,
        "human_review_required": result.human_review_required,
        "human_review_reason": result.human_review_reason,
        "ai_resolution_allowed": result.ai_resolution_allowed,
        "policy_validation_complete": result.policy_validation_complete,
        "sensitive": result.sensitive,
        "identity_hiding": result.identity_hiding,
        "auto_close_blocked": result.auto_close_blocked,
        "status": next_status,
    }
    if validated_category_id is None:
        state_update["category_id"] = None
        state_update["category_name"] = None
        state_update["category_label"] = ""
        state_update["subcategory_label"] = ""
    if sensitive or identity_hiding:
        state_update["external_tracing_enabled"] = False
        state_update["redacted_preview"] = "[REDACTED_PROTECTED_CASE]"

    return result, state_update


def enforce_ai_resolution_guard(
    db: Session,
    *,
    state: IntakeState,
    actor: ActorContext,
    target_status: str = "RESOLVED",
) -> None:
    """Block AI_SYSTEM or unauthorized actors from resolving/closing sensitive or review-gated cases."""
    if actor.actor_type not in VALID_ROLES:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Invalid actor role.",
        )

    grievance_id = state.get("grievance_id")
    if grievance_id:
        # Delegate directly to Layer 2's authoritative state-transition and audit guard
        update_grievance_status(
            db,
            id_or_ref=str(grievance_id),
            new_status=target_status,
            reason="Attempted status transition via policy guard check.",
            actor=actor,
            agent_name="policy_validation_agent",
            model_version="deterministic-category-master-v1",
            confidence=float(state.get("classification_confidence") or 0.0),
        )
        return

    is_sensitive = bool(state.get("sensitive")) or bool(state.get("identity_hiding"))
    review_required = bool(state.get("human_review_required"))
    if actor.actor_type == "AI_SYSTEM" and (
        is_sensitive or review_required or not bool(state.get("ai_resolution_allowed", False))
    ):
        entity_id = str(state.get("request_id") or "intake-ephemeral")
        write_audit_event(
            db,
            actor_type=actor.actor_type,
            actor_id=actor.actor_id,
            agent_name="policy_validation_agent",
            model_version="deterministic-category-master-v1",
            action="AI_RESOLUTION_GUARD",
            entity_type="intake_session",
            entity_id=entity_id,
            confidence=float(state.get("classification_confidence") or 0.0),
            reasoning_summary="Blocked AI autonomous resolution/closure attempt on protected or human-review case.",
            policy_rule="AI_AUTO_CLOSE_PROHIBITED",
            input_ref=state.get("category_id") or "UNRESOLVED",
            output_ref=target_status,
            result="BLOCKED",
        )
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Policy blocks AI_SYSTEM from autonomously resolving or closing sensitive/review-gated complaints.",
        )


def policy_validation_node(
    state: IntakeState,
    config: RunnableConfig | None = None,
) -> dict[str, Any]:
    """LangGraph node for Policy Validation and Human-Review Routing.

    Preserves original_text and does not invoke external LLMs or assign departments.
    """
    started = time.perf_counter()
    configurable = (config or {}).get("configurable", {})
    app_settings = configurable.get("app_settings") or settings
    actor: ActorContext | None = configurable.get("actor")
    provided_db: Session | None = configurable.get("db")

    owned_db: Session | None = None
    db = provided_db
    if db is None:
        owned_db = SessionLocal()
        db = owned_db

    try:
        result, state_update = validate_intake_policy(
            db,
            state=state,
            actor=actor,
            app_settings=app_settings,
            commit_audit=bool(owned_db is not None or configurable.get("commit_audit", False)),
            lease_token=configurable.get("lease_token"),
        )
    finally:
        if owned_db is not None:
            owned_db.close()

    duration_ms = int((time.perf_counter() - started) * 1000)
    trace_entry = WorkflowStepTraceEntry(
        node_name="policy_sensitivity",
        status="human_gate" if result.human_review_required else "completed",
        summary=(
            f"Outcome={result.workflow_outcome}, decision={result.policy_decision}, "
            f"human_review={result.human_review_required}, ai_allowed={result.ai_resolution_allowed}."
        ),
        confidence=float(state.get("classification_confidence") or 0.0),
        duration_ms=duration_ms,
        timestamp=datetime.now(timezone.utc).isoformat(),
    ).model_dump()

    state_update["workflow_trace"] = [trace_entry]
    return state_update
