import hmac
from datetime import datetime, timedelta, timezone
from typing import Any
from uuid import uuid4

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.agents.intake_state import IntakeMode, SupportedLanguage
from app.core.security import ActorContext
from app.db.models import IntakeSession

DEFAULT_INTAKE_SESSION_TTL_HOURS = 24


def create_intake_session(
    db: Session,
    *,
    actor: ActorContext,
    intake_mode: IntakeMode,
    language_hint: SupportedLanguage,
    external_tracing_enabled: bool = False,
    ttl_hours: int = DEFAULT_INTAKE_SESSION_TTL_HOURS,
) -> IntakeSession:
    """Create a server-authoritative IntakeSession bound to a verified CITIZEN actor.

    Never accepts client-supplied request_id or unverified citizen_session_id values.
    """
    if actor.actor_type != "CITIZEN":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only verified citizen sessions may initiate intake workflows.",
        )

    authoritative_session_id = (actor.session_id or actor.actor_id).strip()
    if not authoritative_session_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Verified citizen session identifier is missing.",
        )

    now = datetime.now(timezone.utc)
    request_id = f"req-{uuid4()}"
    session_row = IntakeSession(
        request_id=request_id,
        citizen_session_id=authoritative_session_id,
        owner_actor_id=actor.actor_id,
        intake_mode=intake_mode,
        language_hint=language_hint,
        status="INITIALIZED",
        clarification_round=0,
        sensitive=False,
        identity_hiding=False,
        external_tracing_enabled=external_tracing_enabled,
        created_at=now,
        updated_at=now,
        expires_at=now + timedelta(hours=ttl_hours),
    )
    db.add(session_row)
    db.commit()
    db.refresh(session_row)
    return session_row


def verify_intake_session_ownership(
    db: Session,
    *,
    request_id: str,
    actor: ActorContext,
    allow_system: bool = False,
) -> IntakeSession:
    """Validate server-side ownership of an intake workflow thread against the caller token."""
    session_row = db.get(IntakeSession, request_id)
    if session_row is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Intake workflow session not found.",
        )

    if session_row.expires_at is not None:
        expires_at = (
            session_row.expires_at.replace(tzinfo=timezone.utc)
            if session_row.expires_at.tzinfo is None
            else session_row.expires_at
        )
        if expires_at < datetime.now(timezone.utc) and session_row.status != "SUBMITTED":
            raise HTTPException(
                status_code=status.HTTP_410_GONE,
                detail="Intake workflow session has expired.",
            )

    if allow_system and actor.actor_type == "AI_SYSTEM":
        return session_row

    if actor.actor_type != "CITIZEN":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Role is not permitted to access this citizen intake workflow.",
        )

    caller_session_id = (actor.session_id or actor.actor_id).strip()
    same_session = hmac.compare_digest(session_row.citizen_session_id, caller_session_id)
    same_actor = hmac.compare_digest(session_row.owner_actor_id, actor.actor_id)
    if not (same_session and same_actor):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Forbidden: intake workflow belongs to another citizen session.",
        )

    return session_row


def read_authorized_checkpoint_state(
    db: Session,
    *,
    compiled_graph: Any,
    request_id: str,
    actor: ActorContext,
    allow_system: bool = False,
) -> dict[str, Any]:
    """Read LangGraph checkpoint state only after strict server-side ownership validation."""
    verify_intake_session_ownership(
        db,
        request_id=request_id,
        actor=actor,
        allow_system=allow_system,
    )
    snapshot = compiled_graph.get_state({"configurable": {"thread_id": request_id}})
    values = getattr(snapshot, "values", None)
    return dict(values) if isinstance(values, dict) else {}
