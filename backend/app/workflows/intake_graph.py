from contextlib import nullcontext
from datetime import datetime, timezone
import json
import time
from typing import Any
from uuid import uuid4

from fastapi import HTTPException, status
from langchain_core.runnables import RunnableConfig
from langgraph.checkpoint.base import BaseCheckpointSaver
from langgraph.graph import END, START, StateGraph
from langgraph.types import interrupt
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.agents.clarification_agent import (
    clarification_node,
    process_clarification_response,
)
from app.agents.classification_agent import category_classification_node
from app.agents.extraction_agent import (
    _clean_optional_text,
    information_extraction_node,
)
from app.agents.intake_state import (
    IntakeState,
    SupportedLanguage,
    UrgencyLevel,
    WorkflowStepTraceEntry,
    mask_pii_text,
)
from app.agents.language_agent import (
    detect_protected_complaint_flags,
    language_understanding_node,
)
from app.agents.policy_agent import policy_validation_node, validate_intake_policy
from app.core.config import Settings, settings
from app.core.security import ActorContext
from app.db.models import CategoryMaster, Grievance, HumanReview, IntakeSession
from app.db.session import SessionLocal
from app.services.audit_service import write_audit_event
from app.services.duplicate_service import duplicate_detection_node
from app.services.grievance_service import create_confirmed_grievance
from app.services.intake_session_service import (
    acquire_intake_session_process_lock,
    assert_intake_lease_owner,
    lock_intake_session_for_update,
)
from app.services.rag_service import rag_precedent_node
from app.services.sla_service import sla_prediction_node
from app.workflows.fenced_checkpointer import ensure_fenced_checkpointer


def _confirmation_gate_node(
    state: IntakeState,
    config: RunnableConfig | None = None,
) -> dict[str, Any]:
    """Pause intake workflow via LangGraph interrupt() until explicit citizen action arrives.

    Supports either:
    - {"action": "clarify", "citizen_response": "..."} -> processes clarification & routes to reclassify
    - {"action": "confirm", "confirmed": True, "draft": {...}, "language": "..."} -> persists Grievance
    """
    started = time.perf_counter()
    configurable = (config or {}).get("configurable", {})
    app_settings: Settings = configurable.get("app_settings") or settings
    llm_client = configurable.get("llm_client")
    citizen_actor: ActorContext | None = configurable.get("actor")
    provided_db: Session | None = configurable.get("db")

    resume_payload = interrupt(
        {
            "request_id": state.get("request_id"),
            "status": state.get("status"),
            "awaiting": "citizen_confirmation_or_clarification",
        }
    )

    if not isinstance(resume_payload, dict):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid workflow resume payload.",
        )

    action = str(resume_payload.get("action") or "").strip().lower()

    if action == "clarify":
        citizen_response = str(resume_payload.get("citizen_response") or "")
        _res, clarify_update = process_clarification_response(
            state,
            citizen_response,
            app_settings=app_settings,
            llm_client=llm_client,
        )
        duration_ms = int((time.perf_counter() - started) * 1000)
        clarify_update["confirmed_draft_overrides"] = {"_next_route": "reclassify"}
        clarify_update["workflow_trace"] = [
            WorkflowStepTraceEntry(
                node_name="intake",
                status="completed",
                summary=f"Applied citizen clarification response (turn={clarify_update.get('clarification_turn_count')}).",
                confidence=None,
                duration_ms=duration_ms,
                timestamp=datetime.now(timezone.utc).isoformat(),
            ).model_dump()
        ]
        return clarify_update

    if action != "confirm" or resume_payload.get("confirmed") is not True:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Explicit citizen confirmation (confirmed=true) is required before grievance submission.",
        )

    owned_db: Session | None = None
    db = provided_db
    if db is None:
        owned_db = SessionLocal()
        db = owned_db

    request_id = str(state.get("request_id") or "")
    lease_token = configurable.get("lease_token")
    lease_now_provider = configurable.get("lease_now_provider")
    current_now = lease_now_provider() if callable(lease_now_provider) else None
    lock_ctx = acquire_intake_session_process_lock(request_id) if request_id else nullcontext()

    lock_acquired = bool(request_id)
    if lock_acquired:
        lock_ctx.__enter__()
    try:
        session_row = (
            lock_intake_session_for_update(
                db,
                request_id=request_id,
                actor=citizen_actor or ActorContext(actor_type="AI_SYSTEM", actor_id="langgraph_intake_coordinator"),
                allow_system=True,
            )
            if request_id and db.get(IntakeSession, request_id) is not None
            else None
        )

        if session_row is not None and session_row.grievance_id:
            existing_grievance = db.get(Grievance, session_row.grievance_id)
            if existing_grievance is not None:
                return {
                    "grievance_id": existing_grievance.grievance_id,
                    "public_reference": existing_grievance.public_reference,
                    "status": existing_grievance.status,
                    "citizen_confirmed": True,
                    "confirmed_draft_overrides": {"_next_route": "done"},
                }

        if session_row is not None and request_id:
            idem_existing = db.scalar(
                select(Grievance).where(
                    Grievance.idempotency_key == request_id,
                    Grievance.citizen_session_id == session_row.citizen_session_id,
                )
            )
            if idem_existing is not None:
                session_row.grievance_id = idem_existing.grievance_id
                session_row.status = "SUBMITTED"
                session_row.prior_status = None
                session_row.updated_at = datetime.now(timezone.utc)
                db.commit()
                return {
                    "grievance_id": idem_existing.grievance_id,
                    "public_reference": idem_existing.public_reference,
                    "status": idem_existing.status,
                    "citizen_confirmed": True,
                    "confirmed_draft_overrides": {"_next_route": "done"},
                }

        if session_row is not None and lease_token:
            assert_intake_lease_owner(
                db,
                request_id=request_id,
                lease_token=str(lease_token),
                expected_statuses=("CONFIRMING",),
                now=current_now,
            )

        draft = resume_payload.get("draft") if isinstance(resume_payload.get("draft"), dict) else {}
        requested_lang = resume_payload.get("language") or state.get("detected_language") or state.get("language_hint") or "en"
        final_lang: SupportedLanguage = requested_lang if requested_lang in ("en", "mr", "hi") else "en"

        # Original complaint text is preserved verbatim and never replaced by draft edits
        original_text = (state.get("original_text") or "").strip()
        edited_description = _clean_optional_text(draft.get("description")) or _clean_optional_text(
            state.get("grievance_description") or state.get("description")
        )
        normalised_text = (state.get("normalised_text") or "").strip() or edited_description or original_text

        edited_cat_id = _clean_optional_text(draft.get("category_id")) if "category_id" in draft else state.get("category_id")
        if edited_cat_id is not None:
            edited_cat_id = edited_cat_id.upper()

        edited_taluka = _clean_optional_text(draft.get("broad_location_taluka")) or (
            state.get("broad_location_taluka") or ""
        )
        edited_locality = _clean_optional_text(draft.get("broad_location_locality")) or (
            state.get("broad_location_locality") or state.get("location") or state.get("affected_area") or ""
        )
        raw_urgency = draft.get("urgency") or state.get("urgency") or "medium"
        final_urgency: UrgencyLevel = raw_urgency if raw_urgency in ("low", "medium", "high") else "medium"

        # Re-run deterministic policy validation server-side on the confirmed draft
        projected_state: IntakeState = dict(state)  # type: ignore[assignment]
        projected_state["category_id"] = edited_cat_id
        projected_state["grievance_description"] = edited_description or normalised_text
        projected_state["description"] = edited_description or normalised_text
        # If the citizen explicitly supplied an edited category, clear uncertainty flag so policy re-evaluates it
        if "category_id" in draft and draft.get("category_id") != state.get("category_id"):
            projected_state["classification_uncertain"] = False
            if not projected_state.get("classification_confidence"):
                projected_state["classification_confidence"] = float(app_settings.confidence_threshold)

        screened_sensitive, screened_identity = detect_protected_complaint_flags(
            f"{original_text} {normalised_text} {edited_description or ''}",
            existing_sensitive=bool(state.get("sensitive", False)),
            existing_identity_hiding=bool(state.get("identity_hiding", False)),
        )
        projected_state["sensitive"] = screened_sensitive
        projected_state["identity_hiding"] = screened_identity

        policy_res, policy_update = validate_intake_policy(
            db,
            state=projected_state,
            actor=ActorContext(actor_type="AI_SYSTEM", actor_id="langgraph_intake_coordinator"),
            app_settings=app_settings,
            commit_audit=False,
            lease_token=str(lease_token) if lease_token else None,
        )

        # Preserve identity protection in location display
        if policy_res.identity_hiding:
            safe_taluka = "Protected (Identity Masked)"
            safe_locality = "Protected (Identity Masked)"
        else:
            safe_taluka = (edited_taluka or "Unspecified")[:80]
            safe_locality = (edited_locality or "Unspecified")[:120]

        ai_summary = mask_pii_text(
            edited_description or normalised_text,
            sensitive=policy_res.sensitive,
            identity_hiding=policy_res.identity_hiding,
        )[:240]

        effective_conf = float(
            projected_state.get("classification_confidence")
            or projected_state.get("confidence")
            or 0.0
        )

        # Ensure sensitive/identity-hiding cases routed through Layer 2 always enforce HUMAN_REVIEW
        # even if a citizen submitted a non-sensitive CategoryMaster ID in the draft.
        cat_row = db.get(CategoryMaster, policy_res.validated_category_id) if policy_res.validated_category_id else None
        layer2_category_id = cat_row.category_id if cat_row is not None else None

        coordinator_actor = ActorContext(actor_type="AI_SYSTEM", actor_id="langgraph_intake_coordinator")
        grievance = create_confirmed_grievance(
            db,
            actor=coordinator_actor,
            citizen_session_id=str(state.get("citizen_session_id") or (citizen_actor.session_id if citizen_actor else "citizen")),
            original_text=original_text,
            normalised_text=normalised_text,
            language=final_lang,
            category_id=layer2_category_id,
            broad_location_taluka=safe_taluka,
            broad_location_locality=safe_locality,
            urgency=final_urgency,
            confidence=effective_conf,
            citizen_confirmed=True,
            idempotency_key=request_id or None,
            ai_summary=ai_summary,
            agent_name="grievance_coordination_agent",
            model_version="langgraph-intake-v1",
        )

        # Harmonize intake-level sensitivity / human-review enforcement if intake detected sensitivity
        # beyond CategoryMaster flags (never relaxing CategoryMaster restrictions).
        if (policy_res.sensitive or policy_res.identity_hiding or policy_res.human_review_required) and (
            (not grievance.sensitive and policy_res.sensitive)
            or (not grievance.identity_hiding and policy_res.identity_hiding)
            or (grievance.status != "HUMAN_REVIEW")
        ):
            grievance.sensitive = bool(grievance.sensitive or policy_res.sensitive)
            grievance.identity_hiding = bool(grievance.identity_hiding or policy_res.identity_hiding)
            grievance.policy_decision = "HUMAN_REVIEW"
            grievance.policy_reason_codes_json = json.dumps(policy_res.policy_reason_codes)
            grievance.status = "HUMAN_REVIEW"
            existing_review = db.query(HumanReview).filter(HumanReview.grievance_id == grievance.grievance_id).first()
            if existing_review is None:
                db.add(
                    HumanReview(
                        review_id=str(uuid4()),
                        grievance_id=grievance.grievance_id,
                        reason_codes_json=json.dumps(policy_res.policy_reason_codes),
                        decision="PENDING",
                        created_at=datetime.now(timezone.utc),
                    )
                )

        # Record explicit citizen confirmation audit event alongside AI_SYSTEM creation audit
        if citizen_actor is not None:
            write_audit_event(
                db,
                actor_type=citizen_actor.actor_type,
                actor_id=citizen_actor.actor_id,
                action="CITIZEN_CONFIRM_INTAKE",
                entity_type="grievance",
                entity_id=grievance.grievance_id,
                confidence=1.0,
                reasoning_summary="Citizen reviewed structured draft and explicitly confirmed grievance submission.",
                policy_rule="EXPLICIT_CITIZEN_CONFIRMATION",
                input_ref=request_id or grievance.public_reference,
                output_ref=grievance.public_reference,
                result="SUCCESS",
            )

        if session_row is not None:
            if lease_token:
                assert_intake_lease_owner(
                    db,
                    request_id=request_id,
                    lease_token=str(lease_token),
                    expected_statuses=("CONFIRMING",),
                    now=current_now,
                )
            session_row.grievance_id = grievance.grievance_id
            session_row.status = "SUBMITTED"
            session_row.prior_status = None
            session_row.sensitive = grievance.sensitive
            session_row.identity_hiding = grievance.identity_hiding
            if grievance.sensitive or grievance.identity_hiding:
                session_row.external_tracing_enabled = False
            session_row.updated_at = datetime.now(timezone.utc)

        db.commit()
        db.refresh(grievance)

        duration_ms = int((time.perf_counter() - started) * 1000)
        return {
            **policy_update,
            "category_id": grievance.category_id,
            "description": edited_description or normalised_text,
            "grievance_description": edited_description or normalised_text,
            "broad_location_taluka": safe_taluka,
            "broad_location_locality": safe_locality,
            "urgency": final_urgency,
            "citizen_confirmed": True,
            "grievance_id": grievance.grievance_id,
            "public_reference": grievance.public_reference,
            "responsible_department_id": grievance.department_id,
            "status": grievance.status,
            "confirmed_draft_overrides": {"_next_route": "confirmed"},
            "workflow_trace": [
                WorkflowStepTraceEntry(
                    node_name="action",
                    status="human_gate" if grievance.status == "HUMAN_REVIEW" else "completed",
                    summary=(
                        f"Persisted confirmed grievance {grievance.public_reference} "
                        f"with status={grievance.status}."
                    ),
                    confidence=effective_conf,
                    duration_ms=duration_ms,
                    timestamp=datetime.now(timezone.utc).isoformat(),
                ).model_dump()
            ],
        }
    finally:
        if lock_acquired:
            lock_ctx.__exit__(None, None, None)
        if owned_db is not None:
            owned_db.close()


def _route_after_confirmation_gate(state: IntakeState) -> str:
    overrides = state.get("confirmed_draft_overrides") or {}
    route = overrides.get("_next_route")
    if route == "reclassify":
        return "reclassify"
    if route == "confirmed":
        return "confirmed"
    return "done"


def build_intake_graph(checkpointer: BaseCheckpointSaver):
    """Compile the orchestrated Layer 3/4 LangGraph workflow with checkpointing and interrupt gate."""
    builder = StateGraph(IntakeState)
    builder.add_node("language_understanding", language_understanding_node)
    builder.add_node("information_extraction", information_extraction_node)
    builder.add_node("clarification", clarification_node)
    builder.add_node("category_classification", category_classification_node)
    builder.add_node("policy_validation", policy_validation_node)
    builder.add_node("confirmation_gate", _confirmation_gate_node)
    builder.add_node("rag_precedent", rag_precedent_node)
    builder.add_node("duplicate_detection", duplicate_detection_node)
    builder.add_node("sla_prediction", sla_prediction_node)

    builder.add_edge(START, "language_understanding")
    builder.add_edge("language_understanding", "information_extraction")
    builder.add_edge("information_extraction", "clarification")
    builder.add_edge("clarification", "category_classification")
    builder.add_edge("category_classification", "policy_validation")
    builder.add_edge("policy_validation", "confirmation_gate")
    builder.add_conditional_edges(
        "confirmation_gate",
        _route_after_confirmation_gate,
        {
            "reclassify": "category_classification",
            "confirmed": "rag_precedent",
            "done": END,
        },
    )
    builder.add_edge("rag_precedent", "duplicate_detection")
    builder.add_edge("duplicate_detection", "sla_prediction")
    builder.add_edge("sla_prediction", END)
    fenced_checkpointer = ensure_fenced_checkpointer(checkpointer)
    return builder.compile(checkpointer=fenced_checkpointer)
