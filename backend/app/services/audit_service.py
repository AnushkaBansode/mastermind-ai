from datetime import datetime, timezone

from sqlalchemy.orm import Session

from app.core.security import ActorRole
from app.db.models import AuditEvent


def write_audit_event(
    db: Session,
    *,
    actor_type: ActorRole,
    actor_id: str,
    action: str,
    entity_type: str,
    entity_id: str,
    reasoning_summary: str,
    result: str,
    agent_name: str | None = None,
    model_version: str | None = None,
    confidence: float | None = None,
    policy_rule: str | None = None,
    input_ref: str | None = None,
    output_ref: str | None = None,
) -> AuditEvent:
    """Persist a structured, inspectable audit record without exposing private reasoning or PII."""
    if actor_type == "AI_SYSTEM":
        agent_name = agent_name or "backend_policy_engine"
        model_version = model_version or "deterministic-v1"

    event = AuditEvent(
        actor_type=actor_type,
        actor_id=actor_id,
        agent_name=agent_name,
        model_version=model_version,
        action=action,
        entity_type=entity_type,
        entity_id=entity_id,
        confidence=confidence,
        reasoning_summary=reasoning_summary.strip(),
        policy_rule=policy_rule,
        input_ref=input_ref,
        output_ref=output_ref,
        result=result,
        timestamp=datetime.now(timezone.utc),
    )
    db.add(event)
    db.flush()
    return event
