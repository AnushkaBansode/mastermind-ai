"""Multi-signal duplicate grievance detection and incident grouping service (Layer 4.3).

Combines three explicit, configurable signals:
1. Semantic similarity (local TF-IDF + meaningful issue-token Jaccard overlap).
2. Geographical proximity (normalized taluka + locality matching; masked/unspecified excluded).
3. Temporal proximity (configurable decay window on submission timestamps).

Safety & privacy invariants:
- Never merges, deletes, or overwrites individual Grievance records or timelines.
- Never groups complaints solely because category_id matches.
- Excludes sensitive / identity-hiding grievances from cross-ticket linking & exposure.
- Delegates incident creation and linking to grievance_service.link_grievances_to_incident().
"""

from dataclasses import dataclass
from datetime import datetime, timezone
import re
import time
from typing import Any
import unicodedata

from langchain_core.runnables import RunnableConfig
from pydantic import BaseModel, ConfigDict, Field
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.agents.intake_state import IntakeState, WorkflowStepTraceEntry
from app.core.security import ActorContext
from app.db.models import CaseLink, Grievance
from app.services.audit_service import write_audit_event
from app.services.grievance_service import link_grievances_to_incident

DUPLICATE_MODEL_VERSION = "multi-signal-dup-detector-v1"

_NON_MATCHABLE_LOCATIONS = {
    "",
    "unspecified",
    "unknown",
    "protected",
    "protected (identity masked)",
    "redacted for privacy",
}

_STOPWORDS = frozenset(
    {
        "a",
        "an",
        "and",
        "are",
        "as",
        "at",
        "be",
        "been",
        "by",
        "days",
        "day",
        "for",
        "from",
        "has",
        "have",
        "in",
        "is",
        "it",
        "near",
        "not",
        "of",
        "on",
        "or",
        "problem",
        "reported",
        "since",
        "the",
        "there",
        "this",
        "to",
        "very",
        "was",
        "with",
        "issue",
        "complaint",
    }
)

_GEO_GENERIC_WORDS = frozenset({"road", "rd", "street", "st", "chowk", "ward", "area", "locality", "nagar"})

_LOCALITY_ALIASES: dict[str, str] = {
    "vazirabad": "wazirabad",
    "wazirabad": "wazirabad",
}


@dataclass(frozen=True)
class DuplicateScoringConfig:
    """Configurable weighted scoring and minimum evidence thresholds."""

    semantic_weight: float = 0.55
    geo_weight: float = 0.25
    temporal_weight: float = 0.20
    duplicate_link_threshold: float = 0.70
    candidate_display_threshold: float = 0.50
    min_semantic_threshold: float = 0.32
    min_geo_threshold: float = 0.50
    temporal_window_days: float = 14.0
    max_candidates_scan: int = 100

    def __post_init__(self) -> None:
        weights = (self.semantic_weight, self.geo_weight, self.temporal_weight)
        if any(w < 0.0 for w in weights):
            raise ValueError("Scoring weights must be non-negative.")
        if abs(sum(weights) - 1.0) > 1e-6:
            raise ValueError("Scoring weights must sum to 1.0.")
        for name, val in (
            ("duplicate_link_threshold", self.duplicate_link_threshold),
            ("candidate_display_threshold", self.candidate_display_threshold),
            ("min_semantic_threshold", self.min_semantic_threshold),
            ("min_geo_threshold", self.min_geo_threshold),
        ):
            if not (0.0 <= val <= 1.0):
                raise ValueError(f"{name} must be between 0.0 and 1.0.")
        if self.candidate_display_threshold > self.duplicate_link_threshold:
            raise ValueError("candidate_display_threshold cannot exceed duplicate_link_threshold.")
        if self.temporal_window_days <= 0.0:
            raise ValueError("temporal_window_days must be positive.")
        if self.max_candidates_scan < 1:
            raise ValueError("max_candidates_scan must be at least 1.")


class DuplicateCandidateOut(BaseModel):
    """Explainable duplicate candidate schema aligned with frontend DuplicateCandidate."""

    model_config = ConfigDict(extra="forbid")

    grievance_id: str
    public_reference: str
    similarity_score: float = Field(ge=0.0, le=1.0)
    locality_match: bool
    time_window_match: bool
    combined_score: float = Field(ge=0.0, le=1.0)
    root_incident_id: str | None = None
    explanation: str


def _normalize_location(value: str | None) -> str:
    if not value:
        return ""
    nfkc = unicodedata.normalize("NFKC", value)
    cleaned = re.sub(r"[^a-z0-9\u0900-\u097f\s]", " ", nfkc.lower())
    tokens = [_LOCALITY_ALIASES.get(tok, tok) for tok in cleaned.split()]
    return " ".join(tokens).strip()


def _is_matchable_location(value: str | None) -> bool:
    norm = _normalize_location(value)
    if norm in _NON_MATCHABLE_LOCATIONS:
        return False
    return "protected" not in norm and "masked" not in norm and "redacted" not in norm


def _location_tokens(value: str | None) -> set[str]:
    norm = _normalize_location(value)
    if not norm:
        return set()
    tokens = {tok for tok in norm.split() if tok not in _GEO_GENERIC_WORDS}
    return tokens or set(norm.split())


def _issue_tokens(text: str) -> set[str]:
    nfkc = unicodedata.normalize("NFKC", text)
    cleaned = re.sub(r"[^a-z0-9\u0900-\u097f\s]", " ", nfkc.lower())
    tokens = set()
    for tok in cleaned.split():
        if tok in _STOPWORDS or len(tok) <= 2:
            continue
        # Light suffix normalization so leak/leaking/leaked and pot/potholes match cleanly
        if tok.endswith("ing") and len(tok) > 5:
            tok = tok[:-3]
        elif tok.endswith("ed") and len(tok) > 4:
            tok = tok[:-2]
        elif tok.endswith("s") and len(tok) > 4:
            tok = tok[:-1]
        tokens.add(tok)
    return tokens


def compute_semantic_similarity(text_a: str, text_b: str) -> float:
    """Compute local TF-IDF cosine + normalized issue-token Jaccard similarity."""
    a = unicodedata.normalize("NFKC", text_a or "").strip()
    b = unicodedata.normalize("NFKC", text_b or "").strip()
    if not a or not b:
        return 0.0

    # Filter out generic location words when scoring issue semantics if needed? Keep full complaint semantics:
    vec = TfidfVectorizer(ngram_range=(1, 2), sublinear_tf=True, stop_words="english")
    try:
        mat = vec.fit_transform([a, b])
        tfidf_sim = float(cosine_similarity(mat[0:1], mat[1:2])[0][0])
    except ValueError:
        tfidf_sim = 0.0

    char_vec = TfidfVectorizer(analyzer="char_wb", ngram_range=(3, 5), sublinear_tf=True)
    try:
        cmat = char_vec.fit_transform([a.lower(), b.lower()])
        char_sim = float(cosine_similarity(cmat[0:1], cmat[1:2])[0][0])
    except ValueError:
        char_sim = 0.0

    toks_a = _issue_tokens(a)
    toks_b = _issue_tokens(b)
    if toks_a and toks_b:
        jaccard = len(toks_a & toks_b) / len(toks_a | toks_b)
    else:
        jaccard = 0.0

    combined = (0.45 * tfidf_sim) + (0.25 * char_sim) + (0.30 * jaccard)
    return round(max(0.0, min(1.0, combined)), 4)


def compute_geographical_similarity(
    taluka_a: str | None,
    locality_a: str | None,
    taluka_b: str | None,
    locality_b: str | None,
) -> tuple[float, bool]:
    """Score geographical proximity from taluka/locality while rejecting masked/different localities."""
    if not _is_matchable_location(locality_a) or not _is_matchable_location(locality_b):
        return 0.0, False

    norm_loc_a = _normalize_location(locality_a)
    norm_loc_b = _normalize_location(locality_b)
    norm_tal_a = _normalize_location(taluka_a) if _is_matchable_location(taluka_a) else ""
    norm_tal_b = _normalize_location(taluka_b) if _is_matchable_location(taluka_b) else ""

    talukas_conflict = bool(norm_tal_a and norm_tal_b and norm_tal_a != norm_tal_b)
    if talukas_conflict:
        return 0.0, False

    if norm_loc_a == norm_loc_b:
        return 1.0, True

    toks_a = _location_tokens(locality_a)
    toks_b = _location_tokens(locality_b)
    overlap = toks_a & toks_b
    if overlap:
        union_len = len(toks_a | toks_b)
        score = 0.70 + 0.25 * (len(overlap) / max(1, union_len))
        return round(min(1.0, score), 4), True

    # Same taluka only with distinct locality -> insufficient to trigger duplicate grouping alone
    if norm_tal_a and norm_tal_b and norm_tal_a == norm_tal_b:
        return 0.25, False

    return 0.0, False


def _ensure_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def compute_temporal_similarity(
    dt_a: datetime | None,
    dt_b: datetime | None,
    *,
    window_days: float = 14.0,
) -> tuple[float, bool, float]:
    """Compute linear decay similarity within temporal window; returns (score, in_window, delta_days)."""
    if dt_a is None or dt_b is None or window_days <= 0:
        return 0.0, False, 0.0
    delta_days = abs((_ensure_utc(dt_a) - _ensure_utc(dt_b)).total_seconds()) / 86400.0
    if delta_days > window_days:
        return 0.0, False, round(delta_days, 2)
    score = max(0.0, 1.0 - (delta_days / window_days))
    return round(score, 4), True, round(delta_days, 2)


def _pair_already_linked(db: Session, grievance_id_a: str, grievance_id_b: str) -> CaseLink | None:
    return db.scalar(
        select(CaseLink).where(
            or_(
                (CaseLink.grievance_id == grievance_id_a)
                & (CaseLink.related_grievance_id == grievance_id_b),
                (CaseLink.grievance_id == grievance_id_b)
                & (CaseLink.related_grievance_id == grievance_id_a),
            )
        )
    )


def detect_and_group_duplicates(
    db: Session,
    *,
    grievance: Grievance,
    scoring_config: DuplicateScoringConfig | None = None,
    commit_audit: bool = False,
) -> list[DuplicateCandidateOut]:
    """Evaluate semantic, geographical, and temporal similarity and group duplicates cleanly."""
    cfg = scoring_config or DuplicateScoringConfig()

    if grievance.sensitive or grievance.identity_hiding:
        write_audit_event(
            db,
            actor_type="AI_SYSTEM",
            actor_id="duplicate_detection_agent",
            agent_name="duplicate_detection_agent",
            model_version=DUPLICATE_MODEL_VERSION,
            action="DUPLICATE_CHECK_SKIPPED_SENSITIVE",
            entity_type="grievance",
            entity_id=grievance.grievance_id,
            confidence=None,
            reasoning_summary=(
                "Skipped cross-ticket duplicate grouping to protect sensitive/identity-hiding complainant privacy."
            ),
            policy_rule="SENSITIVE_PRIVACY_PRESERVATION",
            input_ref=grievance.public_reference,
            output_ref="SKIPPED_PROTECTED",
            result="SUCCESS",
        )
        if commit_audit:
            db.commit()
        return []

    target_text = (grievance.normalised_text or grievance.original_text or "").strip()
    candidates = list(
        db.scalars(
            select(Grievance)
            .where(
                Grievance.grievance_id != grievance.grievance_id,
                Grievance.sensitive.is_(False),
                Grievance.identity_hiding.is_(False),
                Grievance.status != "DRAFT",
            )
            .order_by(Grievance.created_at.desc())
            .limit(cfg.max_candidates_scan)
        ).all()
    )

    scored_candidates: list[tuple[Grievance, DuplicateCandidateOut, float, float, float]] = []

    for other in candidates:
        other_text = (other.normalised_text or other.original_text or "").strip()
        sem = compute_semantic_similarity(target_text, other_text)
        geo, locality_match = compute_geographical_similarity(
            grievance.broad_location_taluka,
            grievance.broad_location_locality,
            other.broad_location_taluka,
            other.broad_location_locality,
        )
        temp, time_match, delta_days = compute_temporal_similarity(
            grievance.created_at,
            other.created_at,
            window_days=cfg.temporal_window_days,
        )

        # Require meaningful semantic, geographical, and temporal evidence — never category alone
        if sem < cfg.min_semantic_threshold or geo < cfg.min_geo_threshold or not time_match:
            continue

        combined = round(
            min(
                1.0,
                (cfg.semantic_weight * sem)
                + (cfg.geo_weight * geo)
                + (cfg.temporal_weight * temp),
            ),
            4,
        )
        if combined < cfg.candidate_display_threshold:
            continue

        explanation = (
            f"Semantic similarity {sem:.2f}, geographical proximity {geo:.2f} "
            f"({grievance.broad_location_locality}), temporal delta {delta_days:.1f}d -> "
            f"weighted score {combined:.2f}."
        )
        candidate_out = DuplicateCandidateOut(
            grievance_id=other.grievance_id,
            public_reference=other.public_reference,
            similarity_score=sem,
            locality_match=locality_match,
            time_window_match=time_match,
            combined_score=combined,
            root_incident_id=other.root_incident_id,
            explanation=explanation,
        )
        scored_candidates.append((other, candidate_out, sem, geo, temp))

    scored_candidates.sort(key=lambda item: item[1].combined_score, reverse=True)

    linked_incident_id: str | None = grievance.root_incident_id
    output_candidates: list[DuplicateCandidateOut] = []

    if scored_candidates:
        best_other, best_out, _sem, _geo, _temp = scored_candidates[0]
        if best_out.combined_score >= cfg.duplicate_link_threshold:
            existing_link = _pair_already_linked(db, grievance.grievance_id, best_other.grievance_id)
            if existing_link is not None:
                linked_incident_id = existing_link.root_incident_id or best_other.root_incident_id or grievance.root_incident_id
            else:
                incident = link_grievances_to_incident(
                    db,
                    primary_id_or_ref=best_other.public_reference,
                    duplicate_id_or_ref=grievance.public_reference,
                    similarity_score=best_out.combined_score,
                    explanation=best_out.explanation,
                    actor=ActorContext(actor_type="AI_SYSTEM", actor_id="duplicate_detection_agent"),
                )
                linked_incident_id = incident.incident_id

    for other, cand_out, _sem, _geo, _temp in scored_candidates[:5]:
        db.refresh(other)
        output_candidates.append(
            cand_out.model_copy(
                update={"root_incident_id": other.root_incident_id or linked_incident_id}
            )
        )

    write_audit_event(
        db,
        actor_type="AI_SYSTEM",
        actor_id="duplicate_detection_agent",
        agent_name="duplicate_detection_agent",
        model_version=DUPLICATE_MODEL_VERSION,
        action="DUPLICATE_DETECTION_RUN",
        entity_type="grievance",
        entity_id=grievance.grievance_id,
        confidence=output_candidates[0].combined_score if output_candidates else 0.0,
        reasoning_summary=(
            f"Evaluated {len(candidates)} recent records; found {len(output_candidates)} candidate(s), "
            f"root_incident_id={linked_incident_id or 'NONE'}."
        ),
        policy_rule="BR-06_PRESERVE_DUPLICATE_RECORDS",
        input_ref=grievance.public_reference,
        output_ref=linked_incident_id or "NO_DUPLICATE_GROUP",
        result="SUCCESS",
    )
    if commit_audit:
        db.commit()

    return output_candidates


def build_duplicate_candidates_payload_batch(
    db: Session,
    *,
    grievances: list[Grievance],
    actor_type: str | None = None,
    scoring_config: DuplicateScoringConfig | None = None,
) -> dict[str, list[dict[str, Any]]]:
    """Batch-load CaseLink rows and related grievances in 2 queries (eliminating N+1 lookups)."""
    cfg = scoring_config or DuplicateScoringConfig()
    result_map: dict[str, list[dict[str, Any]]] = {g.grievance_id: [] for g in grievances}
    if not grievances:
        return result_map

    is_privileged = actor_type in {"OFFICER", "SUPERVISOR", "HUMAN_REVIEWER"}
    eligible_ids = [
        g.grievance_id
        for g in grievances
        if is_privileged or not (g.sensitive or g.identity_hiding)
    ]
    if not eligible_ids:
        return result_map

    links = list(
        db.scalars(
            select(CaseLink)
            .where(
                or_(
                    CaseLink.grievance_id.in_(eligible_ids),
                    CaseLink.related_grievance_id.in_(eligible_ids),
                )
            )
            .order_by(CaseLink.similarity_score.desc())
        ).all()
    )
    if not links:
        return result_map

    eligible_set = set(eligible_ids)
    grievance_map: dict[str, Grievance] = {g.grievance_id: g for g in grievances}
    missing_other_ids: set[str] = set()
    for link in links:
        if link.grievance_id in eligible_set and link.related_grievance_id not in grievance_map:
            missing_other_ids.add(link.related_grievance_id)
        if link.related_grievance_id in eligible_set and link.grievance_id not in grievance_map:
            missing_other_ids.add(link.grievance_id)

    if missing_other_ids:
        for other_row in db.scalars(select(Grievance).where(Grievance.grievance_id.in_(missing_other_ids))).all():
            grievance_map[other_row.grievance_id] = other_row

    seen_pairs: dict[str, set[str]] = {gid: set() for gid in eligible_ids}
    for link in links:
        matched_pairs: list[tuple[str, str]] = []
        if link.grievance_id in eligible_set:
            matched_pairs.append((link.grievance_id, link.related_grievance_id))
        if link.related_grievance_id in eligible_set and link.related_grievance_id != link.grievance_id:
            matched_pairs.append((link.related_grievance_id, link.grievance_id))

        for target_id, other_id in matched_pairs:
            if other_id in seen_pairs[target_id]:
                continue
            target_g = grievance_map.get(target_id)
            other_g = grievance_map.get(other_id)
            if target_g is None or other_g is None:
                continue
            if (other_g.sensitive or other_g.identity_hiding) and not is_privileged:
                continue
            seen_pairs[target_id].add(other_id)
            _, loc_match = compute_geographical_similarity(
                target_g.broad_location_taluka,
                target_g.broad_location_locality,
                other_g.broad_location_taluka,
                other_g.broad_location_locality,
            )
            _, time_match, _ = compute_temporal_similarity(
                target_g.created_at,
                other_g.created_at,
                window_days=cfg.temporal_window_days,
            )
            result_map[target_id].append(
                DuplicateCandidateOut(
                    grievance_id=other_g.grievance_id,
                    public_reference=other_g.public_reference,
                    similarity_score=round(float(link.similarity_score), 4),
                    locality_match=loc_match,
                    time_window_match=time_match,
                    combined_score=round(float(link.similarity_score), 4),
                    root_incident_id=link.root_incident_id or target_g.root_incident_id,
                    explanation=link.explanation,
                ).model_dump()
            )
    return result_map


def build_duplicate_candidates_payload_for_grievance(
    db: Session,
    *,
    grievance: Grievance,
    actor_type: str | None = None,
) -> list[dict[str, Any]]:
    """Load persisted CaseLink rows in either direction without exposing sensitive cases."""
    return build_duplicate_candidates_payload_batch(
        db,
        grievances=[grievance],
        actor_type=actor_type,
    ).get(grievance.grievance_id, [])


def duplicate_detection_node(
    state: IntakeState,
    config: RunnableConfig | None = None,
) -> dict[str, Any]:
    """LangGraph post-confirmation node running multi-signal duplicate detection & incident grouping."""
    started = time.perf_counter()
    configurable = (config or {}).get("configurable", {})
    db: Session | None = configurable.get("db")
    scoring_config: DuplicateScoringConfig | None = configurable.get("duplicate_scoring_config")
    grievance_id = state.get("grievance_id")

    candidates_payload: list[dict[str, Any]] = []
    root_incident_id: str | None = None
    dup_ok = True
    summary_text = ""
    if db is not None and grievance_id:
        try:
            grievance = db.get(Grievance, str(grievance_id))
            if grievance is not None:
                detected = detect_and_group_duplicates(
                    db,
                    grievance=grievance,
                    scoring_config=scoring_config,
                    commit_audit=False,
                )
                db.commit()
                db.refresh(grievance)
                root_incident_id = grievance.root_incident_id
                candidates_payload = [c.model_dump() for c in detected]
        except Exception as exc:
            dup_ok = False
            db.rollback()
            summary_text = f"Duplicate check degraded cleanly ({type(exc).__name__}); grievance preserved."

    if not summary_text:
        summary_text = (
            f"Checked recent complaints; {len(candidates_payload)} candidate(s)"
            + (f", grouped under incident {root_incident_id}." if root_incident_id else ".")
        )

    duration_ms = int((time.perf_counter() - started) * 1000)
    return {
        "duplicate_candidates": candidates_payload,
        "root_incident_id": root_incident_id,
        "duplicate_check_complete": dup_ok,
        "workflow_trace": [
            WorkflowStepTraceEntry(
                node_name="duplicate_detection",
                status="completed",
                summary=summary_text,
                confidence=candidates_payload[0]["combined_score"] if candidates_payload else None,
                duration_ms=duration_ms,
                timestamp=datetime.now(timezone.utc).isoformat(),
            ).model_dump()
        ],
    }
