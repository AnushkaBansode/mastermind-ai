from datetime import datetime, timezone
import re
import time
from typing import Any

from langchain_core.runnables import RunnableConfig
from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.agents.extraction_agent import (
    _clean_optional_text,
    _compute_missing_information,
    extract_grievance_information,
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
    mask_text_for_external_llm,
)
from app.core.config import Settings, settings
from app.services.llm_client import (
    GeminiInvocationError,
    GeminiMalformedResponseError,
    GeminiStructuredClient,
    GeminiUnavailableError,
)

DEFAULT_MAX_CLARIFICATION_ROUNDS = 3
MAX_QUESTIONS_PER_TURN = 2

_ESSENTIAL_FIELD_ORDER: tuple[str, ...] = (
    "grievance_description",
    "issue_type",
    "location",
    "incident_date",
)

_AMBIGUOUS_TOKENS = frozenset(
    {
        "ok",
        "okay",
        "yes",
        "no",
        "na",
        "n/a",
        "here",
        "there",
        "nearby",
        "near here",
        "around here",
        "somewhere",
        "same",
        "same place",
        "dont know",
        "don't know",
        "not sure",
        "maybe",
        "idk",
        "sometime",
        "recently",
        "udhar",
        "idhar",
        "tikde",
        "ithe",
        "kahipan",
        "इथे",
        "तिथे",
        "यहाँ",
        "यहा",
        "वहाँ",
        "वहा",
        "माहीत नाही",
        "माहित नाही",
        "पता नहीं",
        "ठीक",
        "हो",
    }
)

_CORRECTION_HINTS = (
    "actually",
    "correction",
    "corrected",
    "change",
    "not ",
    "instead",
    "update",
    "सही",
    "बदल",
    "चुकीने",
    "दरअसल",
    "खरं तर",
)

_QUESTION_TEMPLATES: dict[tuple[SupportedLanguage, bool], dict[str, str]] = {
    ("en", False): {
        "grievance_description": "Could you briefly describe what happened or what issue needs attention?",
        "issue_type": "What specific civic service or problem does this complaint relate to (for example water, road, electricity, sanitation, or drainage)?",
        "location": "Where is this issue located (specific ward, sector, road name, or nearby landmark)?",
        "location_identity_safe": "Without sharing personal address details, which broad ward, area, or public landmark does this relate to?",
        "incident_date": "When did this problem start or when did the incident occur?",
    },
    ("mr", False): {
        "grievance_description": "कृपया नेमकी कोणती समस्या आली आहे याबद्दल थोडक्यात माहिती द्याल का?",
        "issue_type": "ही तक्रार कोणत्या सेवेबाबत आहे (उदा. पाणीपुरवठा, रस्ता, वीज, कचरा किंवा गटार)?",
        "location": "ही समस्या नेमकी कोठे आहे (प्रभाग, सेक्टर, रस्त्याचे नाव किंवा जवळची खूण)?",
        "location_identity_safe": "वैयक्तिक पत्ता न देता, ही घटना कोणत्या सर्वसाधारण प्रभाग किंवा परिसराशी संबंधित आहे?",
        "incident_date": "ही समस्या कधीपासून सुरू झाली किंवा ही घटना कधी घडली?",
    },
    ("hi", False): {
        "grievance_description": "कृपया संक्षेप में बताएं कि वास्तविक समस्या या घटना क्या हुई है?",
        "issue_type": "यह शिकायत किस सेवा या समस्या से संबंधित है (जैसे पानी, सड़क, बिजली, सफाई या सीवर)?",
        "location": "यह समस्या किस स्थान पर है (वार्ड, सेक्टर, सड़क का नाम या पास का प्रमुख स्थान)?",
        "location_identity_safe": "व्यक्तिगत पता बताए बिना, यह मामला किस सामान्य वार्ड या क्षेत्र से संबंधित है?",
        "incident_date": "यह समस्या कब से चल रही है या यह घटना कब हुई थी?",
    },
    ("mr", True): {
        "grievance_description": "कृपया नेमका issue किंवा problem काय आहे ते थोडक्यात सांगाल का?",
        "issue_type": "हा complaint नेमक्या कोणत्या service बद्दल आहे (water, road, streetlight, garbage किंवा drainage)?",
        "location": "हे exact location कोठे आहे (ward, sector, road name किंवा nearby landmark)?",
        "location_identity_safe": "Personal address न देता, कोणत्या broad ward किंवा area मध्ये हा issue आहे?",
        "incident_date": "हा problem कधीपासून (exact date किंवा किती दिवसांपासून) सुरू आहे?",
    },
    ("hi", True): {
        "grievance_description": "कृपया बताएं कि exact issue या problem क्या है?",
        "issue_type": "यह complaint किस service से related है (जैसे water, road, electricity, garbage या drainage)?",
        "location": "यह exact location कहाँ है (ward, sector, road name या nearby landmark)?",
        "location_identity_safe": "Personal address साझा किए बिना, यह किस broad ward या area से जुड़ा है?",
        "incident_date": "यह problem कब से (date या कितने दिनों से) चल रही है?",
    },
}

_TARGETED_AMBIGUOUS_TEMPLATES: dict[SupportedLanguage, dict[str, str]] = {
    "en": {
        "grievance_description": "Your previous detail was brief. Please describe the specific civic issue you want resolved.",
        "issue_type": "Could you name the exact type of problem (such as water supply, potholes, streetlight, garbage, or sewage)?",
        "location": "Your location reply was too general. Please share a specific ward/sector number, street name, or landmark.",
        "location_identity_safe": "Please share only a broad ward, zone, or public office area so reviewers can route safely.",
        "incident_date": "Could you give a clearer timeframe or approximate date (for example yesterday, 2 days ago, or YYYY-MM-DD)?",
    },
    "mr": {
        "grievance_description": "मागील माहिती अस्पष्ट होती. कृपया नेमकी समस्या काय आहे ते स्पष्ट शब्दांत लिहा.",
        "issue_type": "कृपया समस्येचा नेमका प्रकार सांगा (पाणीपुरवठा, रस्ता/खड्डे, वीज, कचरा किंवा गटार).",
        "location": "दिलेले ठिकाण अपुरे आहे. कृपया नेमका प्रभाग क्रमांक, रस्त्याचे नाव किंवा जवळचे ठिकाण सांगा.",
        "location_identity_safe": "कृपया केवळ सर्वसाधारण प्रभाग किंवा विभाग सांगा (वैयक्तिक पत्ता देऊ नका).",
        "incident_date": "कृपया अधिक स्पष्ट तारीख किंवा कालावधी सांगा (उदा. काल, ३ दिवसांपासून किंवा तारीख).",
    },
    "hi": {
        "grievance_description": "पिछला विवरण स्पष्ट नहीं था। कृपया बताएं कि मुख्य समस्या क्या है।",
        "issue_type": "कृपया समस्या का स्पष्ट प्रकार बताएं (जैसे पानी, सड़क, बिजली, कचरा या सीवर)।",
        "location": "स्थान स्पष्ट नहीं हो पाया। कृपया सटीक वार्ड/सेक्टर, सड़क का नाम या पास का स्थान बताएं।",
        "location_identity_safe": "कृपया केवल सामान्य वार्ड या क्षेत्र का नाम बताएं, व्यक्तिगत पता न दें।",
        "incident_date": "कृपया अधिक स्पष्ट तारीख या समय-अवधि बताएं (जैसे कल, 3 दिनों से, या दिनांक)।",
    },
}

_QUESTIONS_SYSTEM_INSTRUCTION = """You are the Conversational Clarification Agent for MASTERmind AI.
Generate concise, polite follow-up questions ONLY for the listed missing essential fields.

Rules:
1. Ask ONLY about the fields listed in `target_fields`. Do NOT ask about already provided information or optional fields.
2. Ask at most 2 concise questions in total.
3. Match the citizen's language (`en`, `mr`, `hi`) and code-mixed style where requested.
4. For `identity_hiding=true`, NEVER ask for personal name, phone, or home address—only broad public area/ward if missing.
5. Output strictly valid JSON matching the schema without private chain-of-thought."""

_MERGE_SYSTEM_INSTRUCTION = """You are the Clarification Response Interpreter for MASTERmind AI.
Update structured grievance fields using ONLY new facts or explicit corrections from the citizen's clarification reply.

Rules:
1. NEVER invent, guess, or assume missing information. Leave fields null if the reply does not clearly supply them.
2. Preserve existing facts unless the citizen explicitly corrects a specific field.
3. If the citizen's reply for an asked field is vague or unhelpful (e.g., "somewhere", "nearby", "don't know", "ok"), mark `is_ambiguous=true` and list that field in `ambiguous_fields`.
4. Preserve `[REDACTED_*]` placeholders if present.
5. Output strictly valid JSON matching the schema."""


class GeminiClarificationQuestionsSchema(BaseModel):
    """Pydantic schema for LLM-generated clarification follow-up questions."""

    model_config = ConfigDict(extra="ignore")

    questions: list[str] = Field(min_length=1, max_length=2)

    @field_validator("questions", mode="before")
    @classmethod
    def _clean_questions(cls, value: Any) -> list[str]:
        if not isinstance(value, list):
            raise ValueError("questions must be a list")
        cleaned = [" ".join(str(q).split()).strip() for q in value if str(q).strip()]
        if not cleaned:
            raise ValueError("questions cannot be empty")
        return cleaned[:MAX_QUESTIONS_PER_TURN]


class GeminiClarificationMergeSchema(BaseModel):
    """Pydantic schema for extracting updates from a citizen's clarification response."""

    model_config = ConfigDict(extra="ignore")

    grievance_description: str | None = None
    issue_type: str | None = None
    location: str | None = None
    affected_area: str | None = None
    incident_date: str | None = None
    incident_time: str | None = None
    department_hint: str | None = None
    urgency: UrgencyLevel | None = None
    people_affected: str | None = None
    is_correction: bool = False
    is_ambiguous: bool = False
    ambiguous_fields: list[str] = Field(default_factory=list)
    confidence: float = Field(ge=0.0, le=1.0)

    @field_validator(
        "grievance_description",
        "issue_type",
        "location",
        "affected_area",
        "incident_date",
        "incident_time",
        "department_hint",
        "people_affected",
        mode="before",
    )
    @classmethod
    def _norm_opt(cls, value: Any) -> str | None:
        return _clean_optional_text(value)


class ClarificationResult(BaseModel):
    """Structured output returned by Conversational Clarification assessment or turn processing."""

    model_config = ConfigDict(extra="forbid")

    clarification_required: bool
    clarification_questions: list[str]
    clarification_complete: bool
    clarification_turn_count: int
    clarification_history: list[dict[str, Any]]
    essential_missing_fields: list[str]
    needs_human_assistance: bool
    protected_local_only: bool
    clarification_fallback_used: bool
    error_code: str | None = None


def identify_essential_missing_fields(state: IntakeState) -> list[str]:
    """Identify genuinely missing essential fields without demanding optional details."""
    missing: list[str] = []

    desc = _clean_optional_text(state.get("grievance_description") or state.get("description"))
    if not desc or len(desc) < 8:
        missing.append("grievance_description")

    issue_type = _clean_optional_text(state.get("issue_type"))
    dept_hint = _clean_optional_text(state.get("department_hint"))
    if not issue_type and not dept_hint:
        missing.append("issue_type")

    has_location = any(
        _clean_optional_text(state.get(key))
        for key in ("location", "affected_area", "broad_location_locality", "broad_location_taluka")
    )
    if not has_location:
        missing.append("location")

    incident_date = _clean_optional_text(state.get("incident_date"))
    if not incident_date:
        missing.append("incident_date")

    return missing


def _select_target_fields(
    essential_missing: list[str],
    history: list[dict[str, Any]],
    ambiguous_fields: list[str] | None = None,
) -> list[str]:
    """Prioritize unasked essential fields or newly ambiguous fields, capped at MAX_QUESTIONS_PER_TURN."""
    prioritized: list[str] = []
    for field_name in ambiguous_fields or []:
        if field_name in essential_missing and field_name not in prioritized:
            prioritized.append(field_name)

    previously_asked: set[str] = set()
    for entry in history:
        if entry.get("role") == "assistant":
            for f in entry.get("asked_fields") or []:
                previously_asked.add(str(f))

    # First ask fields not yet asked; then remaining essential missing fields if needed.
    for field_name in _ESSENTIAL_FIELD_ORDER:
        if field_name in essential_missing and field_name not in previously_asked and field_name not in prioritized:
            prioritized.append(field_name)
    for field_name in _ESSENTIAL_FIELD_ORDER:
        if field_name in essential_missing and field_name not in prioritized:
            prioritized.append(field_name)

    return prioritized[:MAX_QUESTIONS_PER_TURN]


def _build_template_questions(
    target_fields: list[str],
    *,
    language: SupportedLanguage,
    is_code_mixed: bool,
    identity_hiding: bool,
    ambiguous_fields: list[str] | None = None,
) -> list[str]:
    lang: SupportedLanguage = language if language in ("en", "mr", "hi") else "en"
    ambig_set = set(ambiguous_fields or [])
    base_map = _QUESTION_TEMPLATES.get((lang, is_code_mixed), _QUESTION_TEMPLATES[(lang, False)])
    targeted_map = _TARGETED_AMBIGUOUS_TEMPLATES.get(lang, _TARGETED_AMBIGUOUS_TEMPLATES["en"])

    questions: list[str] = []
    for field_name in target_fields[:MAX_QUESTIONS_PER_TURN]:
        template_key = "location_identity_safe" if (field_name == "location" and identity_hiding) else field_name
        if field_name in ambig_set:
            q = targeted_map.get(template_key) or targeted_map.get(field_name)
        else:
            q = base_map.get(template_key) or base_map.get(field_name)
        if q and q not in questions:
            questions.append(q)
    return questions


def _generate_questions(
    *,
    target_fields: list[str],
    state: IntakeState,
    ambiguous_fields: list[str] | None,
    allow_external: bool,
    app_settings: Settings,
    llm_client: GeminiStructuredClient | None,
) -> tuple[list[str], bool, str | None]:
    language: SupportedLanguage = state.get("detected_language") or state.get("language_hint") or "en"
    is_code_mixed = bool(state.get("is_code_mixed", False))
    identity_hiding = bool(state.get("identity_hiding", False))

    if not target_fields:
        return [], False, None

    fallback_questions = _build_template_questions(
        target_fields,
        language=language,
        is_code_mixed=is_code_mixed,
        identity_hiding=identity_hiding,
        ambiguous_fields=ambiguous_fields,
    )

    if not allow_external:
        return fallback_questions, True, "PROTECTED_LOCAL_CLARIFICATION"

    client = llm_client or GeminiStructuredClient(app_settings=app_settings)
    if not client.is_configured():
        return fallback_questions, True, None

    masked_summary = mask_text_for_external_llm(
        state.get("grievance_description") or state.get("normalised_text") or ""
    )[:200]
    prompt = (
        f"citizen_language: {language}\n"
        f"is_code_mixed: {is_code_mixed}\n"
        f"identity_hiding: {identity_hiding}\n"
        f"target_fields: {target_fields}\n"
        f"ambiguous_fields: {ambiguous_fields or []}\n"
        f"known_summary_masked: {masked_summary}"
    )

    try:
        llm_out = client.generate_structured(
            system_instruction=_QUESTIONS_SYSTEM_INSTRUCTION,
            prompt=prompt,
            response_schema=GeminiClarificationQuestionsSchema,
            allow_external=True,
            temperature=0.0,
        )
        return llm_out.questions[:MAX_QUESTIONS_PER_TURN], False, None
    except (GeminiUnavailableError, GeminiInvocationError, GeminiMalformedResponseError):
        return fallback_questions, True, "CLARIFICATION_QUESTION_FALLBACK"


def _is_ambiguous_reply(reply: str) -> bool:
    cleaned = " ".join(reply.lower().split()).strip(" .!?,।")
    if not cleaned or len(cleaned) < 2:
        return True
    if cleaned in _AMBIGUOUS_TOKENS:
        return True
    words = [w for w in re.split(r"[\s,!?.।]+", cleaned) if w]
    if words and all(w in _AMBIGUOUS_TOKENS for w in words):
        return True
    return False


def _looks_like_specific_date(reply: str) -> bool:
    if _is_ambiguous_reply(reply):
        return False
    return bool(
        re.search(
            r"(?:\d{4}-\d{2}-\d{2}|\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|\b(?:yesterday|today|monday|tuesday|wednesday|thursday|friday|saturday|sunday|last\s+week|\d+\s*(?:day|days|week|weeks|month|months|hours?)|(?:jan|january|feb|february|mar|march|apr|april|may|jun|june|jul|july|aug|august|sep|september|oct|october|nov|november|dec|december))\b|काल|आज|कल|परसों|\d+\s*(?:दिनों|दिन|दिवसां|दिवस|आठवडे))",
            reply,
            re.IGNORECASE,
        )
    )


def _looks_like_specific_location(reply: str) -> bool:
    if _is_ambiguous_reply(reply):
        return False
    return bool(
        re.search(
            r"\b(?:road|street|lane|nagar|colony|sector|ward|block|chowk|market|station|school|hospital|temple|bridge|phase|zone|taluka|area|locality|village|prabhag|plot|flat|building|near)\b",
            reply,
            re.IGNORECASE,
        )
        or any(
            tok in reply
            for tok in ("प्रभाग", "सेक्टर", "रोड", "रस्ता", "नगर", "कॉलोनी", "वार्ड", "सड़क", "चौक", "गल्ली", "मोहल्ला", "इलाका")
        )
    )


def _merge_clarification_updates(
    state: IntakeState,
    *,
    grievance_description: str | None = None,
    issue_type: str | None = None,
    location: str | None = None,
    affected_area: str | None = None,
    incident_date: str | None = None,
    incident_time: str | None = None,
    department_hint: str | None = None,
    urgency: UrgencyLevel | None = None,
    people_affected: str | None = None,
    is_correction: bool = False,
) -> dict[str, Any]:
    """Merge non-null updates into extracted state fields, preserving prior fields unless explicitly corrected."""
    updates: dict[str, Any] = {}

    def _apply(field: str, new_val: str | None, *, mirror_field: str | None = None) -> None:
        if not new_val:
            return
        existing = _clean_optional_text(state.get(field))
        if existing is None or is_correction:
            updates[field] = new_val
            if mirror_field:
                updates[mirror_field] = new_val

    # Grievance description: extend or replace on explicit correction without losing original context
    if grievance_description:
        existing_desc = _clean_optional_text(state.get("grievance_description") or state.get("description"))
        if not existing_desc or len(existing_desc) < 8 or is_correction:
            updates["grievance_description"] = grievance_description
            updates["description"] = grievance_description
        elif grievance_description.lower() not in existing_desc.lower():
            merged_desc = f"{existing_desc} Additional clarification: {grievance_description}"
            updates["grievance_description"] = merged_desc
            updates["description"] = merged_desc

    _apply("issue_type", issue_type)
    _apply("department_hint", department_hint)
    _apply("location", location, mirror_field="broad_location_locality")
    _apply("affected_area", affected_area)
    if location and not _clean_optional_text(state.get("affected_area")) and "affected_area" not in updates:
        updates["affected_area"] = location
    if updates.get("location") and not updates.get("broad_location_locality"):
        updates["broad_location_locality"] = str(updates["location"])[:120]
    _apply("incident_date", incident_date)
    _apply("incident_time", incident_time)
    _apply("people_affected", people_affected)

    if urgency is not None and (is_correction or not state.get("urgency")):
        updates["urgency"] = urgency

    return updates


def assess_clarification_need(
    state: IntakeState,
    *,
    app_settings: Settings = settings,
    llm_client: GeminiStructuredClient | None = None,
) -> tuple[ClarificationResult, dict[str, Any]]:
    """Evaluate extraction completeness on IntakeState and prepare concise follow-ups if needed."""
    history = [dict(item) for item in (state.get("clarification_history") or [])]
    turn_count = int(state.get("clarification_turn_count", state.get("clarification_round", 0)))
    max_rounds = int(state.get("max_clarification_rounds", DEFAULT_MAX_CLARIFICATION_ROUNDS))

    sensitive, identity_hiding = detect_protected_complaint_flags(
        f"{state.get('original_text', '')} {state.get('normalised_text', '')}",
        existing_sensitive=bool(state.get("sensitive", False)),
        existing_identity_hiding=bool(state.get("identity_hiding", False)),
    )
    allow_external = not (sensitive or identity_hiding)

    essential_missing = identify_essential_missing_fields(state)

    if not essential_missing:
        res = ClarificationResult(
            clarification_required=False,
            clarification_questions=[],
            clarification_complete=True,
            clarification_turn_count=turn_count,
            clarification_history=history,
            essential_missing_fields=[],
            needs_human_assistance=False,
            protected_local_only=not allow_external,
            clarification_fallback_used=False,
            error_code=None,
        )
        return res, _build_state_update(state, res, status_override="CLARIFICATION_COMPLETE")

    if turn_count >= max_rounds:
        reason_codes = list(state.get("policy_reason_codes") or [])
        if "MAX_CLARIFICATION_ROUNDS_REACHED" not in reason_codes:
            reason_codes.append("MAX_CLARIFICATION_ROUNDS_REACHED")
        res = ClarificationResult(
            clarification_required=False,
            clarification_questions=[],
            clarification_complete=True,
            clarification_turn_count=turn_count,
            clarification_history=history,
            essential_missing_fields=essential_missing,
            needs_human_assistance=True,
            protected_local_only=not allow_external,
            clarification_fallback_used=True,
            error_code="MAX_CLARIFICATION_ROUNDS_REACHED",
        )
        update = _build_state_update(
            state,
            res,
            status_override="HUMAN_ASSISTANCE_REQUIRED",
            reason_codes_override=reason_codes,
        )
        return res, update

    target_fields = _select_target_fields(essential_missing, history)
    questions, fallback_used, error_code = _generate_questions(
        target_fields=target_fields,
        state=state,
        ambiguous_fields=None,
        allow_external=allow_external,
        app_settings=app_settings,
        llm_client=llm_client,
    )
    history.append(
        {
            "role": "assistant",
            "turn": turn_count,
            "asked_fields": target_fields,
            "questions": questions,
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }
    )

    res = ClarificationResult(
        clarification_required=True,
        clarification_questions=questions,
        clarification_complete=False,
        clarification_turn_count=turn_count,
        clarification_history=history,
        essential_missing_fields=essential_missing,
        needs_human_assistance=False,
        protected_local_only=not allow_external,
        clarification_fallback_used=fallback_used,
        error_code=error_code,
    )
    return res, _build_state_update(state, res, status_override="CLARIFICATION_REQUIRED")


def process_clarification_response(
    state: IntakeState,
    citizen_response: str,
    *,
    app_settings: Settings = settings,
    llm_client: GeminiStructuredClient | None = None,
) -> tuple[ClarificationResult, dict[str, Any]]:
    """Process a citizen clarification reply, preserve prior facts, and handle ambiguity or max rounds."""
    reply_clean = " ".join((citizen_response or "").split()).strip()
    history = [dict(item) for item in (state.get("clarification_history") or [])]
    prev_turn = int(state.get("clarification_turn_count", state.get("clarification_round", 0)))
    max_rounds = int(state.get("max_clarification_rounds", DEFAULT_MAX_CLARIFICATION_ROUNDS))
    new_turn = prev_turn + 1

    sensitive, identity_hiding = detect_protected_complaint_flags(
        f"{state.get('original_text', '')} {state.get('normalised_text', '')} {reply_clean}",
        existing_sensitive=bool(state.get("sensitive", False)),
        existing_identity_hiding=bool(state.get("identity_hiding", False)),
    )
    allow_external = not (sensitive or identity_hiding)

    # Identify which fields were asked in the previous assistant turn
    asked_fields: list[str] = []
    for entry in reversed(history):
        if entry.get("role") == "assistant":
            asked_fields = [str(f) for f in (entry.get("asked_fields") or [])]
            break
    if not asked_fields:
        asked_fields = identify_essential_missing_fields(state)[:MAX_QUESTIONS_PER_TURN]

    is_correction = any(hint in reply_clean.lower() for hint in _CORRECTION_HINTS)
    ambiguous_fields: list[str] = []
    merged_updates: dict[str, Any] = {}
    fallback_used = False
    error_code: str | None = None

    if not reply_clean or _is_ambiguous_reply(reply_clean):
        ambiguous_fields = list(asked_fields)
    else:
        client = llm_client or GeminiStructuredClient(app_settings=app_settings)
        used_gemini = False
        if allow_external and client.is_configured():
            masked_reply = mask_text_for_external_llm(reply_clean)
            masked_existing = mask_text_for_external_llm(
                state.get("grievance_description") or state.get("normalised_text") or ""
            )[:240]
            prompt = (
                f"asked_fields: {asked_fields}\n"
                f"existing_summary_masked: {masked_existing}\n"
                f"existing_location: {state.get('location')}\n"
                f"existing_incident_date: {state.get('incident_date')}\n"
                f"existing_issue_type: {state.get('issue_type')}\n"
                f"citizen_clarification_masked: {masked_reply}"
            )
            try:
                llm_merge = client.generate_structured(
                    system_instruction=_MERGE_SYSTEM_INSTRUCTION,
                    prompt=prompt,
                    response_schema=GeminiClarificationMergeSchema,
                    allow_external=True,
                    temperature=0.0,
                )
                used_gemini = True
                if llm_merge.is_ambiguous:
                    ambiguous_fields = [f for f in llm_merge.ambiguous_fields if f] or list(asked_fields)
                merged_updates = _merge_clarification_updates(
                    state,
                    grievance_description=llm_merge.grievance_description,
                    issue_type=llm_merge.issue_type,
                    location=llm_merge.location,
                    affected_area=llm_merge.affected_area,
                    incident_date=llm_merge.incident_date,
                    incident_time=llm_merge.incident_time,
                    department_hint=llm_merge.department_hint,
                    urgency=llm_merge.urgency,
                    people_affected=llm_merge.people_affected,
                    is_correction=bool(llm_merge.is_correction or is_correction),
                )
            except (GeminiUnavailableError, GeminiInvocationError, GeminiMalformedResponseError):
                fallback_used = True
                error_code = "CLARIFICATION_MERGE_FALLBACK"

        if not used_gemini:
            fallback_used = True
            if not allow_external and not error_code:
                error_code = "PROTECTED_LOCAL_CLARIFICATION"
            extracted = extract_grievance_information(
                original_text=reply_clean,
                normalised_text=reply_clean,
                detected_language=state.get("detected_language") or state.get("language_hint") or "en",
                language_hint=state.get("language_hint", "en"),
                existing_sensitive=sensitive,
                existing_identity_hiding=identity_hiding,
                app_settings=app_settings,
                llm_client=None,  # Force deterministic extraction locally
            )

            ctx_location = extracted.location
            if (
                "location" in asked_fields
                and _looks_like_specific_location(reply_clean)
                and not _looks_like_specific_date(reply_clean)
                and len(reply_clean) <= 80
            ):
                ctx_location = _clean_optional_text(reply_clean)

            ctx_date = extracted.incident_date
            if not ctx_date and "incident_date" in asked_fields and _looks_like_specific_date(reply_clean):
                ctx_date = _clean_optional_text(reply_clean)

            ctx_issue = extracted.issue_type
            ctx_dept = extracted.department_hint
            ctx_desc = None
            if "grievance_description" in asked_fields and not _is_ambiguous_reply(reply_clean) and len(reply_clean) >= 8:
                ctx_desc = _clean_optional_text(reply_clean)

            merged_updates = _merge_clarification_updates(
                state,
                grievance_description=ctx_desc,
                issue_type=ctx_issue,
                location=ctx_location,
                affected_area=extracted.affected_area or ctx_location,
                incident_date=ctx_date,
                incident_time=extracted.incident_time,
                department_hint=ctx_dept,
                urgency=extracted.urgency,
                people_affected=extracted.people_affected,
                is_correction=is_correction,
            )

            # Flag specific asked fields that remained unresolved as ambiguous
            for asked in asked_fields:
                if asked == "location" and not (
                    merged_updates.get("location") or _clean_optional_text(state.get("location"))
                ):
                    ambiguous_fields.append("location")
                elif asked == "incident_date" and not (
                    merged_updates.get("incident_date") or _clean_optional_text(state.get("incident_date"))
                ):
                    ambiguous_fields.append("incident_date")
                elif asked == "issue_type" and not (
                    merged_updates.get("issue_type")
                    or merged_updates.get("department_hint")
                    or _clean_optional_text(state.get("issue_type"))
                ):
                    ambiguous_fields.append("issue_type")
                elif asked == "grievance_description" and not (
                    merged_updates.get("grievance_description")
                    or len(_clean_optional_text(state.get("grievance_description")) or "") >= 8
                ):
                    ambiguous_fields.append("grievance_description")

    # Build projected updated state without touching original_text
    projected_state: IntakeState = dict(state)  # type: ignore[assignment]
    projected_state.update(merged_updates)  # type: ignore[typeddict-item]
    if sensitive:
        projected_state["sensitive"] = True
    if identity_hiding:
        projected_state["identity_hiding"] = True

    recomputed_missing = _compute_missing_information(
        grievance_description=_clean_optional_text(projected_state.get("grievance_description")),
        location=_clean_optional_text(projected_state.get("location")),
        affected_area=_clean_optional_text(projected_state.get("affected_area")),
        incident_date=_clean_optional_text(projected_state.get("incident_date")),
        incident_time=_clean_optional_text(projected_state.get("incident_time")),
        urgency=projected_state.get("urgency"),
        people_affected=_clean_optional_text(projected_state.get("people_affected")),
        available_evidence=list(projected_state.get("available_evidence") or []),
    )

    resolved_fields = sorted(merged_updates.keys())
    history.append(
        {
            "role": "citizen",
            "turn": new_turn,
            "reply_redacted": mask_pii_text(
                reply_clean,
                sensitive=sensitive,
                identity_hiding=identity_hiding,
            )[:240],
            "resolved_fields": resolved_fields,
            "ambiguous_fields": ambiguous_fields,
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }
    )

    essential_missing = identify_essential_missing_fields(projected_state)

    if not essential_missing:
        res = ClarificationResult(
            clarification_required=False,
            clarification_questions=[],
            clarification_complete=True,
            clarification_turn_count=new_turn,
            clarification_history=history,
            essential_missing_fields=[],
            needs_human_assistance=False,
            protected_local_only=not allow_external,
            clarification_fallback_used=fallback_used,
            error_code=error_code,
        )
        update = _build_state_update(
            projected_state,
            res,
            status_override="CLARIFICATION_COMPLETE",
            extra_updates={
                **merged_updates,
                "missing_information": recomputed_missing,
                "missing_fields": recomputed_missing,
                "sensitive": sensitive,
                "identity_hiding": identity_hiding,
            },
        )
        return res, update

    if new_turn >= max_rounds:
        reason_codes = list(state.get("policy_reason_codes") or [])
        if "MAX_CLARIFICATION_ROUNDS_REACHED" not in reason_codes:
            reason_codes.append("MAX_CLARIFICATION_ROUNDS_REACHED")
        res = ClarificationResult(
            clarification_required=False,
            clarification_questions=[],
            clarification_complete=True,
            clarification_turn_count=new_turn,
            clarification_history=history,
            essential_missing_fields=essential_missing,
            needs_human_assistance=True,
            protected_local_only=not allow_external,
            clarification_fallback_used=True,
            error_code="MAX_CLARIFICATION_ROUNDS_REACHED",
        )
        update = _build_state_update(
            projected_state,
            res,
            status_override="HUMAN_ASSISTANCE_REQUIRED",
            reason_codes_override=reason_codes,
            extra_updates={
                **merged_updates,
                "missing_information": recomputed_missing,
                "missing_fields": recomputed_missing,
                "sensitive": sensitive,
                "identity_hiding": identity_hiding,
            },
        )
        return res, update

    target_fields = _select_target_fields(essential_missing, history, ambiguous_fields=ambiguous_fields)
    questions, q_fallback, q_err = _generate_questions(
        target_fields=target_fields,
        state=projected_state,
        ambiguous_fields=ambiguous_fields,
        allow_external=allow_external,
        app_settings=app_settings,
        llm_client=llm_client,
    )
    history.append(
        {
            "role": "assistant",
            "turn": new_turn,
            "asked_fields": target_fields,
            "questions": questions,
            "targeted_for_ambiguity": bool(ambiguous_fields),
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }
    )

    res = ClarificationResult(
        clarification_required=True,
        clarification_questions=questions,
        clarification_complete=False,
        clarification_turn_count=new_turn,
        clarification_history=history,
        essential_missing_fields=essential_missing,
        needs_human_assistance=False,
        protected_local_only=not allow_external,
        clarification_fallback_used=fallback_used or q_fallback,
        error_code=error_code or q_err,
    )
    update = _build_state_update(
        projected_state,
        res,
        status_override="CLARIFICATION_REQUIRED",
        extra_updates={
            **merged_updates,
            "missing_information": recomputed_missing,
            "missing_fields": recomputed_missing,
            "sensitive": sensitive,
            "identity_hiding": identity_hiding,
        },
    )
    return res, update


def _build_state_update(
    state: IntakeState,
    res: ClarificationResult,
    *,
    status_override: str,
    reason_codes_override: list[str] | None = None,
    extra_updates: dict[str, Any] | None = None,
) -> dict[str, Any]:
    update: dict[str, Any] = dict(extra_updates or {})
    # Never overwrite original_text or transcript
    update.pop("original_text", None)
    update.pop("transcript", None)

    update.update(
        {
            "clarification_required": res.clarification_required,
            "clarification_questions": res.clarification_questions,
            "follow_up_questions": res.clarification_questions,
            "clarification_history": res.clarification_history,
            "clarification_complete": res.clarification_complete,
            "clarification_turn_count": res.clarification_turn_count,
            "clarification_round": res.clarification_turn_count,
            "status": status_override,
            "error_code": res.error_code,
        }
    )
    if reason_codes_override is not None:
        update["policy_reason_codes"] = reason_codes_override
    if res.protected_local_only:
        update["external_tracing_enabled"] = False
        update["redacted_preview"] = "[REDACTED_PROTECTED_CASE]"
    return update


def clarification_node(
    state: IntakeState,
    config: RunnableConfig | None = None,
) -> dict[str, Any]:
    """LangGraph node for Conversational Clarification.

    Supports both initial completeness assessment and applying a citizen response via
    `config['configurable']['citizen_response']`, while preserving original_text untouched.
    """
    started = time.perf_counter()
    configurable = (config or {}).get("configurable", {})
    llm_client = configurable.get("llm_client")
    app_settings = configurable.get("app_settings") or settings
    citizen_response = configurable.get("citizen_response")

    if citizen_response is not None:
        res, update = process_clarification_response(
            state,
            str(citizen_response),
            app_settings=app_settings,
            llm_client=llm_client,
        )
    else:
        res, update = assess_clarification_need(
            state,
            app_settings=app_settings,
            llm_client=llm_client,
        )

    duration_ms = int((time.perf_counter() - started) * 1000)
    trace_entry = WorkflowStepTraceEntry(
        node_name="intake",
        status="human_gate" if res.needs_human_assistance else "completed",
        summary=(
            f"Clarification turn={res.clarification_turn_count}, "
            f"required={res.clarification_required}, "
            f"complete={res.clarification_complete}, "
            f"questions={len(res.clarification_questions)}, "
            f"human_assistance={res.needs_human_assistance}."
        ),
        confidence=None,
        duration_ms=duration_ms,
        timestamp=datetime.now(timezone.utc).isoformat(),
    ).model_dump()

    update["workflow_trace"] = [trace_entry]
    return update
