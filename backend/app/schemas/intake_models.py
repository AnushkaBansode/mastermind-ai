from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field

from app.agents.intake_state import PolicyDecisionType, SupportedLanguage, UrgencyLevel


class IntakeTextRequest(BaseModel):
    """Citizen text grievance intake payload (never accepts client citizen_session_id)."""

    model_config = ConfigDict(extra="forbid")

    text: str = Field(min_length=3, max_length=5000)
    language_hint: SupportedLanguage = "en"


class IntakeClarifyRequest(BaseModel):
    """Citizen clarification response payload for an existing intake thread."""

    model_config = ConfigDict(extra="forbid")

    response_text: str = Field(min_length=1, max_length=3000)
    expected_clarification_turn: int | None = Field(default=None, ge=0)


class IntakeDraftFieldsOut(BaseModel):
    """Editable structured complaint draft returned to the citizen before confirmation."""

    model_config = ConfigDict(extra="ignore")

    category_id: str | None = None
    category_label: str = ""
    description: str = ""
    broad_location_taluka: str = ""
    broad_location_locality: str = ""
    urgency: UrgencyLevel = "medium"
    contact_preference: str = "portal"
    missing_fields: list[str] = Field(default_factory=list)
    follow_up_questions: list[str] = Field(default_factory=list)


class IntakeConfirmRequest(BaseModel):
    """Explicit citizen confirmation payload required before grievance persistence."""

    model_config = ConfigDict(extra="forbid")

    confirmed: bool
    language: SupportedLanguage | None = None
    draft: IntakeDraftFieldsOut | None = None


class WorkflowStepTraceOut(BaseModel):
    node_name: str
    status: Literal["completed", "waiting_confirmation", "human_gate", "pending"]
    summary: str
    confidence: float | None = None
    duration_ms: int | None = None
    timestamp: str


class IntakePolicySummaryOut(BaseModel):
    decision: PolicyDecisionType | None
    reason_codes: list[str]
    sensitive: bool
    identity_hiding: bool
    auto_close_blocked: bool
    human_review_required: bool
    ai_resolution_allowed: bool
    explanation: str


class IntakeClassificationSummaryOut(BaseModel):
    category_id: str | None
    category_name: str | None
    classification_confidence: float
    classification_uncertain: bool
    alternative_categories: list[dict[str, Any]]
    classification_reason: str


class IntakeDraftResponse(BaseModel):
    """Privacy-safe intake workflow snapshot returned before explicit confirmation."""

    request_id: str
    status: str
    language: SupportedLanguage
    is_code_mixed: bool
    detected_languages: list[SupportedLanguage]
    original_text: str
    normalised_text: str
    transcript: str | None = None
    draft: IntakeDraftFieldsOut
    confidence: float
    requires_confirmation: bool = True
    clarification_required: bool
    clarification_complete: bool
    clarification_turn_count: int
    clarification_questions: list[str]
    policy: IntakePolicySummaryOut
    classification: IntakeClassificationSummaryOut
    workflow_trace: list[WorkflowStepTraceOut]
    langsmith_trace_url: str | None = None
    simulated_notification: str | None = None


class IntakeConfirmResponse(BaseModel):
    """Confirmed grievance persistence response aligned with Layer 2 and frontend contracts."""

    grievance_id: str
    public_reference: str
    request_id: str
    language: SupportedLanguage
    original_text: str
    normalised_text: str
    description: str
    category_id: str | None
    category_label: str
    subcategory_label: str
    department_id: str | None
    department_name: str
    assignee_id: str | None
    broad_location_taluka: str
    broad_location_locality: str
    urgency: UrgencyLevel
    status: str
    created_at: datetime
    due_at: datetime | None
    sensitive: bool
    identity_hiding: bool
    complainant_display: str
    root_incident_id: str | None
    ai_summary: str
    confidence: float
    policy: dict[str, Any]
    explainability: dict[str, Any]
    precedents: list[Any] = Field(default_factory=list)
    duplicate_candidates: list[Any] = Field(default_factory=list)
    sla_prediction: dict[str, Any]
    workflow_trace: list[WorkflowStepTraceOut]
    langsmith_trace_url: str | None = None
    simulated_notification: str | None = None
    status_history: list[dict[str, Any]]
    notifications: list[dict[str, Any]]
    audit_events: list[dict[str, Any]]
