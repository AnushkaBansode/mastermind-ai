from datetime import datetime, timezone
import re
import time
from typing import Any

from langchain_core.runnables import RunnableConfig
from pydantic import BaseModel, ConfigDict, Field, field_validator
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.agents.intake_state import (
    IntakeState,
    SupportedLanguage,
    WorkflowStepTraceEntry,
    mask_pii_text,
)
from app.agents.language_agent import (
    detect_protected_complaint_flags,
    mask_text_for_external_llm,
)
from app.core.config import Settings, settings
from app.db.models import CategoryMaster
from app.db.session import SessionLocal
from app.services.llm_client import (
    GeminiInvocationError,
    GeminiMalformedResponseError,
    GeminiStructuredClient,
    GeminiUnavailableError,
)

# Weighted keyword signals strictly mapped onto official CategoryMaster IDs (C001-C030).
_CATEGORY_KEYWORD_SIGNALS: dict[str, tuple[tuple[str, float], ...]] = {
    "C001": (("pothole", 0.45), ("potholes", 0.45), ("damaged road", 0.45), ("broken road", 0.42), ("खड्डे", 0.45), ("गड्ढे", 0.45), ("khadde", 0.45), ("gaddhe", 0.45), ("रस्ता", 0.30), ("सड़क", 0.30), ("rasta", 0.30), ("sadak", 0.30), ("road", 0.25)),
    "C002": (("footpath", 0.55), ("sidewalk", 0.55), ("pavement", 0.45), ("फुटपाथ", 0.55), ("पदपथ", 0.55)),
    "C003": (("pipeline leak", 0.55), ("pipeline leakage", 0.55), ("pipe leak", 0.50), ("pipe burst", 0.55), ("leaking pipe", 0.50), ("water leak", 0.45), ("पाइप गळती", 0.55), ("पाइप लिकेज", 0.55), ("नल गळती", 0.50), ("पानी रिसाव", 0.50), ("leakage", 0.35)),
    "C004": (("irregular water", 0.55), ("no water", 0.50), ("water supply", 0.45), ("water stopped", 0.50), ("पाणीपुरवठा", 0.50), ("पाणी नाही", 0.50), ("पानी की सप्लाई", 0.50), ("पानी नहीं", 0.50), ("paani nahi", 0.48), ("pani nahi", 0.48), ("पाणी", 0.22), ("पानी", 0.22), ("water", 0.20)),
    "C005": (("dirty water", 0.55), ("contaminated water", 0.60), ("muddy water", 0.50), ("water quality", 0.55), ("दूषित पाणी", 0.60), ("गंदा पानी", 0.55), ("अस्वच्छ पाणी", 0.55)),
    "C006": (("missed waste", 0.55), ("waste collection", 0.50), ("garbage collection", 0.50), ("not collected", 0.40), ("कचरा उचलला नाही", 0.55), ("कूड़ा नहीं उठाया", 0.55), ("कचरा", 0.35), ("कूड़ा", 0.35), ("garbage", 0.35), ("kachra", 0.35), ("kuda", 0.35)),
    "C007": (("open dumping", 0.60), ("litter", 0.45), ("garbage dump", 0.50), ("trash pile", 0.50), ("उघड्यावर कचरा", 0.60), ("खुले में कूड़ा", 0.60)),
    "C008": (("blocked drain", 0.55), ("blocked drainage", 0.55), ("drainage", 0.45), ("sewer", 0.50), ("sewage", 0.50), ("clogged drain", 0.55), ("सांडपाणी", 0.50), ("गटार", 0.50), ("सीवर", 0.50), ("नाली", 0.45), ("gatar", 0.50), ("naali", 0.45), ("overflow", 0.25)),
    "C009": (("streetlight", 0.55), ("street light", 0.55), ("lamp post", 0.50), ("dark street", 0.45), ("पथदिवे", 0.55), ("स्ट्रीट लाईट", 0.55), ("बिजली", 0.25), ("वीज", 0.25), ("bijli", 0.25), ("street light band", 0.55)),
    "C010": (("exposed wire", 0.65), ("live wire", 0.65), ("electrical hazard", 0.65), ("electric shock", 0.60), ("sparking wire", 0.60), ("sparking", 0.25), ("electrical", 0.20), ("उघडी तार", 0.65), ("खुला तार", 0.65), ("वीज धोका", 0.60)),
    "C011": (("health centre", 0.55), ("phc", 0.50), ("hospital facility", 0.50), ("medicine shortage", 0.50), ("doctor absent", 0.50), ("आरोग्य केंद्र", 0.55), ("अस्पताल", 0.45), ("दवाखाना", 0.45)),
    "C012": (("public toilet", 0.50), ("unsafe public sanitation", 0.60), ("mosquito breeding", 0.50), ("सार्वजनिक शौचालय", 0.55)),
    "C013": (("certificate", 0.50), ("domicile", 0.50), ("tahsil", 0.45), ("दाखला", 0.50), ("प्रमाणपत्र", 0.50), ("तहसील", 0.40)),
    "C014": (("land record", 0.60), ("satbara", 0.60), ("7/12", 0.60), ("mutation", 0.50), ("सातबारा", 0.60), ("फेरफार", 0.55), ("खसरा", 0.55)),
    "C015": (("gram panchayat", 0.60), ("sarpanch", 0.50), ("ग्रामपंचायत", 0.60), ("ग्राम पंचायत", 0.60)),
    "C016": (("public park", 0.55), ("playground", 0.50), ("garden", 0.45), ("उद्यान", 0.55), ("पार्क", 0.50), ("बगीचा", 0.50)),
    "C017": (("women safety", 0.65), ("harassment", 0.55), ("stalking", 0.60), ("eve teasing", 0.60), ("domestic violence", 0.65), ("महिला सुरक्षा", 0.65), ("छळ", 0.50), ("छेड़छाड़", 0.60), ("chhedchhad", 0.60)),
    "C018": (("child safety", 0.65), ("child abuse", 0.65), ("child labour", 0.65), ("child protection", 0.65), ("बाल सुरक्षा", 0.65), ("बाल शोषण", 0.65)),
    "C019": (("welfare scheme", 0.55), ("pension", 0.55), ("scholarship", 0.55), ("पेन्शन", 0.55), ("पेंशन", 0.55), ("योजना", 0.35)),
    "C020": (("government school", 0.55), ("school building", 0.55), ("classroom", 0.45), ("शाळा", 0.50), ("सरकारी स्कूल", 0.55), ("विद्यालय", 0.50)),
    "C021": (("bus stop", 0.55), ("bus stand", 0.55), ("public transport", 0.50), ("bus shelter", 0.55), ("बस स्थानक", 0.55), ("बस स्टॉप", 0.55)),
    "C022": (("agricultural extension", 0.60), ("crop advisory", 0.55), ("fertilizer", 0.50), ("seeds", 0.45), ("शेतकरी", 0.45), ("कृषी", 0.50), ("किसान", 0.45)),
    "C023": (("irrigation", 0.55), ("canal", 0.55), ("सिंचन", 0.55), ("कालवा", 0.55), ("नहर", 0.55)),
    "C024": (("veterinary", 0.60), ("livestock", 0.55), ("cattle", 0.50), ("पशुवैद्यकीय", 0.60), ("पशु चिकित्सालय", 0.60)),
    "C025": (("ration shop", 0.60), ("ration card", 0.55), ("fair price shop", 0.60), ("pds", 0.55), ("रेशन दुकान", 0.60), ("राशन दुकान", 0.60)),
    "C026": (("public safety", 0.50), ("threat", 0.55), ("immediate danger", 0.60), ("extortion", 0.55), ("violence", 0.50), ("धमकी", 0.55), ("dhamki", 0.55), ("जीवितास धोका", 0.60)),
    "C027": (("flooding", 0.55), ("flood", 0.50), ("storm damage", 0.60), ("landslide", 0.55), ("fallen tree", 0.45), ("पूर", 0.50), ("बाढ़", 0.55), ("वादळ", 0.55), ("जलभराव", 0.50)),
    "C028": (("wrong department", 0.60), ("misrouted", 0.55), ("चुकीचा विभाग", 0.60), ("गलत विभाग", 0.60)),
    "C029": (("repeated unresolved", 0.60), ("pending for months", 0.50), ("no action taken", 0.45), ("वारंवार तक्रार", 0.55), ("बार-बार शिकायत", 0.55)),
    "C030": (("confidential medical", 0.65), ("confidential treatment", 0.60), ("medical privacy", 0.60), ("गोपनीय वैद्यकीय", 0.65), ("गोपनीय उपचार", 0.65)),
}

_ISSUE_TYPE_BOOSTS: dict[str, dict[str, float]] = {
    "water_supply_or_leakage": {"C004": 0.42, "C003": 0.40, "C005": 0.20},
    "road_damage_potholes": {"C001": 0.45, "C002": 0.20},
    "electricity_or_streetlight": {"C009": 0.42, "C010": 0.20},
    "sanitation_garbage": {"C006": 0.42, "C007": 0.35},
    "drainage_sewer_overflow": {"C008": 0.45, "C027": 0.15},
}

_SYSTEM_INSTRUCTION = """You are the Category Classification Agent for MASTERmind AI.
Classify the grievance strictly into ONE of the provided official categories from Category Master.

Strict rules:
1. You MUST select `category_id` ONLY from the provided official Category Master list (C001-C030), OR return null if uncertain or ambiguous.
2. NEVER invent, rename, modify, or fabricate category IDs or names.
3. NEVER assign departments or evaluate policy gates—return category prediction and evidence only.
4. If the complaint is ambiguous or does not clearly fit one category, return `category_id: null` and a lower `classification_confidence` (< 0.75) with plausible `alternative_categories` from the official list.
5. Keep `[REDACTED_*]` placeholders intact and provide structured evidence without private chain-of-thought."""


class OfficialCategoryOption(BaseModel):
    """Read-only projection of an official CategoryMaster row without department assignment fields."""

    model_config = ConfigDict(extra="forbid")

    category_id: str
    category: str
    subcategory: str
    sensitive: bool
    identity_hiding: bool


class GeminiAlternativeCategorySchema(BaseModel):
    model_config = ConfigDict(extra="ignore")

    category_id: str
    confidence: float = Field(ge=0.0, le=1.0)
    reason: str = ""


class GeminiClassificationSchema(BaseModel):
    """Strict Pydantic schema enforced on Gemini category classification output."""

    model_config = ConfigDict(extra="ignore")

    category_id: str | None = None
    classification_confidence: float = Field(ge=0.0, le=1.0)
    alternative_categories: list[GeminiAlternativeCategorySchema] = Field(default_factory=list)
    classification_reason: str = Field(min_length=3)
    evidence_phrases: list[str] = Field(default_factory=list)

    @field_validator("category_id", mode="before")
    @classmethod
    def _clean_cat_id(cls, value: Any) -> str | None:
        if value is None:
            return None
        text = str(value).strip().upper()
        if not text or text in {"NONE", "NULL", "N/A", "UNKNOWN"}:
            return None
        return text


class AlternativeCategoryCandidate(BaseModel):
    """Validated candidate category from the official Category Master."""

    model_config = ConfigDict(extra="forbid")

    category_id: str
    category_name: str
    subcategory: str
    confidence: float = Field(ge=0.0, le=1.0)


class CategoryClassificationResult(BaseModel):
    """Validated output of the Category Classification Agent."""

    model_config = ConfigDict(extra="forbid")

    category_id: str | None
    category_name: str | None
    subcategory_label: str
    category_label: str
    classification_confidence: float = Field(ge=0.0, le=1.0)
    alternative_categories: list[AlternativeCategoryCandidate]
    classification_reason: str
    classification_fallback_used: bool
    classification_uncertain: bool
    supporting_evidence: list[str]
    protected_local_only: bool
    sensitive: bool
    identity_hiding: bool
    error_code: str | None = None


def fetch_official_categories(db: Session) -> list[OfficialCategoryOption]:
    """Load the authoritative Category Master catalog from the database."""
    rows = db.scalars(select(CategoryMaster).order_by(CategoryMaster.category_id.asc())).all()
    if not rows:
        raise RuntimeError(
            "Official CategoryMaster table is empty; cannot classify without authoritative categories."
        )
    return [
        OfficialCategoryOption(
            category_id=row.category_id,
            category=row.category,
            subcategory=row.subcategory,
            sensitive=bool(row.sensitive),
            identity_hiding=bool(row.identity_hiding),
        )
        for row in rows
    ]


def _score_official_categories_locally(
    *,
    combined_text: str,
    issue_type: str | None,
    official_categories: list[OfficialCategoryOption],
    sensitive_only: bool = False,
) -> list[tuple[OfficialCategoryOption, float, list[str]]]:
    lowered = combined_text.lower()
    scored: list[tuple[OfficialCategoryOption, float, list[str]]] = []

    for cat in official_categories:
        if sensitive_only and not (cat.sensitive or cat.identity_hiding):
            continue

        score = 0.0
        matched_signals: list[str] = []

        for marker, weight in _CATEGORY_KEYWORD_SIGNALS.get(cat.category_id, ()):
            pattern = rf"(?<![\w\u0900-\u097F]){re.escape(marker)}(?![\w\u0900-\u097F])"
            if re.search(pattern, lowered):
                score += weight
                matched_signals.append(marker)

        if issue_type and cat.category_id in _ISSUE_TYPE_BOOSTS.get(issue_type, {}):
            boost = _ISSUE_TYPE_BOOSTS[issue_type][cat.category_id]
            score += boost
            matched_signals.append(f"issue_type:{issue_type}")

        if score > 0.0:
            bounded = round(min(score, 0.90), 4)
            scored.append((cat, bounded, matched_signals))

    scored.sort(key=lambda item: item[1], reverse=True)
    return scored


def _build_uncertain_result(
    *,
    top_alternatives: list[AlternativeCategoryCandidate],
    confidence: float,
    reason: str,
    evidence: list[str],
    fallback_used: bool,
    protected_local_only: bool,
    sensitive: bool,
    identity_hiding: bool,
    error_code: str | None,
) -> CategoryClassificationResult:
    return CategoryClassificationResult(
        category_id=None,
        category_name=None,
        subcategory_label="",
        category_label="",
        classification_confidence=round(min(max(confidence, 0.0), 1.0), 4),
        alternative_categories=top_alternatives,
        classification_reason=reason,
        classification_fallback_used=fallback_used,
        classification_uncertain=True,
        supporting_evidence=evidence,
        protected_local_only=protected_local_only,
        sensitive=sensitive,
        identity_hiding=identity_hiding,
        error_code=error_code,
    )


def _deterministic_classify(
    *,
    combined_text: str,
    issue_type: str | None,
    official_categories: list[OfficialCategoryOption],
    threshold: float,
    sensitive: bool,
    identity_hiding: bool,
    protected_local_only: bool,
    error_code: str,
) -> CategoryClassificationResult:
    """Deterministic classification validated strictly against official CategoryMaster entries."""
    # For protected cases, first try official sensitive categories; if none match strongly,
    # also compute general non-binding candidates for reviewer context without forcing an ID.
    scored = _score_official_categories_locally(
        combined_text=combined_text,
        issue_type=None if protected_local_only else issue_type,
        official_categories=official_categories,
        sensitive_only=False,
    )

    alternatives = [
        AlternativeCategoryCandidate(
            category_id=cat.category_id,
            category_name=cat.category,
            subcategory=cat.subcategory,
            confidence=conf,
        )
        for cat, conf, _ in scored[:3]
    ]

    if not scored:
        return _build_uncertain_result(
            top_alternatives=[],
            confidence=0.25,
            reason=(
                "No authoritative Category Master match reached confidence threshold "
                f"{threshold:.2f}; classification left uncertain for human review."
            ),
            evidence=["No high-confidence official category keywords matched locally."],
            fallback_used=True,
            protected_local_only=protected_local_only,
            sensitive=sensitive,
            identity_hiding=identity_hiding,
            error_code=error_code,
        )

    best_cat, best_conf, matched = scored[0]

    # When protected_local_only is True, do not auto-select a non-sensitive category locally
    # because protected/whistleblower cases require sensitive review rather than routine categorization.
    if protected_local_only and not (best_cat.sensitive or best_cat.identity_hiding):
        return _build_uncertain_result(
            top_alternatives=alternatives,
            confidence=min(best_conf, 0.49),
            reason=(
                "Protected sensitive/identity-hiding complaint processed locally without external LLM; "
                "no official sensitive category met threshold, leaving classification uncertain for human review."
            ),
            evidence=["Sensitive/identity-hiding screening active; external Gemini bypassed."],
            fallback_used=True,
            protected_local_only=True,
            sensitive=sensitive,
            identity_hiding=identity_hiding,
            error_code=error_code,
        )

    if best_conf < threshold:
        return _build_uncertain_result(
            top_alternatives=alternatives,
            confidence=best_conf,
            reason=(
                f"Top local candidate {best_cat.category_id} ({best_cat.category} — {best_cat.subcategory}) "
                f"scored {best_conf:.2f} below threshold {threshold:.2f}; marked uncertain without forcing category."
            ),
            evidence=[f"Matched local signals: {', '.join(matched[:4])}"],
            fallback_used=True,
            protected_local_only=protected_local_only,
            sensitive=sensitive or best_cat.sensitive,
            identity_hiding=identity_hiding or best_cat.identity_hiding,
            error_code=error_code,
        )

    return CategoryClassificationResult(
        category_id=best_cat.category_id,
        category_name=best_cat.category,
        subcategory_label=best_cat.subcategory,
        category_label=f"{best_cat.category} — {best_cat.subcategory}",
        classification_confidence=best_conf,
        alternative_categories=alternatives[1:3],
        classification_reason=(
            f"Matched official category {best_cat.category_id} ({best_cat.category} — {best_cat.subcategory}) "
            f"locally via verified signals ({', '.join(matched[:4])})."
        ),
        classification_fallback_used=True,
        classification_uncertain=False,
        supporting_evidence=[f"Local category signals: {', '.join(matched[:4])}"],
        protected_local_only=protected_local_only,
        sensitive=sensitive or best_cat.sensitive,
        identity_hiding=identity_hiding or best_cat.identity_hiding,
        error_code=error_code,
    )


def classify_grievance_category(
    *,
    db: Session | None = None,
    original_text: str,
    normalised_text: str = "",
    grievance_description: str | None = None,
    issue_type: str | None = None,
    department_hint: str | None = None,
    detected_language: SupportedLanguage = "en",
    language_confidence: float = 1.0,
    language_fallback_used: bool = False,
    extraction_fallback_used: bool = False,
    existing_sensitive: bool = False,
    existing_identity_hiding: bool = False,
    app_settings: Settings = settings,
    llm_client: GeminiStructuredClient | None = None,
    preloaded_categories: list[OfficialCategoryOption] | None = None,
) -> CategoryClassificationResult:
    """Classify a grievance strictly against the database Category Master without assigning departments."""
    effective_text = (grievance_description or normalised_text or original_text).strip()
    if not effective_text:
        raise ValueError("Complaint text cannot be empty for category classification.")

    if preloaded_categories is not None:
        official_categories = list(preloaded_categories)
    elif db is not None:
        official_categories = fetch_official_categories(db)
    else:
        raise ValueError("Either db or preloaded_categories must be provided for category classification.")
    official_map = {cat.category_id: cat for cat in official_categories}
    threshold = float(app_settings.confidence_threshold)

    combined_text = " ".join(
        part for part in (effective_text, normalised_text, original_text) if part and part.strip()
    )
    sensitive, identity_hiding = detect_protected_complaint_flags(
        combined_text,
        existing_sensitive=existing_sensitive,
        existing_identity_hiding=existing_identity_hiding,
    )

    if sensitive or identity_hiding:
        return _deterministic_classify(
            combined_text=combined_text,
            issue_type=issue_type,
            official_categories=official_categories,
            threshold=threshold,
            sensitive=sensitive,
            identity_hiding=identity_hiding,
            protected_local_only=True,
            error_code="PROTECTED_LOCAL_CLASSIFICATION",
        )

    client = llm_client or GeminiStructuredClient(app_settings=app_settings)
    if not client.is_configured():
        return _deterministic_classify(
            combined_text=combined_text,
            issue_type=issue_type,
            official_categories=official_categories,
            threshold=threshold,
            sensitive=False,
            identity_hiding=False,
            protected_local_only=False,
            error_code="GEMINI_KEY_MISSING_FALLBACK",
        )

    catalog_lines = "\n".join(
        f"- {cat.category_id}: {cat.category} | {cat.subcategory}"
        for cat in official_categories
    )
    masked_description = mask_text_for_external_llm(effective_text)
    masked_norm = mask_text_for_external_llm(normalised_text or effective_text)
    prompt = (
        f"Official Category Master (30 authoritative rows — select ONLY from these IDs or null):\n"
        f"{catalog_lines}\n\n"
        f"Detected language: {detected_language}\n"
        f"Extracted issue_type hint: {issue_type or 'unspecified'}\n"
        f"Extracted department hint (advisory only): {department_hint or 'unspecified'}\n"
        f"Complaint description (masked):\n{masked_description}\n\n"
        f"Normalized English statement (masked):\n{masked_norm}"
    )

    try:
        llm_out = client.generate_structured(
            system_instruction=_SYSTEM_INSTRUCTION,
            prompt=prompt,
            response_schema=GeminiClassificationSchema,
            allow_external=True,
            temperature=0.0,
        )
    except (GeminiUnavailableError, GeminiInvocationError, GeminiMalformedResponseError) as exc:
        err = (
            "CLASSIFICATION_MALFORMED_FALLBACK"
            if isinstance(exc, GeminiMalformedResponseError)
            else "CLASSIFICATION_INVOCATION_FALLBACK"
        )
        return _deterministic_classify(
            combined_text=combined_text,
            issue_type=issue_type,
            official_categories=official_categories,
            threshold=threshold,
            sensitive=False,
            identity_hiding=False,
            protected_local_only=False,
            error_code=err,
        )

    # Filter alternatives strictly against official Category Master IDs
    validated_alternatives: list[AlternativeCategoryCandidate] = []
    seen_alt_ids: set[str] = set()
    for alt in llm_out.alternative_categories:
        alt_id = alt.category_id.strip().upper()
        if alt_id in official_map and alt_id != llm_out.category_id and alt_id not in seen_alt_ids:
            seen_alt_ids.add(alt_id)
            cat_row = official_map[alt_id]
            validated_alternatives.append(
                AlternativeCategoryCandidate(
                    category_id=cat_row.category_id,
                    category_name=cat_row.category,
                    subcategory=cat_row.subcategory,
                    confidence=round(min(max(float(alt.confidence), 0.0), 0.98), 4),
                )
            )

    # Reject any invented or non-existent category_id returned by LLM
    if llm_out.category_id is not None and llm_out.category_id not in official_map:
        return _deterministic_classify(
            combined_text=combined_text,
            issue_type=issue_type,
            official_categories=official_categories,
            threshold=threshold,
            sensitive=False,
            identity_hiding=False,
            protected_local_only=False,
            error_code="INVALID_CATEGORY_REJECTED_FALLBACK",
        )

    # Deterministic calibration guard on LLM confidence: do not stay artificially high
    # when upstream language understanding itself had low confidence (< threshold).
    calibrated_conf = round(min(max(float(llm_out.classification_confidence), 0.0), 0.96), 4)
    if (
        language_fallback_used
        and 0.0 < language_confidence < threshold
        and calibrated_conf > (threshold - 0.03)
    ):
        calibrated_conf = round(threshold - 0.03, 4)

    evidence = [mask_pii_text(item) for item in llm_out.evidence_phrases if item.strip()][:5]
    if not evidence:
        evidence = [mask_pii_text(llm_out.classification_reason)]

    if llm_out.category_id is None or calibrated_conf < threshold:
        if llm_out.category_id and llm_out.category_id in official_map and llm_out.category_id not in seen_alt_ids:
            low_cat = official_map[llm_out.category_id]
            validated_alternatives.insert(
                0,
                AlternativeCategoryCandidate(
                    category_id=low_cat.category_id,
                    category_name=low_cat.category,
                    subcategory=low_cat.subcategory,
                    confidence=calibrated_conf,
                ),
            )
        return _build_uncertain_result(
            top_alternatives=validated_alternatives[:3],
            confidence=calibrated_conf,
            reason=(
                f"Classification marked uncertain (confidence={calibrated_conf:.2f} < threshold={threshold:.2f}): "
                f"{mask_pii_text(llm_out.classification_reason)}"
            ),
            evidence=evidence,
            fallback_used=False,
            protected_local_only=False,
            sensitive=False,
            identity_hiding=False,
            error_code=None,
        )

    chosen = official_map[llm_out.category_id]
    return CategoryClassificationResult(
        category_id=chosen.category_id,
        category_name=chosen.category,
        subcategory_label=chosen.subcategory,
        category_label=f"{chosen.category} — {chosen.subcategory}",
        classification_confidence=calibrated_conf,
        alternative_categories=validated_alternatives[:3],
        classification_reason=mask_pii_text(llm_out.classification_reason),
        classification_fallback_used=False,
        classification_uncertain=False,
        supporting_evidence=evidence,
        protected_local_only=False,
        sensitive=chosen.sensitive,
        identity_hiding=chosen.identity_hiding,
        error_code=None,
    )


def category_classification_node(
    state: IntakeState,
    config: RunnableConfig | None = None,
) -> dict[str, Any]:
    """LangGraph node for Category Classification strictly against DB Category Master.

    Does NOT assign responsible_department_id or perform policy enforcement.
    """
    started = time.perf_counter()
    configurable = (config or {}).get("configurable", {})
    llm_client = configurable.get("llm_client")
    app_settings = configurable.get("app_settings") or settings
    provided_db: Session | None = configurable.get("db")
    preloaded_categories: list[OfficialCategoryOption] | None = configurable.get("official_categories")

    if preloaded_categories is None:
        owned_db: Session | None = None
        db = provided_db
        if db is None:
            owned_db = SessionLocal()
            db = owned_db
        try:
            preloaded_categories = fetch_official_categories(db)
        finally:
            if owned_db is not None:
                owned_db.close()

    result = classify_grievance_category(
        db=None,
        original_text=state.get("original_text", ""),
        normalised_text=state.get("normalised_text", ""),
        grievance_description=state.get("grievance_description"),
        issue_type=state.get("issue_type"),
        department_hint=state.get("department_hint"),
        detected_language=state.get("detected_language") or state.get("language_hint") or "en",
        language_confidence=float(state.get("language_confidence", 1.0) or 1.0),
        language_fallback_used=bool(state.get("language_fallback_used", False)),
        extraction_fallback_used=bool(state.get("extraction_fallback_used", False)),
        existing_sensitive=bool(state.get("sensitive", False)),
        existing_identity_hiding=bool(state.get("identity_hiding", False)),
        app_settings=app_settings,
        llm_client=llm_client,
        preloaded_categories=preloaded_categories,
    )

    duration_ms = int((time.perf_counter() - started) * 1000)
    trace_entry = WorkflowStepTraceEntry(
        node_name="intake",
        status="human_gate" if (result.classification_uncertain or result.sensitive) else "completed",
        summary=(
            f"Classified category_id={result.category_id or 'UNRESOLVED'}, "
            f"uncertain={result.classification_uncertain}, "
            f"fallback={result.classification_fallback_used}."
        ),
        confidence=result.classification_confidence,
        duration_ms=duration_ms,
        timestamp=datetime.now(timezone.utc).isoformat(),
    ).model_dump()

    update: dict[str, Any] = {
        "category_id": result.category_id,
        "category_name": result.category_name,
        "category_label": result.category_label,
        "subcategory_label": result.subcategory_label,
        "classification_confidence": result.classification_confidence,
        "confidence": result.classification_confidence,
        "alternative_categories": [alt.model_dump() for alt in result.alternative_categories],
        "classification_reason": result.classification_reason,
        "category_reason": result.classification_reason,
        "classification_fallback_used": result.classification_fallback_used,
        "classification_uncertain": result.classification_uncertain,
        "supporting_evidence": result.supporting_evidence,
        "status": "CLASSIFICATION_UNCERTAIN" if result.classification_uncertain else "CATEGORY_CLASSIFIED",
        "error_code": result.error_code,
        "workflow_trace": [trace_entry],
    }
    if result.sensitive:
        update["sensitive"] = True
    if result.identity_hiding:
        update["identity_hiding"] = True
    if result.protected_local_only:
        update["external_tracing_enabled"] = False
        update["redacted_preview"] = "[REDACTED_PROTECTED_CASE]"
    return update
