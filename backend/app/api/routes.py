import json

from fastapi import APIRouter, Depends, Header, HTTPException, Query, status
from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import (
    ActorContext,
    create_access_token,
    get_optional_actor,
    require_roles,
)
from app.db.models import (
    AuditEvent,
    CategoryMaster,
    Department,
    Grievance,
    HistoricalGrievance,
    HumanReview,
    Incident,
    Notification,
    StatusHistory,
)
from app.db.session import get_db
from app.schemas.api_models import (
    AssignGrievanceRequest,
    AuditEventOut,
    CategoryOut,
    CreateGrievanceRequest,
    DepartmentOut,
    GrievanceDetailOut,
    HistoricalGrievanceOut,
    HumanReviewDecisionRequest,
    HumanReviewOut,
    IncidentOut,
    LinkIncidentRequest,
    NotificationOut,
    StatusHistoryOut,
    TokenRequest,
    TokenResponse,
    UpdateStatusRequest,
)
from app.services.grievance_service import (
    assign_grievance_department,
    create_confirmed_grievance,
    get_grievance_by_id_or_ref,
    link_grievances_to_incident,
    record_human_review_decision,
    update_grievance_status,
)
from app.services.policy_service import redact_sensitive_text

router = APIRouter(prefix="/api")


def _serialize_grievance(
    db: Session,
    grievance: Grievance,
    actor: ActorContext | None,
) -> GrievanceDetailOut:
    """Serialize grievance while enforcing identity_hiding redaction rules."""
    privileged_mask_view = actor is not None and actor.actor_type in {"HUMAN_REVIEWER", "SUPERVISOR"}
    should_mask = grievance.identity_hiding and not privileged_mask_view

    history_rows = db.scalars(
        select(StatusHistory)
        .where(StatusHistory.grievance_id == grievance.grievance_id)
        .order_by(StatusHistory.created_at.asc())
    ).all()
    notif_rows = db.scalars(
        select(Notification)
        .where(Notification.grievance_id == grievance.grievance_id)
        .order_by(Notification.created_at.asc())
    ).all()

    return GrievanceDetailOut(
        grievance_id=grievance.grievance_id,
        public_reference=grievance.public_reference,
        citizen_session_display=(
            "Identity Masked (Policy Protected)" if grievance.identity_hiding else grievance.citizen_session_id
        ),
        original_text=grievance.original_text,
        normalised_text=grievance.normalised_text,
        ai_summary=grievance.ai_summary,
        language=grievance.language,
        category_id=grievance.category_id,
        department_id=grievance.department_id,
        assignee_id=grievance.assignee_id,
        broad_location_taluka=redact_sensitive_text(should_mask, grievance.broad_location_taluka),
        broad_location_locality=redact_sensitive_text(should_mask, grievance.broad_location_locality),
        urgency=grievance.urgency,
        status=grievance.status,
        confidence=grievance.confidence,
        sensitive=grievance.sensitive,
        identity_hiding=grievance.identity_hiding,
        policy_decision=grievance.policy_decision,
        policy_reason_codes=json.loads(grievance.policy_reason_codes_json),
        auto_close_blocked=grievance.sensitive,
        root_incident_id=grievance.root_incident_id,
        created_at=grievance.created_at,
        due_at=grievance.due_at,
        resolved_at=grievance.resolved_at,
        status_history=[StatusHistoryOut.model_validate(r) for r in history_rows],
        notifications=[NotificationOut.model_validate(n) for n in notif_rows],
    )


@router.get("/health")
def health_check(db: Session = Depends(get_db)) -> dict[str, object]:
    """Verify API readiness and active database dialect connectivity."""
    db.execute(text("SELECT 1"))
    dialect = db.bind.dialect.name if db.bind is not None else "unknown"
    return {
        "status": "ok",
        "database_dialect": dialect,
        "postgres_configured": settings.is_postgres_configured(),
    }


@router.post("/auth/token", response_model=TokenResponse)
def issue_dev_token(payload: TokenRequest) -> TokenResponse:
    """Issue signed RBAC tokens for local development/testing; disabled in production."""
    if settings.app_env.lower() == "production":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Development token issuance is disabled in production.",
        )
    token = create_access_token(
        actor_type=payload.actor_type,
        actor_id=payload.actor_id,
        department_id=payload.department_id,
        session_id=payload.session_id,
    )
    return TokenResponse(
        access_token=token,
        actor_type=payload.actor_type,
        actor_id=payload.actor_id,
    )


@router.get("/categories", response_model=list[CategoryOut])
def list_categories(db: Session = Depends(get_db)) -> list[CategoryOut]:
    rows = db.scalars(select(CategoryMaster).order_by(CategoryMaster.category_id.asc())).all()
    return [CategoryOut.model_validate(r) for r in rows]


@router.get("/departments", response_model=list[DepartmentOut])
def list_departments(db: Session = Depends(get_db)) -> list[DepartmentOut]:
    rows = db.scalars(select(Department).order_by(Department.department_id.asc())).all()
    return [DepartmentOut.model_validate(r) for r in rows]


@router.get("/grievances/history", response_model=list[HistoricalGrievanceOut])
def list_historical_grievances(
    category_id: str | None = None,
    department_id: str | None = None,
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    _actor: ActorContext = Depends(require_roles("OFFICER", "SUPERVISOR", "HUMAN_REVIEWER", "AI_SYSTEM")),
    db: Session = Depends(get_db),
) -> list[HistoricalGrievanceOut]:
    stmt = select(HistoricalGrievance)
    if category_id:
        stmt = stmt.where(HistoricalGrievance.category_id == category_id)
    if department_id:
        stmt = stmt.where(HistoricalGrievance.department_id == department_id)
    rows = db.scalars(
        stmt.order_by(HistoricalGrievance.grievance_id.asc()).offset(offset).limit(limit)
    ).all()
    return [HistoricalGrievanceOut.model_validate(r) for r in rows]


@router.post("/grievances", response_model=GrievanceDetailOut, status_code=status.HTTP_201_CREATED)
def create_grievance_endpoint(
    payload: CreateGrievanceRequest,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    actor: ActorContext = Depends(require_roles("CITIZEN", "AI_SYSTEM")),
    db: Session = Depends(get_db),
) -> GrievanceDetailOut:
    grievance = create_confirmed_grievance(
        db,
        actor=actor,
        citizen_session_id=payload.citizen_session_id,
        original_text=payload.original_text,
        normalised_text=payload.normalised_text,
        language=payload.language,
        category_id=payload.category_id,
        broad_location_taluka=payload.broad_location_taluka,
        broad_location_locality=payload.broad_location_locality,
        urgency=payload.urgency,
        confidence=payload.confidence,
        citizen_confirmed=payload.citizen_confirmed,
        idempotency_key=idempotency_key,
        ai_summary=payload.ai_summary,
        agent_name=payload.agent_name,
        model_version=payload.model_version,
    )
    return _serialize_grievance(db, grievance, actor)


@router.get("/grievances", response_model=list[GrievanceDetailOut])
def list_grievances(
    status_filter: str | None = Query(default=None, alias="status"),
    department_id: str | None = None,
    actor: ActorContext = Depends(require_roles("OFFICER", "SUPERVISOR", "HUMAN_REVIEWER", "AI_SYSTEM")),
    db: Session = Depends(get_db),
) -> list[GrievanceDetailOut]:
    stmt = select(Grievance)
    if status_filter:
        stmt = stmt.where(Grievance.status == status_filter)
    if department_id:
        stmt = stmt.where(Grievance.department_id == department_id)
    rows = db.scalars(stmt.order_by(Grievance.created_at.desc())).all()
    return [_serialize_grievance(db, row, actor) for row in rows]


@router.get("/grievances/{id_or_ref}", response_model=GrievanceDetailOut)
def get_grievance(
    id_or_ref: str,
    actor: ActorContext | None = Depends(get_optional_actor),
    db: Session = Depends(get_db),
) -> GrievanceDetailOut:
    if actor is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required to inspect grievance details.",
        )
    grievance = get_grievance_by_id_or_ref(db, id_or_ref)
    if (
        actor.actor_type == "CITIZEN"
        and actor.session_id
        and grievance.citizen_session_id != actor.session_id
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Citizens may only view grievances belonging to their session.",
        )
    return _serialize_grievance(db, grievance, actor)


@router.patch("/grievances/{id_or_ref}/assign", response_model=GrievanceDetailOut)
def assign_grievance(
    id_or_ref: str,
    payload: AssignGrievanceRequest,
    actor: ActorContext = Depends(require_roles("OFFICER", "SUPERVISOR", "HUMAN_REVIEWER", "AI_SYSTEM")),
    db: Session = Depends(get_db),
) -> GrievanceDetailOut:
    grievance = assign_grievance_department(
        db,
        id_or_ref=id_or_ref,
        department_id=payload.department_id,
        assignee_id=payload.assignee_id,
        reason=payload.reason,
        actor=actor,
        agent_name=payload.agent_name,
        model_version=payload.model_version,
        confidence=payload.confidence,
    )
    return _serialize_grievance(db, grievance, actor)


@router.patch("/grievances/{id_or_ref}/status", response_model=GrievanceDetailOut)
def patch_grievance_status(
    id_or_ref: str,
    payload: UpdateStatusRequest,
    actor: ActorContext = Depends(require_roles("OFFICER", "SUPERVISOR", "HUMAN_REVIEWER", "AI_SYSTEM")),
    db: Session = Depends(get_db),
) -> GrievanceDetailOut:
    grievance = update_grievance_status(
        db,
        id_or_ref=id_or_ref,
        new_status=payload.status,
        reason=payload.reason,
        actor=actor,
        agent_name=payload.agent_name,
        model_version=payload.model_version,
        confidence=payload.confidence,
    )
    return _serialize_grievance(db, grievance, actor)


@router.post("/incidents/link", response_model=IncidentOut)
def link_incident_endpoint(
    payload: LinkIncidentRequest,
    actor: ActorContext = Depends(require_roles("OFFICER", "SUPERVISOR", "HUMAN_REVIEWER", "AI_SYSTEM")),
    db: Session = Depends(get_db),
) -> IncidentOut:
    incident = link_grievances_to_incident(
        db,
        primary_id_or_ref=payload.primary_id_or_ref,
        duplicate_id_or_ref=payload.duplicate_id_or_ref,
        similarity_score=payload.similarity_score,
        explanation=payload.explanation,
        actor=actor,
    )
    linked_refs = list(
        db.scalars(
            select(Grievance.public_reference).where(Grievance.root_incident_id == incident.incident_id)
        ).all()
    )
    return IncidentOut(
        incident_id=incident.incident_id,
        incident_title=incident.incident_title,
        broad_location_taluka=incident.broad_location_taluka,
        broad_location_locality=incident.broad_location_locality,
        status=incident.status,
        first_seen_at=incident.first_seen_at,
        last_seen_at=incident.last_seen_at,
        linked_references=linked_refs,
    )


@router.get("/incidents/{incident_id}", response_model=IncidentOut)
def get_incident(
    incident_id: str,
    _actor: ActorContext = Depends(require_roles("OFFICER", "SUPERVISOR", "HUMAN_REVIEWER", "AI_SYSTEM")),
    db: Session = Depends(get_db),
) -> IncidentOut:
    incident = db.get(Incident, incident_id)
    if incident is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Incident not found.")
    linked_refs = list(
        db.scalars(
            select(Grievance.public_reference).where(Grievance.root_incident_id == incident.incident_id)
        ).all()
    )
    return IncidentOut(
        incident_id=incident.incident_id,
        incident_title=incident.incident_title,
        broad_location_taluka=incident.broad_location_taluka,
        broad_location_locality=incident.broad_location_locality,
        status=incident.status,
        first_seen_at=incident.first_seen_at,
        last_seen_at=incident.last_seen_at,
        linked_references=linked_refs,
    )


@router.get("/reviews", response_model=list[HumanReviewOut])
def list_human_reviews(
    _actor: ActorContext = Depends(require_roles("HUMAN_REVIEWER", "SUPERVISOR")),
    db: Session = Depends(get_db),
) -> list[HumanReviewOut]:
    rows = db.scalars(select(HumanReview).order_by(HumanReview.created_at.desc())).all()
    result: list[HumanReviewOut] = []
    for row in rows:
        g = db.get(Grievance, row.grievance_id)
        if g is None:
            continue
        result.append(
            HumanReviewOut(
                review_id=row.review_id,
                grievance_id=row.grievance_id,
                public_reference=g.public_reference,
                reason_codes=json.loads(row.reason_codes_json),
                sensitive=g.sensitive,
                identity_hiding=g.identity_hiding,
                auto_close_blocked=g.sensitive,
                masked_complainant_label=(
                    "Identity Masked (Policy Protected)" if g.identity_hiding else g.citizen_session_id
                ),
                decision=row.decision,
                reviewer_id=row.reviewer_id,
                reason=row.reason,
                reviewed_at=row.reviewed_at,
                created_at=row.created_at,
            )
        )
    return result


@router.post("/reviews/{review_id}/decision", response_model=HumanReviewOut)
def submit_human_review_decision(
    review_id: str,
    payload: HumanReviewDecisionRequest,
    actor: ActorContext = Depends(require_roles("HUMAN_REVIEWER", "SUPERVISOR")),
    db: Session = Depends(get_db),
) -> HumanReviewOut:
    review = record_human_review_decision(
        db,
        review_id=review_id,
        decision=payload.decision,
        reason=payload.reason,
        actor=actor,
    )
    g = db.get(Grievance, review.grievance_id)
    assert g is not None
    return HumanReviewOut(
        review_id=review.review_id,
        grievance_id=review.grievance_id,
        public_reference=g.public_reference,
        reason_codes=json.loads(review.reason_codes_json),
        sensitive=g.sensitive,
        identity_hiding=g.identity_hiding,
        auto_close_blocked=g.sensitive,
        masked_complainant_label=(
            "Identity Masked (Policy Protected)" if g.identity_hiding else g.citizen_session_id
        ),
        decision=review.decision,
        reviewer_id=review.reviewer_id,
        reason=review.reason,
        reviewed_at=review.reviewed_at,
        created_at=review.created_at,
    )


def _fetch_audit_events(
    db: Session,
    entity_id: str | None = None,
    actor_type: str | None = None,
) -> list[AuditEventOut]:
    stmt = select(AuditEvent)
    if entity_id:
        stmt = stmt.where(AuditEvent.entity_id == entity_id)
    if actor_type:
        stmt = stmt.where(AuditEvent.actor_type == actor_type)
    rows = db.scalars(stmt.order_by(AuditEvent.timestamp.desc())).all()
    return [AuditEventOut.model_validate(r) for r in rows]


@router.get("/audit", response_model=list[AuditEventOut])
def query_audit(
    entity_id: str | None = None,
    actor_type: str | None = None,
    _actor: ActorContext = Depends(require_roles("OFFICER", "SUPERVISOR", "HUMAN_REVIEWER")),
    db: Session = Depends(get_db),
) -> list[AuditEventOut]:
    return _fetch_audit_events(db, entity_id=entity_id, actor_type=actor_type)


@router.get("/audit-logs", response_model=list[AuditEventOut])
def query_audit_logs(
    entity_id: str | None = None,
    actor_type: str | None = None,
    _actor: ActorContext = Depends(require_roles("OFFICER", "SUPERVISOR", "HUMAN_REVIEWER")),
    db: Session = Depends(get_db),
) -> list[AuditEventOut]:
    return _fetch_audit_events(db, entity_id=entity_id, actor_type=actor_type)
