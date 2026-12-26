from datetime import date, datetime, timezone
from uuid import uuid4

from sqlalchemy import Boolean, Date, DateTime, Float, ForeignKey, Index, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Department(Base):
    """Master table seeded verbatim from department_directory.csv."""

    __tablename__ = "departments"

    department_id: Mapped[str] = mapped_column(String(16), primary_key=True)
    department_name: Mapped[str] = mapped_column(String(120), nullable=False)
    service_scope: Mapped[str] = mapped_column(Text, nullable=False)
    jurisdiction_type: Mapped[str] = mapped_column(String(64), nullable=False)
    jurisdiction_mapping: Mapped[str] = mapped_column(Text, nullable=False)
    contact_email_demo: Mapped[str] = mapped_column(String(160), nullable=False)
    contact_channel: Mapped[str] = mapped_column(String(120), nullable=False)
    mock_webhook_id: Mapped[str] = mapped_column(String(64), nullable=False)
    is_real_contact: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    notes: Mapped[str] = mapped_column(Text, nullable=False)

    categories: Mapped[list["CategoryMaster"]] = relationship(back_populates="department")


class CategoryMaster(Base):
    """Authoritative policy & SLA configuration from grievance_category_master.csv."""

    __tablename__ = "categories"

    category_id: Mapped[str] = mapped_column(String(16), primary_key=True)
    category: Mapped[str] = mapped_column(String(120), nullable=False)
    subcategory: Mapped[str] = mapped_column(String(160), nullable=False)
    responsible_department_id: Mapped[str] = mapped_column(
        String(16), ForeignKey("departments.department_id"), nullable=False, index=True
    )
    responsible_department: Mapped[str] = mapped_column(String(120), nullable=False)
    default_assignee: Mapped[str] = mapped_column(String(160), nullable=False)
    sla_days: Mapped[int] = mapped_column(Integer, nullable=False)
    sensitive: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    identity_hiding: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    default_priority: Mapped[str] = mapped_column(String(32), nullable=False)
    auto_resolution_allowed: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    policy_note: Mapped[str] = mapped_column(Text, nullable=False)

    department: Mapped[Department] = relationship(back_populates="categories")


class HistoricalGrievance(Base):
    """Synthetic historical grievances imported from mock_grievance_history.csv."""

    __tablename__ = "historical_grievances"

    grievance_id: Mapped[str] = mapped_column(String(32), primary_key=True)
    complaint_text: Mapped[str] = mapped_column(Text, nullable=False)
    category_id: Mapped[str] = mapped_column(
        String(16), ForeignKey("categories.category_id"), nullable=False, index=True
    )
    category: Mapped[str] = mapped_column(String(120), nullable=False)
    subcategory: Mapped[str] = mapped_column(String(160), nullable=False)
    department_id: Mapped[str] = mapped_column(
        String(16), ForeignKey("departments.department_id"), nullable=False, index=True
    )
    broad_location_taluka: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    broad_location_locality: Mapped[str] = mapped_column(String(120), nullable=False, index=True)
    submission_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    resolution_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    status: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    resolution_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    citizen_feedback: Mapped[str] = mapped_column(String(64), nullable=False)
    priority: Mapped[str] = mapped_column(String(32), nullable=False)
    sla_days: Mapped[int] = mapped_column(Integer, nullable=False)
    sensitive: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    identity_hiding: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    resolution_actor: Mapped[str] = mapped_column(String(32), nullable=False)
    ai_auto_closed: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    data_origin: Mapped[str] = mapped_column(String(32), nullable=False)


class Incident(Base):
    """Root incident clusters linking duplicate/related grievances without merging tickets."""

    __tablename__ = "incidents"

    incident_id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid4()))
    incident_title: Mapped[str] = mapped_column(String(200), nullable=False)
    broad_location_taluka: Mapped[str] = mapped_column(String(80), nullable=False)
    broad_location_locality: Mapped[str] = mapped_column(String(120), nullable=False)
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="ACTIVE")
    first_seen_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_utcnow)
    last_seen_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_utcnow)


class Grievance(Base):
    """Live citizen grievance records created only after explicit citizen confirmation."""

    __tablename__ = "grievances"
    __table_args__ = (
        Index("ix_grievances_created_at", "created_at"),
        Index("ix_grievances_status_created_at", "status", "created_at"),
        Index("ix_grievances_dept_created_at", "department_id", "created_at"),
        Index("ix_grievances_status_due_at", "status", "due_at"),
        Index("ix_grievances_dup_scan", "sensitive", "identity_hiding", "created_at"),
    )

    grievance_id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid4()))
    public_reference: Mapped[str] = mapped_column(String(32), unique=True, nullable=False, index=True)
    idempotency_key: Mapped[str | None] = mapped_column(String(128), unique=True, nullable=True, index=True)
    citizen_session_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    original_text: Mapped[str] = mapped_column(Text, nullable=False)
    normalised_text: Mapped[str] = mapped_column(Text, nullable=False)
    ai_summary: Mapped[str | None] = mapped_column(Text, nullable=True)
    language: Mapped[str] = mapped_column(String(8), nullable=False, default="en")
    category_id: Mapped[str | None] = mapped_column(
        String(16), ForeignKey("categories.category_id"), nullable=True, index=True
    )
    department_id: Mapped[str | None] = mapped_column(
        String(16), ForeignKey("departments.department_id"), nullable=True, index=True
    )
    assignee_id: Mapped[str | None] = mapped_column(String(160), nullable=True)
    broad_location_taluka: Mapped[str] = mapped_column(String(80), nullable=False)
    broad_location_locality: Mapped[str] = mapped_column(String(120), nullable=False)
    urgency: Mapped[str] = mapped_column(String(16), nullable=False, default="medium")
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="SUBMITTED", index=True)
    confidence: Mapped[float] = mapped_column(Float, nullable=False, default=1.0)
    sensitive: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    identity_hiding: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    policy_decision: Mapped[str] = mapped_column(String(32), nullable=False, default="HUMAN_REVIEW")
    policy_reason_codes_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    citizen_confirmed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_utcnow)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_utcnow)
    due_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True, index=True)
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    root_incident_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("incidents.incident_id"), nullable=True, index=True
    )


class StatusHistory(Base):
    """Per-grievance status history preserved independently even when linked to an incident."""

    __tablename__ = "status_history"
    __table_args__ = (
        Index("ix_status_history_grievance_created_at", "grievance_id", "created_at"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid4()))
    grievance_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("grievances.grievance_id"), nullable=False, index=True
    )
    from_status: Mapped[str | None] = mapped_column(String(32), nullable=True)
    to_status: Mapped[str] = mapped_column(String(32), nullable=False)
    actor_type: Mapped[str] = mapped_column(String(32), nullable=False)
    actor_id: Mapped[str] = mapped_column(String(80), nullable=False)
    note: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_utcnow)


class CaseLink(Base):
    """Explainable duplicate/related ticket linkage preserving individual complaint records."""

    __tablename__ = "case_links"
    __table_args__ = (
        Index("ix_case_links_related_grievance_id", "related_grievance_id"),
        Index("ix_case_links_root_incident_id", "root_incident_id"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid4()))
    grievance_id: Mapped[str] = mapped_column(String(36), ForeignKey("grievances.grievance_id"), nullable=False, index=True)
    related_grievance_id: Mapped[str] = mapped_column(String(36), ForeignKey("grievances.grievance_id"), nullable=False)
    root_incident_id: Mapped[str | None] = mapped_column(String(36), ForeignKey("incidents.incident_id"), nullable=True)
    similarity_score: Mapped[float] = mapped_column(Float, nullable=False)
    link_type: Mapped[str] = mapped_column(String(32), nullable=False)
    explanation: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_utcnow)


class PrecedentLink(Base):
    """Advisory RAG citations linking a live grievance to historical cases."""

    __tablename__ = "precedent_links"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid4()))
    grievance_id: Mapped[str] = mapped_column(String(36), ForeignKey("grievances.grievance_id"), nullable=False, index=True)
    historical_case_id: Mapped[str] = mapped_column(
        String(32), ForeignKey("historical_grievances.grievance_id"), nullable=False
    )
    similarity_score: Mapped[float] = mapped_column(Float, nullable=False)
    evidence_summary: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_utcnow)


class SlaPrediction(Base):
    """Explainable SLA risk assessment records."""

    __tablename__ = "sla_predictions"
    __table_args__ = (
        Index("ix_sla_predictions_grievance_created_at", "grievance_id", "created_at"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid4()))
    grievance_id: Mapped[str] = mapped_column(String(36), ForeignKey("grievances.grievance_id"), nullable=False, index=True)
    predicted_risk: Mapped[float] = mapped_column(Float, nullable=False)
    risk_band: Mapped[str] = mapped_column(String(16), nullable=False)
    predicted_resolution_hours: Mapped[float | None] = mapped_column(Float, nullable=True)
    model_version: Mapped[str] = mapped_column(String(64), nullable=False)
    drivers_json: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_utcnow)


class Escalation(Base):
    """Proactive pre-deadline SLA escalation alerts for supervisors."""

    __tablename__ = "escalations"
    __table_args__ = (
        Index("ix_escalations_grievance_created_at", "grievance_id", "created_at"),
    )

    escalation_id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid4()))
    grievance_id: Mapped[str] = mapped_column(String(36), ForeignKey("grievances.grievance_id"), nullable=False, index=True)
    risk_band: Mapped[str] = mapped_column(String(16), nullable=False)
    reason_summary: Mapped[str] = mapped_column(Text, nullable=False)
    acknowledged: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_utcnow)


class HumanReview(Base):
    """Restricted human-in-the-loop review tasks for sensitive, masked, or uncertain cases."""

    __tablename__ = "human_reviews"
    __table_args__ = (
        Index("ix_human_reviews_created_at", "created_at"),
    )

    review_id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid4()))
    grievance_id: Mapped[str] = mapped_column(String(36), ForeignKey("grievances.grievance_id"), nullable=False, index=True)
    reason_codes_json: Mapped[str] = mapped_column(Text, nullable=False)
    reviewer_id: Mapped[str | None] = mapped_column(String(80), nullable=True)
    decision: Mapped[str] = mapped_column(String(32), nullable=False, default="PENDING", index=True)
    reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_utcnow)


class Notification(Base):
    """Mock notification sink records with redacted payloads for identity-hiding compliance."""

    __tablename__ = "notifications"
    __table_args__ = (
        Index("ix_notifications_created_at", "created_at"),
        Index("ix_notifications_grievance_created_at", "grievance_id", "created_at"),
    )

    notification_id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid4()))
    grievance_id: Mapped[str] = mapped_column(String(36), ForeignKey("grievances.grievance_id"), nullable=False, index=True)
    channel: Mapped[str] = mapped_column(String(64), nullable=False)
    payload_redacted: Mapped[str] = mapped_column(Text, nullable=False)
    simulated_status: Mapped[str] = mapped_column(String(32), nullable=False, default="SIMULATED_DELIVERED")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_utcnow)


class AuditEvent(Base):
    """Immutable audit trail for AI_SYSTEM and human actor state transitions."""

    __tablename__ = "audit_events"
    __table_args__ = (
        Index("ix_audit_events_entity_timestamp", "entity_id", "timestamp"),
        Index("ix_audit_events_action_entity", "action", "entity_id"),
    )

    event_id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid4()))
    actor_type: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    actor_id: Mapped[str] = mapped_column(String(80), nullable=False)
    agent_name: Mapped[str | None] = mapped_column(String(64), nullable=True)
    model_version: Mapped[str | None] = mapped_column(String(64), nullable=True)
    action: Mapped[str] = mapped_column(String(64), nullable=False)
    entity_type: Mapped[str] = mapped_column(String(32), nullable=False)
    entity_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    confidence: Mapped[float | None] = mapped_column(Float, nullable=True)
    reasoning_summary: Mapped[str] = mapped_column(Text, nullable=False)
    policy_rule: Mapped[str | None] = mapped_column(String(64), nullable=True)
    input_ref: Mapped[str | None] = mapped_column(String(128), nullable=True)
    output_ref: Mapped[str | None] = mapped_column(String(128), nullable=True)
    result: Mapped[str] = mapped_column(String(32), nullable=False)
    timestamp: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_utcnow, index=True)


class IntakeSession(Base):
    """Server-owned mapping between intake workflow threads and verified citizen sessions."""

    __tablename__ = "intake_sessions"
    __table_args__ = (
        Index("ix_intake_sessions_expires_at", "expires_at"),
        Index("ix_intake_sessions_lease_expires_at", "lease_expires_at"),
    )

    request_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    citizen_session_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    owner_actor_id: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    intake_mode: Mapped[str] = mapped_column(String(16), nullable=False, default="text")
    language_hint: Mapped[str] = mapped_column(String(8), nullable=False, default="en")
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="INITIALIZED", index=True)
    clarification_round: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    sensitive: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    identity_hiding: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    external_tracing_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    lease_token: Mapped[str | None] = mapped_column(String(64), nullable=True)
    lease_expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    lease_owner: Mapped[str | None] = mapped_column(String(128), nullable=True)
    prior_status: Mapped[str | None] = mapped_column(String(32), nullable=True)
    grievance_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("grievances.grievance_id"), unique=True, nullable=True, index=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_utcnow)
    expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class CitizenAccount(Base):
    """Registered citizen credentials isolated from anonymous citizen sessions and staff accounts."""

    __tablename__ = "citizen_accounts"

    account_id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid4()))
    actor_id: Mapped[str] = mapped_column(String(80), unique=True, nullable=False)
    citizen_session_id: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    full_name: Mapped[str] = mapped_column(String(120), nullable=False, default="")
    email: Mapped[str] = mapped_column(String(254), unique=True, nullable=False, index=True)
    mobile_number: Mapped[str | None] = mapped_column(String(20), nullable=True)
    password_hash: Mapped[str] = mapped_column(String(256), nullable=False)
    preferred_language: Mapped[str] = mapped_column(String(8), nullable=False, default="en")
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    is_verified: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    verification_status: Mapped[str] = mapped_column(String(32), nullable=False, default="VERIFIED")
    consent_accepted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    last_login_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_utcnow)


class CitizenPasswordResetToken(Base):
    """Single-use SHA-256 hashed password reset tokens linked to CitizenAccount."""

    __tablename__ = "citizen_password_reset_tokens"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid4()))
    citizen_account_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("citizen_accounts.account_id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    token_hash: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_utcnow)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, index=True)
    used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
