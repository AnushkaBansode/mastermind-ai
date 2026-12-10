from datetime import datetime, timezone
import re
import time
from typing import Any, Literal

from langchain_core.runnables import RunnableConfig
from pydantic import BaseModel, ConfigDict, Field

from app.agents.intake_state import (
    IntakeState,
    SupportedLanguage,
    WorkflowStepTraceEntry,
    mask_pii_text,
)
from app.core.config import Settings, settings
from app.services.llm_client import (
    GeminiInvocationError,
    GeminiMalformedResponseError,
    GeminiStructuredClient,
    GeminiUnavailableError,
)

_DEVANAGARI_CHAR_RE = re.compile(r"[\u0900-\u097F]")
_LATIN_WORD_RE = re.compile(r"\b[a-zA-Z]{2,}\b")
_WORD_SPLIT_RE = re.compile(r"[^\w\u0900-\u097F]+")

# Self-identification phrases scrubbed alongside email/phone/ID before external Gemini calls.
_NAME_INTRO_RE = re.compile(
    r"(?:my name is|माझे नाव|मेरा नाम)\s+[^\s,.!?]+(?:\s+[^\s,.!?]+){0,1}",
    re.IGNORECASE,
)

# Protective screening keywords solely used to avoid leaking protected/whistleblower cases to external LLMs.
_SENSITIVE_SCREEN_MARKERS = frozenset(
    {
        "bribe",
        "bribery",
        "extortion",
        "corruption",
        "harassment",
        "sexual",
        "molest",
        "assault",
        "domestic violence",
        "child abuse",
        "atrocity",
        "caste discrimination",
        "custodial",
        "retaliation",
        "threat",
        "लाच",
        "भ्रष्टाचार",
        "रिश्वत",
        "घूस",
        "छळ",
        "छेड़छाड़",
        "लैंगिक",
        "शोषण",
        "धमकी",
        "जातीभेद",
        "laach",
        "rishwat",
        "ghoos",
        "dhamki",
        "chhedchhad",
    }
)

_IDENTITY_HIDING_SCREEN_MARKERS = frozenset(
    {
        "anonymous",
        "whistleblower",
        "hide my identity",
        "keep my identity secret",
        "protect my identity",
        "do not reveal my name",
        "नाव गुप्त",
        "ओळख लपवा",
        "नाम गुप्त",
        "पहचान छिपा",
        "पहचान गुप्त",
        "naav gupt",
        "naam gupt",
    }
)

_MARATHI_MARKERS = frozenset(
    {
        "आमच्या",
        "आमचे",
        "आमची",
        "आम्ही",
        "येथे",
        "येथील",
        "नाही",
        "नाहीत",
        "आहे",
        "आहेत",
        "झाले",
        "झाली",
        "झाला",
        "पाणी",
        "पाणीपुरवठा",
        "रस्ता",
        "रस्ते",
        "खड्डे",
        "वीज",
        "कचरा",
        "गटार",
        "सांडपाणी",
        "तातडीने",
        "प्रभाग",
        "तक्रार",
        "पासून",
        "मध्ये",
        "साठी",
        "कृपया",
        "गळती",
        "बंद",
        "aahe",
        "ahe",
        "amchya",
        "amche",
        "amhi",
        "madhe",
        "pasun",
        "sathi",
        "khadde",
        "gatar",
        "vij",
        "takrar",
        "prabhag",
        "gallit",
        "krupa",
        "tatadine",
        "zale",
        "zhale",
        "rasta",
        "band",
        "pani",
    }
)

_HINDI_MARKERS = frozenset(
    {
        "हमारे",
        "हमारा",
        "हमारी",
        "यहाँ",
        "यहां",
        "नहीं",
        "है",
        "हैं",
        "में",
        "से",
        "के",
        "की",
        "को",
        "लिए",
        "सड़क",
        "गड्ढे",
        "बिजली",
        "कूड़ा",
        "सीवर",
        "शिकायत",
        "समस्या",
        "शीघ्र",
        "मुहल्ले",
        "मोहल्ले",
        "क्योंकि",
        "रहा",
        "रही",
        "गया",
        "गई",
        "दिनों",
        "पानी",
        "कृपया",
        "खराब",
        "hai",
        "hain",
        "nahin",
        "hamare",
        "hamara",
        "hamari",
        "mein",
        "me",
        "liye",
        "sadak",
        "gaddhe",
        "bijli",
        "kuda",
        "shikayat",
        "samasya",
        "mohalle",
        "yahan",
        "kripaya",
        "jaldi",
        "kharab",
        "kyunki",
        "dinon",
        "paani",
    }
)

_ENGLISH_MARKERS = frozenset(
    {
        "the",
        "is",
        "are",
        "was",
        "were",
        "have",
        "has",
        "not",
        "working",
        "since",
        "days",
        "day",
        "water",
        "supply",
        "road",
        "potholes",
        "street",
        "light",
        "streetlight",
        "streetlights",
        "garbage",
        "waste",
        "drainage",
        "sewer",
        "leak",
        "leakage",
        "broken",
        "damaged",
        "area",
        "sector",
        "ward",
        "colony",
        "near",
        "pipe",
        "electricity",
        "power",
        "complaint",
        "urgent",
        "please",
        "morning",
        "yesterday",
        "overflow",
        "blocked",
        "stopped",
        "issue",
        "problem",
        "for",
        "from",
        "in",
        "at",
        "on",
        "with",
        "and",
    }
)

# High-confidence phrase/concept glossary only — never used to claim full translation.
_FALLBACK_GLOSSARY: tuple[tuple[str, str], ...] = (
    ("पाणीपुरवठा बंद", "water supply stopped"),
    ("पाणी पुरवठा बंद", "water supply stopped"),
    ("पाणीपुरवठा", "water supply"),
    ("पानी की सप्लाई बंद", "water supply stopped"),
    ("पानी की सप्लाई", "water supply"),
    ("पाणी नाही", "no water supply"),
    ("पानी नहीं", "no water supply"),
    ("paani nahi", "no water supply"),
    ("pani nahi", "no water supply"),
    ("पाणी", "water"),
    ("पानी", "water"),
    ("paani", "water"),
    ("pani", "water"),
    ("गळती", "leakage"),
    ("लिकेज", "leakage"),
    ("सांडपाणी", "sewage/drainage"),
    ("गटार", "drain/sewer"),
    ("gatar", "drain/sewer"),
    ("सीवर", "sewer"),
    ("कचरा", "garbage/waste"),
    ("कूड़ा", "garbage/waste"),
    ("kachra", "garbage/waste"),
    ("kuda", "garbage/waste"),
    ("रस्ता", "road"),
    ("रस्ते", "roads"),
    ("सड़क", "road"),
    ("rasta", "road"),
    ("sadak", "road"),
    ("खड्डे", "potholes"),
    ("गड्ढे", "potholes"),
    ("khadde", "potholes"),
    ("gaddhe", "potholes"),
    ("वीज", "electricity"),
    ("बिजली", "electricity"),
    ("bijli", "electricity"),
    ("vij", "electricity"),
    ("बंद आहे", "is stopped/closed"),
    ("बंद है", "is stopped/closed"),
    ("band aahe", "is stopped/closed"),
    ("band hai", "is stopped/closed"),
    ("बंद", "stopped/closed"),
    ("band", "stopped/closed"),
    ("खराब है", "is damaged/faulty"),
    ("खराब आहे", "is damaged/faulty"),
    ("kharab", "damaged/faulty"),
    ("तातडीने", "urgent"),
    ("शीघ्र", "urgent"),
    ("तक्रार", "complaint"),
    ("शिकायत", "complaint"),
    ("shikayat", "complaint"),
    ("takrar", "complaint"),
    ("समस्या", "problem/issue"),
    ("samasya", "problem/issue"),
    ("प्रभाग", "ward"),
    ("prabhag", "ward"),
)

_SYSTEM_INSTRUCTION = """You are the Multilingual Language Understanding Agent for MASTERmind AI, a civic grievance portal.
Your task is to analyze citizen complaints in Marathi, Hindi, English, or code-mixed variations (including Romanized Marathi/Hindi).

Strict rules:
1. Understand the citizen's actual meaning, grievance intent, and context rather than word-for-word literal translation.
2. Produce a clear, faithful normalized English representation (`normalised_english_text`) for downstream processing.
3. NEVER invent, guess, or add locations, talukas, wards, dates, times, people, numbers, or events that are not present in the input.
4. Keep any `[REDACTED_*]` privacy placeholders intact if present.
5. Output valid JSON strictly matching the schema. Do not include chain-of-thought reasoning."""


class GeminiLanguageSchema(BaseModel):
    """Strict Pydantic schema enforced on Gemini language understanding outputs."""

    model_config = ConfigDict(extra="ignore")

    primary_language: SupportedLanguage
    is_code_mixed: bool
    detected_languages: list[SupportedLanguage] = Field(min_length=1, max_length=3)
    normalised_english_text: str = Field(min_length=3)
    intent_summary: str = Field(min_length=3)
    confidence: float = Field(ge=0.0, le=1.0)


class LanguageUnderstandingResult(BaseModel):
    """Validated result returned by the Multilingual Language Understanding Agent."""

    model_config = ConfigDict(extra="forbid")

    original_text: str
    detected_language: SupportedLanguage
    is_code_mixed: bool
    detected_languages: list[SupportedLanguage]
    normalised_text: str
    intent_summary: str
    language_confidence: float = Field(ge=0.0, le=1.0)
    language_fallback_used: bool
    normalization_complete: bool
    protected_local_only: bool
    sensitive: bool
    identity_hiding: bool
    redacted_preview: str
    error_code: str | None = None


def mask_text_for_external_llm(text: str) -> str:
    """Mask PII and self-identification phrases before external LLM invocation."""
    masked = mask_pii_text(text, sensitive=False, identity_hiding=False)
    masked = _NAME_INTRO_RE.sub("[REDACTED_NAME]", masked)
    return masked


def detect_protected_complaint_flags(
    text: str,
    *,
    existing_sensitive: bool = False,
    existing_identity_hiding: bool = False,
) -> tuple[bool, bool]:
    """Identify whether external processing must be disabled for sensitive/identity-hiding safety."""
    lowered = text.lower()
    identity_hiding = existing_identity_hiding or any(
        marker in lowered for marker in _IDENTITY_HIDING_SCREEN_MARKERS
    )
    sensitive = existing_sensitive or identity_hiding or any(
        marker in lowered for marker in _SENSITIVE_SCREEN_MARKERS
    )
    return sensitive, identity_hiding


def detect_language_profile(
    text: str,
    language_hint: SupportedLanguage = "en",
) -> tuple[SupportedLanguage, bool, list[SupportedLanguage]]:
    """Deterministically detect primary language and code-mixing across Devanagari, Latin, and Romanized inputs."""
    tokens = [tok.lower() for tok in _WORD_SPLIT_RE.split(text) if tok.strip()]
    has_devanagari = bool(_DEVANAGARI_CHAR_RE.search(text))

    # Character-level script distinction: 'ळ' (\u0933) is strongly Marathi; 'ड़'/'ढ़' are Hindi.
    mr_score = 2 if "\u0933" in text else 0
    hi_score = 2 if ("\u095c" in text or "\u095d" in text) else 0
    en_score = 0

    for tok in tokens:
        if tok in _MARATHI_MARKERS:
            mr_score += 2
        if tok in _HINDI_MARKERS:
            hi_score += 2
        if tok in _ENGLISH_MARKERS:
            en_score += 1

    # Latin words alongside Devanagari signal code-mixing even for domain words not in _ENGLISH_MARKERS.
    latin_words = _LATIN_WORD_RE.findall(text)
    if has_devanagari and latin_words:
        en_score = max(en_score, len(latin_words))

    if mr_score == 0 and hi_score == 0 and en_score == 0:
        if has_devanagari:
            primary: SupportedLanguage = language_hint if language_hint in ("mr", "hi") else "hi"
            return primary, bool(latin_words), ([primary, "en"] if latin_words else [primary])
        fallback_lang: SupportedLanguage = language_hint if language_hint in ("en", "mr", "hi") else "en"
        return fallback_lang, False, [fallback_lang]

    langs: list[SupportedLanguage] = []
    if mr_score > hi_score and mr_score > 0:
        primary = "mr"
        langs.append("mr")
    elif hi_score > mr_score and hi_score > 0:
        primary = "hi"
        langs.append("hi")
    elif mr_score > 0 and mr_score == hi_score:
        primary = language_hint if language_hint in ("mr", "hi") else "mr"
        langs.append(primary)
    else:
        primary = "en"
        langs.append("en")

    if en_score > 0 and "en" not in langs:
        langs.append("en")

    # Treat bilingual English + Indic/Romanized-Indic signal as code-mixed.
    indic_score = max(mr_score, hi_score)
    is_code_mixed = (indic_score > 0 and en_score > 0) or len(langs) > 1
    if is_code_mixed and primary == "en" and indic_score > 0:
        primary = "mr" if mr_score >= hi_score else "hi"
        langs = [primary, "en"]

    return primary, is_code_mixed, langs


def _extract_recognized_concepts(text: str) -> list[str]:
    lowered = text.lower()
    concepts: list[str] = []
    covered_spans: list[str] = []
    for phrase, gloss in _FALLBACK_GLOSSARY:
        if phrase in lowered and not any(phrase in prev for prev in covered_spans):
            covered_spans.append(phrase)
            if gloss not in concepts:
                concepts.append(gloss)
    return concepts


def _build_conservative_fallback(
    *,
    source_text: str,
    language_hint: SupportedLanguage,
    sensitive: bool,
    identity_hiding: bool,
    protected_local_only: bool,
    error_code: str,
) -> LanguageUnderstandingResult:
    """Fallback normalization that preserves unknown phrases honestly without fabricating details."""
    cleaned_source = " ".join(source_text.split())
    primary, is_code_mixed, detected_langs = detect_language_profile(cleaned_source, language_hint)

    if primary == "en" and not is_code_mixed:
        normalised = cleaned_source
        intent_summary = (
            "English grievance normalized locally (protected/offline mode)."
            if protected_local_only
            else "English grievance normalized locally via fallback."
        )
        confidence = 0.85
        complete = True
    else:
        concepts = _extract_recognized_concepts(cleaned_source)
        concept_clause = "; ".join(concepts) if concepts else "no high-confidence civic phrase matched"
        # Preserve original/unknown words verbatim and explicitly mark normalization as partial.
        normalised = (
            f"[Partial normalization - human review recommended] "
            f"Recognized concepts: {concept_clause}. "
            f"Original statement: {cleaned_source}"
        )
        intent_summary = (
            f"Partial {primary} understanding (code_mixed={is_code_mixed}); "
            f"matched concepts: {concept_clause}."
        )
        # Keep non-English fallback confidence strictly below 0.75 so downstream review gates flag it.
        confidence = 0.55 if concepts else 0.40
        complete = False

    redacted = mask_pii_text(source_text, sensitive=sensitive, identity_hiding=identity_hiding)[:240]
    return LanguageUnderstandingResult(
        original_text=source_text,
        detected_language=primary,
        is_code_mixed=is_code_mixed,
        detected_languages=detected_langs,
        normalised_text=normalised,
        intent_summary=intent_summary,
        language_confidence=confidence,
        language_fallback_used=True,
        normalization_complete=complete,
        protected_local_only=protected_local_only,
        sensitive=sensitive,
        identity_hiding=identity_hiding,
        redacted_preview=redacted,
        error_code=error_code,
    )


def understand_complaint_language(
    *,
    original_text: str,
    transcript: str | None = None,
    language_hint: SupportedLanguage = "en",
    existing_sensitive: bool = False,
    existing_identity_hiding: bool = False,
    app_settings: Settings = settings,
    llm_client: GeminiStructuredClient | None = None,
) -> LanguageUnderstandingResult:
    """Analyze multilingual grievance meaning/intent with strict privacy and safe fallback."""
    effective_source = (transcript if transcript and transcript.strip() else original_text).strip()
    if not effective_source:
        raise ValueError("Complaint text cannot be empty for language understanding.")

    sensitive, identity_hiding = detect_protected_complaint_flags(
        effective_source,
        existing_sensitive=existing_sensitive,
        existing_identity_hiding=existing_identity_hiding,
    )

    if sensitive or identity_hiding:
        return _build_conservative_fallback(
            source_text=effective_source,
            language_hint=language_hint,
            sensitive=sensitive,
            identity_hiding=identity_hiding,
            protected_local_only=True,
            error_code="PROTECTED_LOCAL_FALLBACK",
        )

    client = llm_client or GeminiStructuredClient(app_settings=app_settings)
    if not client.is_configured():
        return _build_conservative_fallback(
            source_text=effective_source,
            language_hint=language_hint,
            sensitive=False,
            identity_hiding=False,
            protected_local_only=False,
            error_code="GEMINI_KEY_MISSING_FALLBACK",
        )

    masked_prompt_text = mask_text_for_external_llm(effective_source)
    det_lang, det_mixed, det_langs = detect_language_profile(effective_source, language_hint)
    prompt = (
        f"Language hint from UI: {language_hint}\n"
        f"Heuristic script hint: primary={det_lang}, code_mixed={det_mixed}, languages={det_langs}\n"
        f"Masked citizen complaint:\n{masked_prompt_text}"
    )

    try:
        llm_out = client.generate_structured(
            system_instruction=_SYSTEM_INSTRUCTION,
            prompt=prompt,
            response_schema=GeminiLanguageSchema,
            allow_external=True,
            temperature=0.0,
        )
    except GeminiUnavailableError:
        return _build_conservative_fallback(
            source_text=effective_source,
            language_hint=language_hint,
            sensitive=False,
            identity_hiding=False,
            protected_local_only=False,
            error_code="GEMINI_UNAVAILABLE_FALLBACK",
        )
    except GeminiInvocationError:
        return _build_conservative_fallback(
            source_text=effective_source,
            language_hint=language_hint,
            sensitive=False,
            identity_hiding=False,
            protected_local_only=False,
            error_code="GEMINI_INVOCATION_FALLBACK",
        )
    except GeminiMalformedResponseError:
        return _build_conservative_fallback(
            source_text=effective_source,
            language_hint=language_hint,
            sensitive=False,
            identity_hiding=False,
            protected_local_only=False,
            error_code="GEMINI_MALFORMED_FALLBACK",
        )

    normalised = " ".join(llm_out.normalised_english_text.split())
    intent = " ".join(llm_out.intent_summary.split())
    if len(normalised) < 3 or len(intent) < 3:
        return _build_conservative_fallback(
            source_text=effective_source,
            language_hint=language_hint,
            sensitive=False,
            identity_hiding=False,
            protected_local_only=False,
            error_code="GEMINI_EMPTY_NORMALISED_FALLBACK",
        )

    langs: list[SupportedLanguage] = []
    for lang in [llm_out.primary_language, *llm_out.detected_languages]:
        if lang not in langs:
            langs.append(lang)
    is_code_mixed = bool(llm_out.is_code_mixed or len(langs) > 1 or det_mixed)
    if det_mixed and "en" not in langs:
        langs.append("en")

    confidence = round(min(max(float(llm_out.confidence), 0.0), 0.98), 4)
    return LanguageUnderstandingResult(
        original_text=effective_source,
        detected_language=llm_out.primary_language,
        is_code_mixed=is_code_mixed,
        detected_languages=langs,
        normalised_text=normalised,
        intent_summary=intent,
        language_confidence=confidence,
        language_fallback_used=False,
        normalization_complete=True,
        protected_local_only=False,
        sensitive=False,
        identity_hiding=False,
        redacted_preview=mask_pii_text(normalised)[:240],
        error_code=None,
    )


def language_understanding_node(
    state: IntakeState,
    config: RunnableConfig | None = None,
) -> dict[str, Any]:
    """LangGraph node for Multilingual Language Understanding.

    Preserves original_text and transcript verbatim without introducing downstream extraction or classification.
    """
    started = time.perf_counter()
    configurable = (config or {}).get("configurable", {})
    llm_client = configurable.get("llm_client")
    app_settings = configurable.get("app_settings") or settings

    result = understand_complaint_language(
        original_text=state.get("original_text", ""),
        transcript=state.get("transcript"),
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
            f"Detected language={result.detected_language}, "
            f"code_mixed={result.is_code_mixed}, "
            f"fallback={result.language_fallback_used}, "
            f"complete={result.normalization_complete}."
        ),
        confidence=result.language_confidence,
        duration_ms=duration_ms,
        timestamp=datetime.now(timezone.utc).isoformat(),
    ).model_dump()

    update: dict[str, Any] = {
        "detected_language": result.detected_language,
        "is_code_mixed": result.is_code_mixed,
        "detected_languages": result.detected_languages,
        "normalised_text": result.normalised_text,
        "language_confidence": result.language_confidence,
        "language_fallback_used": result.language_fallback_used,
        "redacted_preview": result.redacted_preview,
        "status": "LANGUAGE_UNDERSTOOD",
        "error_code": result.error_code,
        "workflow_trace": [trace_entry],
    }
    if result.sensitive:
        update["sensitive"] = True
    if result.identity_hiding:
        update["identity_hiding"] = True
    if result.protected_local_only:
        update["external_tracing_enabled"] = False
    return update
