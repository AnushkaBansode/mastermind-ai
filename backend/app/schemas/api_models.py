from datetime import date, datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field

from app.core.security import ActorRole, StaffRole


class TokenRequest(BaseModel):
    actor_type: ActorRole
    actor_id: str = Field(min_length=2, max_length=80)
    department_id: str | None = None
    session_id: str | None = None


class StaffLoginRequest(BaseModel):
    username: str = Field(min_length=2, max_length=80)
    password: str = Field(min_length=1, max_length=256)
    role: StaffRole
    department_id: str | None = Field(default=None, max_length=16)


class CitizenSessionRequest(BaseModel):
    language_hint: Literal["en", "mr", "hi"] | None = None


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    actor_type: ActorRole
    actor_id: str
    department_id: str | None = None
    session_id: str | None = None
    expires_in_seconds: int = 3600


class ActorIdentityOut(BaseModel):
    actor_type: ActorRole
    actor_id: str
    department_id: str | None = None
    session_id: str | None = None


class DepartmentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    department_id: str
    department_name: str
    service_scope: str
    jurisdiction_type: str
    jurisdiction_mapping: str
    contact_email_demo: str
    contact_channel: str
    mock_webhook_id: str
    is_real_contact: bool
    notes: str


class CategoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    category_id: str
    category: str
    subcategory: str
    responsible_department_id: str
    responsible_department: str
    default_assignee: str
    sla_days: int
    sensitive: bool
    identity_hiding: bool
    default_priority: str
    auto_resolution_allowed: bool
    policy_note: str


class HistoricalGrievanceOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    grievance_id: str
    complaint_text: str
    category_id: str
    category: str
    subcategory: str
    department_id: str
    broad_location_taluka: str
    broad_location_locality: str
    submission_date: date
    resolution_date: date | None
    status: str
    resolution_text: str | None
    citizen_feedback: str
    priority: str
    sla_days: int
    sensitive: bool
    identity_hiding: bool
    resolution_actor: str
    ai_auto_closed: bool
    data_origin: str


class CreateGrievanceRequest(BaseModel):
    citizen_session_id: str = Field(min_length=2, max_length=64)
    original_text: str = Field(min_length=3)
    normalised_text: str = Field(min_length=3)
    language: Literal["en", "mr", "hi"] = "en"
    category_id: str | None = None
    broad_location_taluka: str = Field(min_length=2, max_length=80)
    broad_location_locality: str = Field(min_length=2, max_length=120)
    urgency: Literal["low", "medium", "high"] = "medium"
    confidence: float = Field(default=1.0, ge=0.0, le=1.0)
    citizen_confirmed: bool
    ai_summary: str | None = None
    agent_name: str | None = None
    model_version: str | None = None


class AssignGrievanceRequest(BaseModel):
    department_id: str = Field(min_length=2, max_length=16)
    assignee_id: str | None = Field(default=None, max_length=160)
    reason: str = Field(min_length=3)
    agent_name: str | None = None
    model_version: str | None = None
    confidence: float | None = Field(default=None, ge=0.0, le=1.0)


class UpdateStatusRequest(BaseModel):
    status: Literal[
        "SUBMITTED",
        "TRIAGED",
        "ASSIGNED",
        "IN_PROGRESS",
        "WAITING_FOR_CITIZEN",
        "HUMAN_REVIEW",
        "RESOLVED",
        "CLOSED",
    ]
    reason: str = Field(min_length=3)
    agent_name: str | None = None
    model_version: str | None = None
    confidence: float | None = Field(default=None, ge=0.0, le=1.0)


class LinkIncidentRequest(BaseModel):
    primary_id_or_ref: str = Field(min_length=3)
    duplicate_id_or_ref: str = Field(min_length=3)
    similarity_score: float = Field(ge=0.0, le=1.0)
    explanation: str = Field(min_length=3)


class HumanReviewDecisionRequest(BaseModel):
    decision: Literal["APPROVED", "REASSIGNED", "INFO_REQUESTED"]
    reason: str = Field(min_length=3)


class StatusHistoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    from_status: str | None
    to_status: str
    actor_type: str
    actor_id: str
    note: str
    created_at: datetime


class NotificationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    notification_id: str
    grievance_id: str | None = None
    channel: str
    payload_redacted: str
    simulated_status: str
    created_at: datetime
    event_type: str = "STATUS_CHANGED"
    recipient_role: str = "CITIZEN"
    public_reference: str | None = None
    is_simulated: bool = True


class AuditEventOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    event_id: str
    actor_type: str
    actor_id: str
    agent_name: str | None
    model_version: str | None
    action: str
    entity_type: str
    entity_id: str
    confidence: float | None
    reasoning_summary: str
    policy_rule: str | None
    input_ref: str | None
    output_ref: str | None
    result: str
    timestamp: datetime


class GrievanceDetailOut(BaseModel):
    grievance_id: str
    public_reference: str
    citizen_session_display: str
    original_text: str
    normalised_text: str
    ai_summary: str | None
    language: str
    category_id: str | None
    category_label: str = ""
    subcategory_label: str = ""
    department_id: str | None
    department_name: str = ""
    assignee_id: str | None
    broad_location_taluka: str
    broad_location_locality: str
    urgency: str
    status: str
    confidence: float
    sensitive: bool
    identity_hiding: bool
    policy_decision: str
    policy_reason_codes: list[str]
    auto_close_blocked: bool
    root_incident_id: str | None
    created_at: datetime
    due_at: datetime | None
    resolved_at: datetime | None
    status_history: list[StatusHistoryOut]
    notifications: list[NotificationOut]
    precedents: list[dict[str, Any]] = Field(default_factory=list)
    duplicate_candidates: list[dict[str, Any]] = Field(default_factory=list)
    sla_prediction: dict[str, Any] | None = None


class HumanReviewOut(BaseModel):
    review_id: str
    grievance_id: str
    public_reference: str
    reason_codes: list[str]
    sensitive: bool
    identity_hiding: bool
    auto_close_blocked: bool
    masked_complainant_label: str
    decision: str
    reviewer_id: str | None
    reason: str | None
    reviewed_at: datetime | None
    created_at: datetime


class IncidentOut(BaseModel):
    incident_id: str
    incident_title: str
    broad_location_taluka: str
    broad_location_locality: str
    status: str
    first_seen_at: datetime
    last_seen_at: datetime
    linked_references: list[str]


class DepartmentWorkloadOut(BaseModel):
    department_id: str
    department_name: str
    open_cases: int
    at_risk_cases: int
    overdue_cases: int
    human_review_cases: int


class IncidentClusterOut(BaseModel):
    root_incident_id: str
    title: str
    locality: str
    linked_references: list[str]
    first_seen_at: datetime
    last_seen_at: datetime
    status: str


class EscalationAlertOut(BaseModel):
    escalation_id: str
    grievance_id: str
    public_reference: str
    department_name: str
    risk_band: str
    predicted_risk: float
    remaining_hours: float
    due_at: datetime | None
    drivers: list[str]
    recommended_action: str
    created_at: datetime
    acknowledged: bool


class SupervisorDashboardOut(BaseModel):
    workloads: list[DepartmentWorkloadOut]
    escalations: list[EscalationAlertOut]
    incidents: list[IncidentClusterOut]


class SlaSweepSummaryOut(BaseModel):
    scanned_count: int
    warning_count: int
    escalated_count: int
    new_escalations_created: int
    overdue_count: int
    errors_count: int
    completed_at: datetime
