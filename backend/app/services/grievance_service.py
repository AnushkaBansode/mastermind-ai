import json
import secrets
from datetime import datetime, timedelta, timezone
from uuid import uuid4

from fastapi import HTTPException, status
from sqlalchemy import or_, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.security import ActorContext
from app.db.models import (
    CaseLink,
    CategoryMaster,
    Department,
    Grievance,
    HumanReview,
    Incident,
    Notification,
    StatusHistory,
)
from app.services.audit_service import write_audit_event
from app.services.notification_service import (
    emit_department_assignment_notification,
    send_mock_notification,
)
from app.services.policy_service import evaluate_category_policy, redact_sensitive_text

ALLOWED_STATUS_TRANSITIONS: dict[str, set[str]] = {
    "DRAFT": {"SUBMITTED"},
    "SUBMITTED": {"TRIAGED", "ASSIGNED", "HUMAN_REVIEW", "IN_PROGRESS"},
    "TRIAGED": {"ASSIGNED", "HUMAN_REVIEW", "IN_PROGRESS"},
    "ASSIGNED": {"IN_PROGRESS", "WAITING_FOR_CITIZEN", "HUMAN_REVIEW", "RESOLVED"},
    "IN_PROGRESS": {"WAITING_FOR_CITIZEN", "HUMAN_REVIEW", "RESOLVED"},
    "WAITING_FOR_CITIZEN": {"IN_PROGRESS", "HUMAN_REVIEW", "RESOLVED"},
    "HUMAN_REVIEW": {"IN_PROGRESS", "ASSIGNED", "WAITING_FOR_CITIZEN", "RESOLVED"},
    "RESOLVED": {"CLOSED", "IN_PROGRESS"},
    "CLOSED": set(),
}

SENSITIVE_BLOCKED_STATUSES = {"RESOLVED", "CLOSED"}


def _generate_public_reference(db: Session) -> str:
    year = datetime.now(timezone.utc).year
    for _ in range(10):
        suffix = secrets.token_hex(3).upper()
        candidate = f"GRV-{year}-{suffix}"
        exists = db.scalar(select(Grievance.grievance_id).where(Grievance.public_reference == candidate))
        if not exists:
            return candidate
    raise RuntimeError("Failed to generate unique public reference")


def create_confirmed_grievance(
    db: Session,
    *,
    actor: ActorContext,
    citizen_session_id: str,
    original_text: str,
    normalised_text: str,
    language: str,
    category_id: str | None,
    broad_location_taluka: str,
    broad_location_locality: str,
    urgency: str,
    confidence: float,
    citizen_confirmed: bool,
    idempotency_key: str | None = None,
    ai_summary: str | None = None,
    agent_name: str | None = None,
    model_version: str | None = None,
) -> Grievance:
    """Create a grievance after explicit citizen confirmation and deterministic policy evaluation."""
    if not citizen_confirmed:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Explicit citizen confirmation is required before creating a grievance.",
        )

    if idempotency_key:
        existing = db.scalar(select(Grievance).where(Grievance.idempotency_key == idempotency_key))
        if existing is not None:
            return existing

    policy = evaluate_category_policy(db, category_id=category_id, confidence=confidence)
    now = datetime.now(timezone.utc)
    due_at = now + timedelta(days=policy.sla_days) if policy.sla_days else None
    initial_status = "HUMAN_REVIEW" if policy.human_review_required else "ASSIGNED"

    grievance = Grievance(
        grievance_id=str(uuid4()),
        public_reference=_generate_public_reference(db),
        idempotency_key=idempotency_key,
        citizen_session_id=citizen_session_id,
        original_text=original_text.strip(),
        normalised_text=normalised_text.strip(),
        ai_summary=ai_summary,
        language=language,
        category_id=category_id if policy.responsible_department_id or category_id in _existing_category_ids(db) else None,
        department_id=policy.responsible_department_id,
        assignee_id=policy.default_assignee,
        broad_location_taluka=broad_location_taluka.strip(),
        broad_location_locality=broad_location_locality.strip(),
        urgency=urgency,
        status=initial_status,
        confidence=confidence,
        sensitive=policy.sensitive,
        identity_hiding=policy.identity_hiding,
        policy_decision=policy.decision,
        policy_reason_codes_json=json.dumps(policy.reason_codes),
        citizen_confirmed_at=now,
        created_at=now,
        due_at=due_at,
    )
    db.add(grievance)
    db.flush()

    db.add(
        StatusHistory(
            grievance_id=grievance.grievance_id,
            from_status="DRAFT",
            to_status="SUBMITTED",
            actor_type="CITIZEN",
            actor_id=citizen_session_id,
            note="Citizen explicitly confirmed structured grievance draft.",
            created_at=now,
        )
    )
    db.add(
        StatusHistory(
            grievance_id=grievance.grievance_id,
            from_status="SUBMITTED",
            to_status=initial_status,
            actor_type=actor.actor_type,
            actor_id=actor.actor_id,
            note=policy.explanation,
            created_at=now,
        )
    )

    if policy.human_review_required:
        db.add(
            HumanReview(
                grievance_id=grievance.grievance_id,
                reason_codes_json=json.dumps(policy.reason_codes),
                decision="PENDING",
                created_at=now,
            )
        )

    safe_location = redact_sensitive_text(grievance.identity_hiding, grievance.broad_location_locality)
    send_mock_notification(
        db,
        grievance=grievance,
        event_type="GRIEVANCE_SUBMITTED",
        recipient_role="CITIZEN",
        channel="SIMULATED_PORTAL_SINK",
        message=(
            f"Reference {grievance.public_reference} submitted and logged "
            f"(status={initial_status}, locality={safe_location})."
        ),
    )
    if policy.human_review_required:
        send_mock_notification(
            db,
            grievance=grievance,
            event_type="HUMAN_REVIEW_ROUTED",
            recipient_role="HUMAN_REVIEWER",
            channel="SIMULATED_REVIEWER_ALERT",
            message=(
                f"Protected/low-confidence case queued for authorized human review "
                f"(rules={','.join(policy.reason_codes)})."
            ),
            record_audit=True,
        )
    elif policy.responsible_department_id:
        dept_obj = db.get(Department, policy.responsible_department_id)
        emit_department_assignment_notification(db, grievance=grievance, department=dept_obj)

    write_audit_event(
        db,
        actor_type=actor.actor_type,
        actor_id=actor.actor_id,
        agent_name=agent_name,
        model_version=model_version,
        action="CREATE_GRIEVANCE",
        entity_type="grievance",
        entity_id=grievance.grievance_id,
        confidence=confidence,
        reasoning_summary=policy.explanation,
        policy_rule=",".join(policy.reason_codes),
        input_ref=grievance.public_reference,
        output_ref=initial_status,
        result="PENDING_REVIEW" if policy.human_review_required else "SUCCESS",
    )
    db.commit()
    db.refresh(grievance)
    return grievance


def _existing_category_ids(db: Session) -> set[str]:
    return set(db.scalars(select(CategoryMaster.category_id)).all())


def get_grievance_by_id_or_ref(db: Session, id_or_ref: str) -> Grievance:
    grievance = db.scalar(
        select(Grievance).where(
            (Grievance.grievance_id == id_or_ref) | (Grievance.public_reference == id_or_ref)
        )
    )
    if grievance is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Grievance not found.")
    return grievance


def assign_grievance_department(
    db: Session,
    *,
    id_or_ref: str,
    department_id: str,
    assignee_id: str | None,
    reason: str,
    actor: ActorContext,
    agent_name: str | None = None,
    model_version: str | None = None,
    confidence: float | None = None,
) -> Grievance:
    grievance = get_grievance_by_id_or_ref(db, id_or_ref)
    dept = db.get(Department, department_id)
    if dept is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unknown department_id: {department_id}",
        )

    old_dept = grievance.department_id
    grievance.department_id = dept.department_id
    grievance.assignee_id = assignee_id or f"{dept.department_name} - Duty Officer (Demo)"
    emit_department_assignment_notification(db, grievance=grievance, department=dept)

    write_audit_event(
        db,
        actor_type=actor.actor_type,
        actor_id=actor.actor_id,
        agent_name=agent_name,
        model_version=model_version,
        action="ASSIGN_GRIEVANCE",
        entity_type="grievance",
        entity_id=grievance.grievance_id,
        confidence=confidence,
        reasoning_summary=reason,
        policy_rule="VALIDATED_DEPARTMENT_DIRECTORY_ASSIGNMENT",
        input_ref=old_dept,
        output_ref=dept.department_id,
        result="SUCCESS",
    )
    db.commit()
    db.refresh(grievance)
    return grievance


def update_grievance_status(
    db: Session,
    *,
    id_or_ref: str,
    new_status: str,
    reason: str,
    actor: ActorContext,
    agent_name: str | None = None,
    model_version: str | None = None,
    confidence: float | None = None,
) -> Grievance:
    """Enforce state machine and hard-block AI_SYSTEM from auto-closing sensitive cases."""
    grievance = get_grievance_by_id_or_ref(db, id_or_ref)
    category = db.get(CategoryMaster, grievance.category_id) if grievance.category_id else None
    is_restricted = grievance.sensitive or (category is not None and (category.sensitive or not category.auto_resolution_allowed))

    # Hard backend invariant: AI_SYSTEM can NEVER resolve or close a sensitive grievance
    if actor.actor_type == "AI_SYSTEM" and is_restricted and new_status in SENSITIVE_BLOCKED_STATUSES:
        write_audit_event(
            db,
            actor_type=actor.actor_type,
            actor_id=actor.actor_id,
            agent_name=agent_name,
            model_version=model_version,
            action="ATTEMPT_AUTO_CLOSE_SENSITIVE",
            entity_type="grievance",
            entity_id=grievance.grievance_id,
            confidence=confidence,
            reasoning_summary=f"Blocked AI_SYSTEM attempt to transition sensitive grievance to {new_status}.",
            policy_rule="BR-03_NEVER_AUTO_CLOSE_SENSITIVE",
            input_ref=grievance.status,
            output_ref=new_status,
            result="BLOCKED",
        )
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="SENSITIVE_CASE_CANNOT_BE_AUTO_CLOSED: Human decision required.",
        )

    old_status = grievance.status
    allowed_next = ALLOWED_STATUS_TRANSITIONS.get(old_status, set())
    if new_status != old_status and new_status not in allowed_next:
        write_audit_event(
            db,
            actor_type=actor.actor_type,
            actor_id=actor.actor_id,
            agent_name=agent_name,
            model_version=model_version,
            action="INVALID_STATUS_TRANSITION",
            entity_type="grievance",
            entity_id=grievance.grievance_id,
            confidence=confidence,
            reasoning_summary=f"Rejected invalid transition {old_status} -> {new_status}.",
            policy_rule="CENTRAL_STATE_MACHINE",
            input_ref=old_status,
            output_ref=new_status,
            result="BLOCKED",
        )
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Invalid status transition from {old_status} to {new_status}.",
        )

    now = datetime.now(timezone.utc)
    grievance.status = new_status
    if new_status in SENSITIVE_BLOCKED_STATUSES and grievance.resolved_at is None:
        grievance.resolved_at = now

    db.add(
        StatusHistory(
            grievance_id=grievance.grievance_id,
            from_status=old_status,
            to_status=new_status,
            actor_type=actor.actor_type,
            actor_id=actor.actor_id,
            note=reason.strip(),
            created_at=now,
        )
    )

    safe_ref = grievance.public_reference
    send_mock_notification(
        db,
        grievance=grievance,
        event_type="STATUS_CHANGED",
        recipient_role="CITIZEN",
        channel="SIMULATED_PORTAL_SINK",
        message=f"Grievance {safe_ref} status changed to {new_status}.",
    )
    if new_status == "HUMAN_REVIEW":
        send_mock_notification(
            db,
            grievance=grievance,
            event_type="HUMAN_REVIEW_ROUTED",
            recipient_role="HUMAN_REVIEWER",
            channel="SIMULATED_REVIEWER_ALERT",
            message=f"Grievance {safe_ref} transitioned to HUMAN_REVIEW for authorized inspection.",
            record_audit=True,
        )
    elif new_status == "WAITING_FOR_CITIZEN":
        send_mock_notification(
            db,
            grievance=grievance,
            event_type="CLARIFICATION_REQUESTED",
            recipient_role="CITIZEN",
            channel="SIMULATED_PORTAL_SINK",
            message=f"Additional citizen information requested on {safe_ref}.",
        )

    write_audit_event(
        db,
        actor_type=actor.actor_type,
        actor_id=actor.actor_id,
        agent_name=agent_name,
        model_version=model_version,
        action="UPDATE_STATUS",
        entity_type="grievance",
        entity_id=grievance.grievance_id,
        confidence=confidence,
        reasoning_summary=reason,
        policy_rule="VALIDATED_STATE_TRANSITION",
        input_ref=old_status,
        output_ref=new_status,
        result="SUCCESS",
    )
    db.commit()
    db.refresh(grievance)
    return grievance


def _as_utc(dt: datetime) -> datetime:
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt.astimezone(timezone.utc)


def link_grievances_to_incident(
    db: Session,
    *,
    primary_id_or_ref: str,
    duplicate_id_or_ref: str,
    similarity_score: float,
    explanation: str,
    actor: ActorContext,
) -> Incident:
    """Group related complaints under a shared root incident while preserving every ticket and timeline."""
    primary = get_grievance_by_id_or_ref(db, primary_id_or_ref)
    duplicate = get_grievance_by_id_or_ref(db, duplicate_id_or_ref)

    if primary.grievance_id == duplicate.grievance_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot link a grievance to itself.",
        )

    now = datetime.now(timezone.utc)
    incident: Incident | None = None
    secondary_incident: Incident | None = None

    primary_inc = db.get(Incident, primary.root_incident_id) if primary.root_incident_id else None
    duplicate_inc = db.get(Incident, duplicate.root_incident_id) if duplicate.root_incident_id else None

    if primary_inc is not None and duplicate_inc is not None:
        if primary_inc.incident_id == duplicate_inc.incident_id:
            incident = primary_inc
        else:
            # Reconcile two distinct clusters into the earlier-seen canonical incident
            if _as_utc(duplicate_inc.first_seen_at) < _as_utc(primary_inc.first_seen_at):
                incident, secondary_incident = duplicate_inc, primary_inc
            else:
                incident, secondary_incident = primary_inc, duplicate_inc
    elif primary_inc is not None:
        incident = primary_inc
    elif duplicate_inc is not None:
        incident = duplicate_inc

    if incident is None:
        safe_locality = redact_sensitive_text(
            primary.identity_hiding or duplicate.identity_hiding,
            primary.broad_location_locality,
        )
        incident = Incident(
            incident_id=str(uuid4()),
            incident_title=f"Related Incident Cluster ({safe_locality})",
            broad_location_taluka=primary.broad_location_taluka,
            broad_location_locality=safe_locality,
            status="ACTIVE",
            first_seen_at=now,
            last_seen_at=now,
        )
        db.add(incident)
        db.flush()
    else:
        incident.last_seen_at = now

    if secondary_incident is not None:
        if _as_utc(secondary_incident.first_seen_at) < _as_utc(incident.first_seen_at):
            incident.first_seen_at = secondary_incident.first_seen_at
        if _as_utc(secondary_incident.last_seen_at) > _as_utc(incident.last_seen_at):
            incident.last_seen_at = secondary_incident.last_seen_at

        db.execute(
            update(Grievance)
            .where(Grievance.root_incident_id == secondary_incident.incident_id)
            .values(root_incident_id=incident.incident_id)
        )
        db.execute(
            update(CaseLink)
            .where(CaseLink.root_incident_id == secondary_incident.incident_id)
            .values(root_incident_id=incident.incident_id)
        )
        secondary_incident.status = "MERGED"
        secondary_incident.last_seen_at = now
        write_audit_event(
            db,
            actor_type=actor.actor_type,
            actor_id=actor.actor_id,
            action="RECONCILE_INCIDENTS",
            entity_type="incident",
            entity_id=incident.incident_id,
            confidence=similarity_score,
            reasoning_summary=(
                f"Merged incident {secondary_incident.incident_id} into canonical incident "
                f"{incident.incident_id} without orphaning grievances or case links."
            ),
            policy_rule="BR-06_PRESERVE_DUPLICATE_RECORDS",
            input_ref=secondary_incident.incident_id,
            output_ref=incident.incident_id,
            result="SUCCESS",
        )

    primary.root_incident_id = incident.incident_id
    duplicate.root_incident_id = incident.incident_id

    existing_link = db.scalar(
        select(CaseLink).where(
            or_(
                (CaseLink.grievance_id == duplicate.grievance_id)
                & (CaseLink.related_grievance_id == primary.grievance_id),
                (CaseLink.grievance_id == primary.grievance_id)
                & (CaseLink.related_grievance_id == duplicate.grievance_id),
            )
        )
    )
    if existing_link is None:
        db.add(
            CaseLink(
                grievance_id=duplicate.grievance_id,
                related_grievance_id=primary.grievance_id,
                root_incident_id=incident.incident_id,
                similarity_score=similarity_score,
                link_type="DUPLICATE_CANDIDATE",
                explanation=explanation,
                created_at=now,
            )
        )
        write_audit_event(
            db,
            actor_type=actor.actor_type,
            actor_id=actor.actor_id,
            action="LINK_INCIDENT",
            entity_type="incident",
            entity_id=incident.incident_id,
            confidence=similarity_score,
            reasoning_summary=(
                f"Linked {duplicate.public_reference} and {primary.public_reference} under "
                f"root incident {incident.incident_id} while preserving both individual records."
            ),
            policy_rule="BR-06_PRESERVE_DUPLICATE_RECORDS",
            input_ref=duplicate.public_reference,
            output_ref=primary.public_reference,
            result="SUCCESS",
        )
    else:
        existing_link.root_incident_id = incident.incident_id

    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        refreshed = get_grievance_by_id_or_ref(db, primary_id_or_ref)
        if refreshed.root_incident_id:
            existing_inc = db.get(Incident, refreshed.root_incident_id)
            if existing_inc is not None:
                return existing_inc
        raise
    db.refresh(incident)
    return incident


def record_human_review_decision(
    db: Session,
    *,
    review_id: str,
    decision: str,
    reason: str,
    actor: ActorContext,
) -> HumanReview:
    """Record an authorised human reviewer decision and transition the linked case."""
    if actor.actor_type not in {"HUMAN_REVIEWER", "SUPERVISOR"}:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only HUMAN_REVIEWER or SUPERVISOR may record review decisions.",
        )

    review = db.get(HumanReview, review_id)
    if review is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Human review task not found.")

    grievance = db.get(Grievance, review.grievance_id)
    if grievance is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Linked grievance not found.")

    now = datetime.now(timezone.utc)
    review.decision = decision
    review.reason = reason.strip()
    review.reviewer_id = actor.actor_id
    review.reviewed_at = now

    target_status = "WAITING_FOR_CITIZEN" if decision == "INFO_REQUESTED" else "IN_PROGRESS"
    old_status = grievance.status
    if target_status != old_status and target_status in ALLOWED_STATUS_TRANSITIONS.get(old_status, set()):
        grievance.status = target_status
        db.add(
            StatusHistory(
                grievance_id=grievance.grievance_id,
                from_status=old_status,
                to_status=target_status,
                actor_type=actor.actor_type,
                actor_id=actor.actor_id,
                note=f"Human review decision ({decision}): {reason.strip()}",
                created_at=now,
            )
        )

    if decision == "INFO_REQUESTED":
        send_mock_notification(
            db,
            grievance=grievance,
            event_type="CLARIFICATION_REQUESTED",
            recipient_role="CITIZEN",
            channel="SIMULATED_PORTAL_SINK",
            message=f"Reviewer requested clarification on {grievance.public_reference}.",
            record_audit=True,
        )
    else:
        send_mock_notification(
            db,
            grievance=grievance,
            event_type="STATUS_CHANGED",
            recipient_role="CITIZEN",
            channel="SIMULATED_PORTAL_SINK",
            message=f"Authorized review decision ({decision}) recorded on {grievance.public_reference}.",
        )

    write_audit_event(
        db,
        actor_type=actor.actor_type,
        actor_id=actor.actor_id,
        action=f"HUMAN_REVIEW_{decision}",
        entity_type="human_review",
        entity_id=review.review_id,
        reasoning_summary=reason,
        policy_rule="HUMAN_IN_THE_LOOP_DECISION",
        input_ref=grievance.public_reference,
        output_ref=grievance.status,
        result="SUCCESS",
    )
    db.commit()
    db.refresh(review)
    return review
