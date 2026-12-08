from dataclasses import dataclass
from typing import Literal

from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.models import CategoryMaster


@dataclass(frozen=True)
class PolicyEvaluation:
    """Deterministic outcome from evaluating a grievance against Category Master."""

    decision: Literal["AUTO_ELIGIBLE", "HUMAN_REVIEW", "BLOCKED"]
    reason_codes: list[str]
    sensitive: bool
    identity_hiding: bool
    auto_close_blocked: bool
    human_review_required: bool
    responsible_department_id: str | None
    default_assignee: str | None
    sla_days: int | None
    explanation: str


def evaluate_category_policy(
    db: Session,
    category_id: str | None,
    confidence: float,
) -> PolicyEvaluation:
    """Evaluate policy gates deterministically using Category Master as source of truth."""
    category = db.get(CategoryMaster, category_id) if category_id else None

    if category is None:
        return PolicyEvaluation(
            decision="HUMAN_REVIEW",
            reason_codes=["CATEGORY_UNRESOLVED"],
            sensitive=False,
            identity_hiding=False,
            auto_close_blocked=True,
            human_review_required=True,
            responsible_department_id=None,
            default_assignee=None,
            sla_days=None,
            explanation="Category could not be resolved from Category Master; mandatory human review required.",
        )

    reason_codes: list[str] = []
    human_review = False
    auto_close_blocked = False

    if category.sensitive or not category.auto_resolution_allowed:
        reason_codes.append("SENSITIVE_CASE")
        human_review = True
        auto_close_blocked = True

    if category.identity_hiding:
        reason_codes.append("IDENTITY_HIDING_ENABLED")
        human_review = True

    if confidence < settings.confidence_threshold:
        reason_codes.append("LOW_CONFIDENCE")
        human_review = True

    if human_review:
        return PolicyEvaluation(
            decision="HUMAN_REVIEW",
            reason_codes=reason_codes,
            sensitive=category.sensitive,
            identity_hiding=category.identity_hiding,
            auto_close_blocked=auto_close_blocked,
            human_review_required=True,
            responsible_department_id=category.responsible_department_id,
            default_assignee=category.default_assignee,
            sla_days=category.sla_days,
            explanation=(
                f"Deterministic policy gate routed {category.category_id} to human review "
                f"({', '.join(reason_codes)}). {category.policy_note}"
            ),
        )

    return PolicyEvaluation(
        decision="AUTO_ELIGIBLE",
        reason_codes=["POLICY_CHECKS_PASSED"],
        sensitive=False,
        identity_hiding=False,
        auto_close_blocked=False,
        human_review_required=False,
        responsible_department_id=category.responsible_department_id,
        default_assignee=category.default_assignee,
        sla_days=category.sla_days,
        explanation=(
            f"Category {category.category_id} resolved from Category Master "
            f"(department={category.responsible_department_id}, sla_days={category.sla_days})."
        ),
    )


def redact_sensitive_text(identity_hiding: bool, value: str, fallback: str = "Protected (Identity Masked)") -> str:
    """Suppress identifying location/session details when identity_hiding policy applies."""
    if identity_hiding:
        return fallback
    return value
