from datetime import datetime, timezone
import re
import time
from typing import Any

from langchain_core.runnables import RunnableConfig
from pydantic import BaseModel, ConfigDict, Field, field_validator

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
    understand_complaint_language,
)
from app.core.config import Settings, settings
from app.services.llm_client import (
    GeminiInvocationError,
    GeminiMalformedResponseError,
    GeminiStructuredClient,
    GeminiUnavailableError,
)

_PLACEHOLDER_STRINGS = frozenset(
    {
        "",
        "na",
        "n/a",
        "none",
        "null",
        "nil",
        "unknown",
        "not mentioned",
        "not specified",
        "not provided",
        "not available",
        "unavailable",
        "unspecified",
    }
)

_CORE_MISSING_FIELDS: tuple[str, ...] = (
    "location",
    "affected_area",
    "incident_date",
    "incident_time",
    "people_affected",
    "available_evidence",
    "urgency",
)

_LOCATION_PATTERNS: tuple[re.Pattern[str], ...] = (
    re.compile(
        r"\b(?:Ward|Sector|Block|Phase|Zone|Prabhag)\s+[A-Za-z0-9-]+\b",
        re.IGNORECASE,
    ),
    re.compile(
        r"(?:प्रभाग|वॉर्ड|सेक्टर|ब्लॉक)\s*(?:क्र\.?\s*)?[0-9A-Za-z\u0900-\u097F-]+",
        re.IGNORECASE,
    ),
    re.compile(
        r"\b[A-Z][A-Za-z0-9-]*(?:\s+[A-Z][A-Za-z0-9-]*){0,2}\s+"
        r"(?:Road|Street|Lane|Nagar|Colony|Society|Chowk|Bridge|Market|Taluka|Area|Locality|Village)\b"
    ),
    re.compile(
        r"\bnear\s+([A-Za-z0-9][A-Za-z0-9\s-]{2,35}?)(?=\s+(?:since|for|from|in|at|on|has|have|is|are|was|were)\b|[.,;!?]|$)",
        re.IGNORECASE,
    ),
    re.compile(
        r"([A-Za-z\u0900-\u097F0-9-]{2,25})\s+(?:रस्त्यावर|रोड|नगर|परिसरात|चौकात|मोहल्ले|मुहल्ले|इलाके|कॉलोनी|गल्लीत)",
        re.IGNORECASE,
    ),
)

_TALUKA_PATTERN = re.compile(
    r"\b(?:Taluka|Tehsil|तालुका|तहसील)\s*[:\-]?\s*([A-Za-z\u0900-\u097F-]+)",
    re.IGNORECASE,
)

_DATE_PATTERNS: tuple[re.Pattern[str], ...] = (
    re.compile(r"\b\d{4}-\d{2}-\d{2}\b"),
    re.compile(r"\b\d{1,2}[/-]\d{1,2}[/-]\d{2,4}\b"),
    re.compile(
        r"\b(?:since\s+\d+\s+(?:days?|weeks?|months?|hours?)|"
        r"for\s+\d+\s+(?:days?|weeks?|months?|hours?)|"
        r"since\s+yesterday|yesterday|today|last\s+week|this\s+morning)\b",
        re.IGNORECASE,
    ),
    re.compile(
        r"(?:\d+\s*(?:days?|दिनों|दिवसां)(?:\s*(?:से|पासून|pasun|se))?|"
        r"कालपासून|काल|आज|कल\s*से|कल|आज\s*से|तीन\s+दिवसांपासून|पांच\s+दिनों\s+से|दो\s+दिन\s+से)",
        re.IGNORECASE,
    ),
)

_TIME_PATTERNS: tuple[re.Pattern[str], ...] = (
    re.compile(r"\b\d{1,2}(?::\d{2})?\s*(?:AM|PM|am|pm)\b"),
    re.compile(
        r"\b(?:this\s+morning|yesterday\s+morning|morning|afternoon|evening|night|midnight|रात|सुबह|सकाळी|दुपारी|रात्री|संध्याकाळी)\b",
        re.IGNORECASE,
    ),
)

_PEOPLE_PATTERNS: tuple[re.Pattern[str], ...] = (
    re.compile(
        r"\b\d+\s+(?:families|households|residents|citizens|students|patients|people|shops|homes|houses)\b",
        re.IGNORECASE,
    ),
    re.compile(
        r"\b(?:entire\s+(?:ward|street|colony|area|village|sector|building)|"
        r"multiple\s+(?:families|households|residents)|several\s+(?:households|families|residents))\b",
        re.IGNORECASE,
    ),
    re.compile(
        r"(?:\d+\s*(?:कुटुंबे|परिवार|लोक|लोग|घरे|घर)|संपूर्ण\s+प्रभाग|पूरा\s+मोहल्ला|कई\s+परिवार)",
        re.IGNORECASE,
    ),
)

_EVIDENCE_MARKERS: tuple[tuple[str, str], ...] = (
    ("photo", "photograph referenced"),
    ("picture", "photograph referenced"),
    ("image", "image referenced"),
    ("फोटो", "photograph referenced"),
    ("video", "video referenced"),
    ("व्हिडिओ", "video referenced"),
    ("वीडियो", "video referenced"),
    ("receipt", "receipt referenced"),
    ("पावती", "receipt referenced"),
    ("रसीद", "receipt referenced"),
    ("bill", "bill/document referenced"),
    ("application", "prior application referenced"),
    ("complaint number", "prior complaint reference mentioned"),
    ("तक्रार क्रमांक", "prior complaint reference mentioned"),
    ("recording", "audio/media recording referenced"),
)

_HIGH_URGENCY_MARKERS = frozenset(
    {
        "urgent",
        "urgently",
        "emergency",
        "immediately",
        "critical",
        "hazard",
        "live wire",
        "sparking",
        "overflow",
        "hospital",
        "school",
        "danger",
        "तातडीने",
        "तत्काळ",
        "शीघ्र",
        "तुरंत",
        "आपात",
        "धोका",
        "खतरा",
        "jaldi",
        "tatadine",
    }
)

_LOW_URGENCY_MARKERS = frozenset(
    {
        "minor",
        "whenever possible",
        "routine",
        "suggestion",
        "low priority",
        "किरकोळ",
        "मामूली",
    }
)

_MEDIUM_DURATION_MARKERS = frozenset(
    {
        "days",
        "week",
        "stopped",
        "broken",
        "damaged",
        "not working",
        "बंद",
        "खराब",
        "बदबू",
        "दिवसांपासून",
        "दिनों",
        "band",
        "kharab",
    }
)

_ISSUE_DOMAIN_RULES: tuple[tuple[str, str, tuple[tuple[str, int], ...]], ...] = (
    (
        "drainage_sewer_overflow",
        "Drainage & Sewerage",
        (
            ("सांडपाणी", 3),
            ("गटार", 3),
            ("सीवर", 3),
            ("नाली", 2),
            ("sewage", 3),
            ("drainage", 3),
            ("sewer", 3),
            ("drain", 2),
            ("gutter", 2),
            ("overflow", 1),
            ("gatar", 3),
            ("naali", 2),
        ),
    ),
    (
        "sanitation_garbage",
        "Sanitation & Solid Waste",
        (
            ("कचरा", 3),
            ("कूड़ा", 3),
            ("garbage", 3),
            ("waste", 2),
            ("trash", 2),
            ("sanitation", 2),
            ("kachra", 3),
            ("kuda", 3),
            ("बदबू", 1),
        ),
    ),
    (
        "water_supply_or_leakage",
        "Water Supply",
        (
            ("पाणीपुरवठा", 3),
            ("पानी की सप्लाई", 3),
            ("water supply", 3),
            ("pipeline", 3),
            ("पाणी", 2),
            ("पानी", 2),
            ("water", 2),
            ("pipe", 2),
            ("गळती", 2),
            ("लिकेज", 2),
            ("leakage", 2),
            ("leak", 2),
            ("paani", 2),
            ("pani", 2),
        ),
    ),
    (
        "electricity_or_streetlight",
        "Electricity / Street Lighting",
        (
            ("streetlight", 3),
            ("street light", 3),
            ("electricity", 3),
            ("transformer", 3),
            ("ट्रान्सफॉर्मर", 3),
            ("वीज", 2),
            ("बिजली", 2),
            ("power", 2),
            ("wire", 2),
            ("bijli", 2),
            ("vij", 2),
        ),
    ),
    (
        "road_damage_potholes",
        "Public Works / Roads",
        (
            ("pothole", 3),
            ("potholes", 3),
            ("खड्डे", 3),
            ("गड्ढे", 3),
            ("khadde", 3),
            ("gaddhe", 3),
            ("footpath", 2),
            ("रस्ता", 2),
            ("रस्ते", 2),
            ("सड़क", 2),
            ("rasta", 2),
            ("sadak", 2),
            ("road", 1),
        ),
    ),
)


def _classify_issue_domain(lowered_text: str) -> tuple[str | None, str | None]:
    best_score = 0
    best_pair: tuple[str | None, str | None] = (None, None)
    for domain_issue, dept_hint, weighted_markers in _ISSUE_DOMAIN_RULES:
        score = 0
        for marker, weight in weighted_markers:
            pattern = rf"(?<![\w\u0900-\u097F]){re.escape(marker)}(?![\w\u0900-\u097F])"
            if re.search(pattern, lowered_text):
                score += weight
        if score > best_score:
            best_score = score
            best_pair = (domain_issue, dept_hint)
    return best_pair

_SYSTEM_INSTRUCTION = """You are the Grievance Information Extraction Agent for MASTERmind AI.
Extract factual structured fields from the citizen grievance complaint provided below.

Strict rules:
1. Extract ONLY facts explicitly stated or strongly implied in the complaint text.
2. NEVER invent, guess, or infer missing locations, dates, times, affected people, department names, or evidence. Return null for any unavailable field.
3. Keep `grievance_description` concise, factual, and in clear English while preserving any `[REDACTED_*]` placeholders.
4. `department_hint` must be a plain-language service area hint only if clearly indicated (e.g., "Water Supply", "Roads"); otherwise return null. Never invent official department codes.
5. `missing_information` must list key factual fields absent from the complaint (choose from: location, affected_area, incident_date, incident_time, people_affected, available_evidence, urgency).
6. Output strictly valid JSON matching the schema without private chain-of-thought."""


def _clean_optional_text(value: Any) -> str | None:
    if value is None:
        return None
    if isinstance(value, (int, float)) and not isinstance(value, bool):
        text = str(value).strip()
    elif isinstance(value, str):
        text = " ".join(value.split()).strip()
    else:
        return None

    if not text or text.lower() in _PLACEHOLDER_STRINGS:
        return None
    return mask_pii_text(text, sensitive=False, identity_hiding=False)


class GeminiExtractionSchema(BaseModel):
    """Strict Pydantic schema enforced on Gemini information extraction outputs."""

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
    available_evidence: list[str] = Field(default_factory=list)
    missing_information: list[str] = Field(default_factory=list)
    extraction_confidence: float = Field(ge=0.0, le=1.0)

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
    def _normalize_optional_strings(cls, value: Any) -> str | None:
        return _clean_optional_text(value)

    @field_validator("available_evidence", "missing_information", mode="before")
    @classmethod
    def _normalize_string_lists(cls, value: Any) -> list[str]:
        if value is None:
            return []
        if not isinstance(value, list):
            raise ValueError("Expected list of strings.")
        cleaned: list[str] = []
        for item in value:
            norm = _clean_optional_text(item)
            if norm and norm not in cleaned:
                cleaned.append(norm)
        return cleaned


class GrievanceExtractionResult(BaseModel):
    """Validated structured extraction output returned by the Extraction Agent."""

    model_config = ConfigDict(extra="forbid")

    original_text: str
    grievance_description: str | None = None
    issue_type: str | None = None
    location: str | None = None
    affected_area: str | None = None
    incident_date: str | None = None
    incident_time: str | None = None
    department_hint: str | None = None
    urgency: UrgencyLevel | None = None
    people_affected: str | None = None
    available_evidence: list[str] = Field(default_factory=list)
    missing_information: list[str] = Field(default_factory=list)
    extraction_confidence: float = Field(ge=0.0, le=1.0)
    extraction_fallback_used: bool
    protected_local_only: bool
    sensitive: bool
    identity_hiding: bool
    broad_location_taluka: str = ""
    broad_location_locality: str = ""
    redacted_preview: str = ""
    error_code: str | None = None


def _compute_missing_information(
    *,
    grievance_description: str | None,
    location: str | None,
    affected_area: str | None,
    incident_date: str | None,
    incident_time: str | None,
    urgency: UrgencyLevel | None,
    people_affected: str | None,
    available_evidence: list[str],
    extra_missing: list[str] | None = None,
) -> list[str]:
    values: dict[str, Any] = {
        "grievance_description": grievance_description,
        "location": location,
        "affected_area": affected_area,
        "incident_date": incident_date,
        "incident_time": incident_time,
        "urgency": urgency,
        "people_affected": people_affected,
        "available_evidence": available_evidence,
    }
    missing: list[str] = []
    if not grievance_description:
        missing.append("grievance_description")
    for field_name in _CORE_MISSING_FIELDS:
        val = values.get(field_name)
        if val is None or val == [] or val == "":
            missing.append(field_name)

    for item in extra_missing or []:
        norm = item.strip().lower().replace(" ", "_")
        # Avoid falsely listing a field as missing if it was actually extracted.
        if norm in values and values[norm]:
            continue
        if norm and norm not in missing:
            missing.append(norm)
    return missing


def _extract_first_match(patterns: tuple[re.Pattern[str], ...], text: str) -> str | None:
    for pattern in patterns:
        match = pattern.search(text)
        if match:
            candidate = match.group(1) if match.lastindex else match.group(0)
            cleaned = _clean_optional_text(candidate)
            if cleaned:
                return cleaned
    return None


def _extract_taluka_and_locality(location: str | None, affected_area: str | None, text: str) -> tuple[str, str]:
    taluka = ""
    taluka_match = _TALUKA_PATTERN.search(text)
    if taluka_match:
        taluka = _clean_optional_text(taluka_match.group(1)) or ""
    locality = location or affected_area or ""
    return taluka[:80], locality[:120]


def _deterministic_extract(
    *,
    original_text: str,
    analysis_text: str,
    sensitive: bool,
    identity_hiding: bool,
    protected_local_only: bool,
    error_code: str,
) -> GrievanceExtractionResult:
    """Deterministic multilingual extraction fallback that never fabricates unavailable details."""
    combined_for_matching = f"{analysis_text} {original_text}".strip()
    lowered = combined_for_matching.lower()

    # Description: clean normalized text without leaving PII tokens exposed.
    cleaned_desc = analysis_text
    prefix = "[Partial normalization - human review recommended] "
    if cleaned_desc.startswith(prefix):
        cleaned_desc = cleaned_desc[len(prefix) :].strip()
    grievance_description = _clean_optional_text(cleaned_desc) or _clean_optional_text(original_text)

    issue_type: str | None = None
    department_hint: str | None = None
    if sensitive or identity_hiding:
        issue_type = "protected_sensitive_complaint"
        department_hint = None
    else:
        issue_type, department_hint = _classify_issue_domain(lowered)

    location = _extract_first_match(_LOCATION_PATTERNS, combined_for_matching)
    affected_area = location
    incident_date = _extract_first_match(_DATE_PATTERNS, combined_for_matching)
    incident_time = _extract_first_match(_TIME_PATTERNS, combined_for_matching)
    people_affected = _extract_first_match(_PEOPLE_PATTERNS, combined_for_matching)

    available_evidence: list[str] = []
    for marker, label in _EVIDENCE_MARKERS:
        if marker in lowered and label not in available_evidence:
            available_evidence.append(label)

    urgency: UrgencyLevel | None = None
    if sensitive or identity_hiding or any(marker in lowered for marker in _HIGH_URGENCY_MARKERS):
        urgency = "high"
    elif any(marker in lowered for marker in _LOW_URGENCY_MARKERS):
        urgency = "low"
    elif any(marker in lowered for marker in _MEDIUM_DURATION_MARKERS):
        urgency = "medium"

    missing_information = _compute_missing_information(
        grievance_description=grievance_description,
        location=location,
        affected_area=affected_area,
        incident_date=incident_date,
        incident_time=incident_time,
        urgency=urgency,
        people_affected=people_affected,
        available_evidence=available_evidence,
    )

    populated_count = sum(
        1
        for val in (issue_type, location, incident_date, urgency, people_affected)
        if val is not None
    )
    confidence = round(min(0.45 + populated_count * 0.05, 0.70), 4)
    taluka, locality = _extract_taluka_and_locality(location, affected_area, combined_for_matching)

    if identity_hiding:
        locality = "Protected (Identity Masked)"

    redacted_preview = mask_pii_text(
        grievance_description or original_text,
        sensitive=sensitive,
        identity_hiding=identity_hiding,
    )[:240]

    return GrievanceExtractionResult(
        original_text=original_text,
        grievance_description=grievance_description,
        issue_type=issue_type,
        location=location,
        affected_area=affected_area,
        incident_date=incident_date,
        incident_time=incident_time,
        department_hint=department_hint,
        urgency=urgency,
        people_affected=people_affected,
        available_evidence=available_evidence,
        missing_information=missing_information,
        extraction_confidence=confidence,
        extraction_fallback_used=True,
        protected_local_only=protected_local_only,
        sensitive=sensitive,
        identity_hiding=identity_hiding,
        broad_location_taluka=taluka,
        broad_location_locality=locality,
        redacted_preview=redacted_preview,
        error_code=error_code,
    )


def extract_grievance_information(
    *,
    original_text: str,
    normalised_text: str = "",
    transcript: str | None = None,
    detected_language: SupportedLanguage | None = None,
    language_hint: SupportedLanguage = "en",
    existing_sensitive: bool = False,
    existing_identity_hiding: bool = False,
    app_settings: Settings = settings,
    llm_client: GeminiStructuredClient | None = None,
) -> GrievanceExtractionResult:
    """Extract structured grievance details while protecting PII and preserving original text."""
    raw_source = (transcript if transcript and transcript.strip() else original_text).strip()
    if not raw_source:
        raise ValueError("Complaint text cannot be empty for information extraction.")

    effective_normalised = normalised_text.strip()
    effective_lang = detected_language or language_hint

    if not effective_normalised:
        lang_result = understand_complaint_language(
            original_text=original_text,
            transcript=transcript,
            language_hint=language_hint,
            existing_sensitive=existing_sensitive,
            existing_identity_hiding=existing_identity_hiding,
            app_settings=app_settings,
            llm_client=llm_client,
        )
        effective_normalised = lang_result.normalised_text
        effective_lang = lang_result.detected_language
        existing_sensitive = existing_sensitive or lang_result.sensitive
        existing_identity_hiding = existing_identity_hiding or lang_result.identity_hiding

    sensitive, identity_hiding = detect_protected_complaint_flags(
        f"{raw_source} {effective_normalised}",
        existing_sensitive=existing_sensitive,
        existing_identity_hiding=existing_identity_hiding,
    )

    if sensitive or identity_hiding:
        return _deterministic_extract(
            original_text=raw_source,
            analysis_text=effective_normalised,
            sensitive=sensitive,
            identity_hiding=identity_hiding,
            protected_local_only=True,
            error_code="PROTECTED_LOCAL_EXTRACTION",
        )

    client = llm_client or GeminiStructuredClient(app_settings=app_settings)
    if not client.is_configured():
        return _deterministic_extract(
            original_text=raw_source,
            analysis_text=effective_normalised,
            sensitive=False,
            identity_hiding=False,
            protected_local_only=False,
            error_code="GEMINI_KEY_MISSING_FALLBACK",
        )

    masked_original = mask_text_for_external_llm(raw_source)
    masked_normalised = mask_text_for_external_llm(effective_normalised)
    prompt = (
        f"Detected primary language: {effective_lang}\n"
        f"Normalized English text (masked):\n{masked_normalised}\n\n"
        f"Original complaint reference (masked):\n{masked_original}"
    )

    try:
        llm_out = client.generate_structured(
            system_instruction=_SYSTEM_INSTRUCTION,
            prompt=prompt,
            response_schema=GeminiExtractionSchema,
            allow_external=True,
            temperature=0.0,
        )
    except GeminiUnavailableError:
        return _deterministic_extract(
            original_text=raw_source,
            analysis_text=effective_normalised,
            sensitive=False,
            identity_hiding=False,
            protected_local_only=False,
            error_code="GEMINI_UNAVAILABLE_FALLBACK",
        )
    except GeminiInvocationError:
        return _deterministic_extract(
            original_text=raw_source,
            analysis_text=effective_normalised,
            sensitive=False,
            identity_hiding=False,
            protected_local_only=False,
            error_code="EXTRACTION_INVOCATION_FALLBACK",
        )
    except GeminiMalformedResponseError:
        return _deterministic_extract(
            original_text=raw_source,
            analysis_text=effective_normalised,
            sensitive=False,
            identity_hiding=False,
            protected_local_only=False,
            error_code="EXTRACTION_MALFORMED_FALLBACK",
        )

    if not llm_out.grievance_description or len(llm_out.grievance_description) < 3:
        return _deterministic_extract(
            original_text=raw_source,
            analysis_text=effective_normalised,
            sensitive=False,
            identity_hiding=False,
            protected_local_only=False,
            error_code="EXTRACTION_INVALID_OUTPUT_FALLBACK",
        )

    missing_info = _compute_missing_information(
        grievance_description=llm_out.grievance_description,
        location=llm_out.location,
        affected_area=llm_out.affected_area,
        incident_date=llm_out.incident_date,
        incident_time=llm_out.incident_time,
        urgency=llm_out.urgency,
        people_affected=llm_out.people_affected,
        available_evidence=llm_out.available_evidence,
        extra_missing=llm_out.missing_information,
    )
    taluka, locality = _extract_taluka_and_locality(
        llm_out.location, llm_out.affected_area, f"{effective_normalised} {raw_source}"
    )
    confidence = round(min(max(float(llm_out.extraction_confidence), 0.0), 0.98), 4)

    return GrievanceExtractionResult(
        original_text=raw_source,
        grievance_description=llm_out.grievance_description,
        issue_type=llm_out.issue_type,
        location=llm_out.location,
        affected_area=llm_out.affected_area,
        incident_date=llm_out.incident_date,
        incident_time=llm_out.incident_time,
        department_hint=llm_out.department_hint,
        urgency=llm_out.urgency,
        people_affected=llm_out.people_affected,
        available_evidence=llm_out.available_evidence,
        missing_information=missing_info,
        extraction_confidence=confidence,
        extraction_fallback_used=False,
        protected_local_only=False,
        sensitive=False,
        identity_hiding=False,
        broad_location_taluka=taluka,
        broad_location_locality=locality,
        redacted_preview=mask_pii_text(llm_out.grievance_description)[:240],
        error_code=None,
    )


def information_extraction_node(
    state: IntakeState,
    config: RunnableConfig | None = None,
) -> dict[str, Any]:
    """LangGraph node for structured Grievance Information Extraction.

    Preserves original_text and transcript verbatim without introducing clarification or classification logic.
    """
    started = time.perf_counter()
    configurable = (config or {}).get("configurable", {})
    llm_client = configurable.get("llm_client")
    app_settings = configurable.get("app_settings") or settings

    result = extract_grievance_information(
        original_text=state.get("original_text", ""),
        normalised_text=state.get("normalised_text", ""),
        transcript=state.get("transcript"),
        detected_language=state.get("detected_language"),
        language_hint=state.get("language_hint", "en"),
        existing_sensitive=bool(state.get("sensitive", False)),
        existing_identity_hiding=bool(state.get("identity_hiding", False)),
        app_settings=app_settings,
        llm_client=llm_client,
    )

    duration_ms = int((time.perf_counter() - started) * 1000)
    trace_entry = WorkflowStepTraceEntry(
        node_name="intake",
        status="completed",
        summary=(
            f"Extracted issue_type={result.issue_type or 'unspecified'}, "
            f"missing_count={len(result.missing_information)}, "
            f"fallback={result.extraction_fallback_used}."
        ),
        confidence=result.extraction_confidence,
        duration_ms=duration_ms,
        timestamp=datetime.now(timezone.utc).isoformat(),
    ).model_dump()

    update: dict[str, Any] = {
        "grievance_description": result.grievance_description,
        "description": result.grievance_description or "",
        "issue_type": result.issue_type,
        "location": result.location,
        "affected_area": result.affected_area,
        "incident_date": result.incident_date,
        "incident_time": result.incident_time,
        "department_hint": result.department_hint,
        "people_affected": result.people_affected,
        "available_evidence": result.available_evidence,
        "missing_information": result.missing_information,
        "missing_fields": result.missing_information,
        "extraction_confidence": result.extraction_confidence,
        "extraction_fallback_used": result.extraction_fallback_used,
        "broad_location_taluka": result.broad_location_taluka,
        "broad_location_locality": result.broad_location_locality,
        "ai_summary": result.redacted_preview,
        "redacted_preview": result.redacted_preview,
        "status": "INFORMATION_EXTRACTED",
        "error_code": result.error_code,
        "workflow_trace": [trace_entry],
    }
    if result.urgency is not None:
        update["urgency"] = result.urgency
    if result.sensitive:
        update["sensitive"] = True
    if result.identity_hiding:
        update["identity_hiding"] = True
    if result.protected_local_only:
        update["external_tracing_enabled"] = False
    return update
