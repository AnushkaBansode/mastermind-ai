from operator import add
import re
from typing import Annotated, Any, Literal, TypedDict

from pydantic import BaseModel, ConfigDict, Field

from app.services.policy_service import redact_sensitive_text

SupportedLanguage = Literal["en", "mr", "hi"]
UrgencyLevel = Literal["low", "medium", "high"]
IntakeMode = Literal["text", "voice"]
PolicyDecisionType = Literal["AUTO_ELIGIBLE", "HUMAN_REVIEW", "BLOCKED"]

_EMAIL_PATTERN = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
_PHONE_PATTERN = re.compile(r"(?:\+?91[\s-]?)?[6-9]\d{9}\b")
_AADHAAR_PATTERN = re.compile(r"\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b")


class WorkflowStepTraceEntry(BaseModel):
    """Structured non-sensitive step trace entry stored in workflow state."""

    model_config = ConfigDict(extra="forbid")

    node_name: str
    status: Literal["completed", "waiting_confirmation", "human_gate", "pending"]
    summary: str
    confidence: float | None = Field(default=None, ge=0.0, le=1.0)
    duration_ms: int | None = Field(default=None, ge=0)
    timestamp: str


class IntakeState(TypedDict, total=False):
    """Checkpoint-serializable state for the Layer 3 grievance intake LangGraph workflow.

    Only primitive JSON/msgpack-safe values belong in this state. Raw audio binaries,
    database sessions, credentials, and private chain-of-thought must never be stored here.
    """

    # Identity & Thread Control
    request_id: str
    citizen_session_id: str
    owner_actor_id: str
    intake_mode: IntakeMode
    language_hint: SupportedLanguage
    detected_language: SupportedLanguage

    # Language & Privacy Metadata (no raw audio bytes)
    original_text: str
    transcript: str | None
    normalised_text: str
    redacted_preview: str
    is_code_mixed: bool
    detected_languages: list[SupportedLanguage]
    language_confidence: float
    language_fallback_used: bool

    # Structured Extracted Draft
    category_id: str | None
    category_name: str | None
    category_label: str
    subcategory_label: str
    description: str
    grievance_description: str | None
    issue_type: str | None
    location: str | None
    affected_area: str | None
    incident_date: str | None
    incident_time: str | None
    department_hint: str | None
    broad_location_taluka: str
    broad_location_locality: str
    urgency: UrgencyLevel
    people_affected: str | None
    available_evidence: list[str]
    contact_preference: str
    ai_summary: str
    extraction_confidence: float
    extraction_fallback_used: bool

    # Clarification & Classification Evidence
    missing_fields: list[str]
    missing_information: list[str]
    follow_up_questions: list[str]
    clarification_required: bool
    clarification_questions: list[str]
    clarification_history: list[dict[str, Any]]
    clarification_complete: bool
    clarification_turn_count: int
    clarification_round: int
    max_clarification_rounds: int
    confidence: float
    classification_confidence: float
    alternative_categories: list[dict[str, Any]]
    classification_reason: str
    classification_fallback_used: bool
    classification_uncertain: bool
    category_reason: str
    supporting_evidence: list[str]

    # Confirmation & Policy Gate
    citizen_confirmed: bool
    confirmed_draft_overrides: dict[str, Any] | None
    policy_decision: PolicyDecisionType | None
    policy_reason: str
    policy_reason_codes: list[str]
    human_review_required: bool
    human_review_reason: str | None
    ai_resolution_allowed: bool
    policy_validation_complete: bool
    sensitive: bool
    identity_hiding: bool
    auto_close_blocked: bool
    responsible_department_id: str | None
    sla_days: int | None

    # Persistence & Observability
    grievance_id: str | None
    public_reference: str | None
    status: str | None
    precedents: list[dict[str, Any]]
    rag_complete: bool
    duplicate_candidates: list[dict[str, Any]]
    root_incident_id: str | None
    duplicate_check_complete: bool
    sla_prediction: dict[str, Any]
    sla_prediction_complete: bool
    workflow_trace: Annotated[list[dict[str, Any]], add]
    external_tracing_enabled: bool
    langsmith_run_id: str | None
    error_code: str | None


def mask_pii_text(text: str, *, sensitive: bool = False, identity_hiding: bool = False) -> str:
    """Redact common direct identifiers and enforce stricter masking on protected cases."""
    if not text:
        return ""
    masked = redact_sensitive_text(
        sensitive or identity_hiding,
        text,
        fallback="[REDACTED_PROTECTED_CASE]",
    )
    if sensitive or identity_hiding:
        return masked

    masked = _EMAIL_PATTERN.sub("[REDACTED_EMAIL]", masked)
    masked = _PHONE_PATTERN.sub("[REDACTED_PHONE]", masked)
    masked = _AADHAAR_PATTERN.sub("[REDACTED_ID]", masked)
    return masked


def should_disable_external_tracing(state: IntakeState) -> bool:
    """Disable external LangSmith payload tracing when sensitive or identity-hiding flags apply."""
    return bool(state.get("sensitive")) or bool(state.get("identity_hiding"))


def sanitize_state_for_trace(state: IntakeState) -> dict[str, Any]:
    """Return a privacy-safe projection of IntakeState suitable for logs or external traces.

    Raw complaint text, transcripts, PII, and internal reasoning are stripped or redacted.
    """
    sensitive = bool(state.get("sensitive"))
    identity_hiding = bool(state.get("identity_hiding"))

    if sensitive or identity_hiding:
        return {
            "request_id": state.get("request_id"),
            "intake_mode": state.get("intake_mode"),
            "language": state.get("detected_language") or state.get("language_hint"),
            "category_id": state.get("category_id"),
            "sensitive": sensitive,
            "identity_hiding": identity_hiding,
            "policy_decision": state.get("policy_decision"),
            "policy_reason_codes": list(state.get("policy_reason_codes") or []),
            "external_tracing_enabled": False,
            "trace_note": "External text payload suppressed due to sensitive/identity-hiding policy.",
        }

    return {
        "request_id": state.get("request_id"),
        "intake_mode": state.get("intake_mode"),
        "language": state.get("detected_language") or state.get("language_hint"),
        "is_code_mixed": bool(state.get("is_code_mixed", False)),
        "detected_languages": list(state.get("detected_languages") or []),
        "language_confidence": state.get("language_confidence"),
        "language_fallback_used": bool(state.get("language_fallback_used", False)),
        "category_id": state.get("category_id"),
        "category_name": state.get("category_name"),
        "issue_type": state.get("issue_type"),
        "department_hint": state.get("department_hint"),
        "urgency": state.get("urgency"),
        "confidence": state.get("confidence"),
        "classification_confidence": state.get("classification_confidence"),
        "classification_fallback_used": bool(state.get("classification_fallback_used", False)),
        "classification_uncertain": bool(state.get("classification_uncertain", False)),
        "extraction_confidence": state.get("extraction_confidence"),
        "extraction_fallback_used": bool(state.get("extraction_fallback_used", False)),
        "broad_location_taluka": state.get("broad_location_taluka"),
        "missing_fields": list(state.get("missing_fields") or []),
        "missing_information": list(state.get("missing_information") or []),
        "clarification_required": bool(state.get("clarification_required", False)),
        "clarification_complete": bool(state.get("clarification_complete", False)),
        "clarification_turn_count": int(state.get("clarification_turn_count", state.get("clarification_round", 0))),
        "clarification_round": state.get("clarification_round", 0),
        "policy_decision": state.get("policy_decision"),
        "policy_reason_codes": list(state.get("policy_reason_codes") or []),
        "human_review_required": bool(state.get("human_review_required", False)),
        "ai_resolution_allowed": bool(state.get("ai_resolution_allowed", False)),
        "policy_validation_complete": bool(state.get("policy_validation_complete", False)),
        "redacted_preview": mask_pii_text(
            state.get("redacted_preview") or state.get("normalised_text") or state.get("original_text") or ""
        )[:240],
        "external_tracing_enabled": bool(state.get("external_tracing_enabled", False)),
    }


def build_initial_intake_state(
    *,
    request_id: str,
    citizen_session_id: str,
    owner_actor_id: str,
    intake_mode: IntakeMode,
    language_hint: SupportedLanguage,
    original_text: str,
    transcript: str | None = None,
    max_clarification_rounds: int = 3,
    external_tracing_enabled: bool = False,
) -> IntakeState:
    """Create a validated initial IntakeState without storing raw audio or secrets."""
    return IntakeState(
        request_id=request_id,
        citizen_session_id=citizen_session_id,
        owner_actor_id=owner_actor_id,
        intake_mode=intake_mode,
        language_hint=language_hint,
        detected_language=language_hint,
        original_text=original_text,
        transcript=transcript,
        normalised_text="",
        redacted_preview=mask_pii_text(original_text)[:240],
        is_code_mixed=False,
        detected_languages=[language_hint],
        language_confidence=0.0,
        language_fallback_used=False,
        category_id=None,
        category_name=None,
        category_label="",
        subcategory_label="",
        description="",
        grievance_description=None,
        issue_type=None,
        location=None,
        affected_area=None,
        incident_date=None,
        incident_time=None,
        department_hint=None,
        broad_location_taluka="",
        broad_location_locality="",
        urgency="medium",
        people_affected=None,
        available_evidence=[],
        contact_preference="portal",
        ai_summary="",
        extraction_confidence=0.0,
        extraction_fallback_used=False,
        missing_fields=[],
        missing_information=[],
        follow_up_questions=[],
        clarification_required=False,
        clarification_questions=[],
        clarification_history=[],
        clarification_complete=False,
        clarification_turn_count=0,
        clarification_round=0,
        max_clarification_rounds=max_clarification_rounds,
        confidence=0.0,
        classification_confidence=0.0,
        alternative_categories=[],
        classification_reason="",
        classification_fallback_used=False,
        classification_uncertain=False,
        category_reason="",
        supporting_evidence=[],
        citizen_confirmed=False,
        confirmed_draft_overrides=None,
        policy_decision=None,
        policy_reason="",
        policy_reason_codes=[],
        human_review_required=False,
        human_review_reason=None,
        ai_resolution_allowed=False,
        policy_validation_complete=False,
        sensitive=False,
        identity_hiding=False,
        auto_close_blocked=False,
        responsible_department_id=None,
        sla_days=None,
        grievance_id=None,
        public_reference=None,
        status="INITIALIZED",
        workflow_trace=[],
        external_tracing_enabled=external_tracing_enabled,
        langsmith_run_id=None,
        error_code=None,
    )
