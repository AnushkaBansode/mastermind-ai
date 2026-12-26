from contextlib import contextmanager
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
import hmac
import os
import threading
from typing import Any, Callable, Iterator
from uuid import uuid4

from fastapi import HTTPException, status
from sqlalchemy import select, update
from sqlalchemy.orm import Session, sessionmaker

from app.agents.intake_state import IntakeMode, SupportedLanguage
from app.core.security import ActorContext
from app.db.models import Grievance, IntakeSession

DEFAULT_INTAKE_SESSION_TTL_HOURS = 24
DEFAULT_INTAKE_LEASE_TTL_SECONDS = 60.0
DEFAULT_INTAKE_LEASE_RENEW_INTERVAL_SECONDS = 15.0

_SESSION_LOCKS_GUARD = threading.Lock()
_LOCAL_SESSION_LOCKS: dict[str, tuple[int, threading.RLock]] = {}


class IntakeLeaseLostError(HTTPException):
    """Raised when an intake worker no longer owns the active fenced lease."""

    def __init__(
        self,
        detail: str = "Intake session lease was lost, expired, or superseded by another request.",
    ) -> None:
        super().__init__(status_code=status.HTTP_409_CONFLICT, detail=detail)


@dataclass(frozen=True)
class IntakeClarificationLease:
    """Durable fenced lease metadata granted for one clarification turn."""

    request_id: str
    lease_token: str
    lease_owner: str
    lease_expires_at: datetime
    prior_status: str
    current_round: int
    language_hint: str
    sensitive: bool
    identity_hiding: bool
    recovered_stale_lease: bool


@dataclass(frozen=True)
class IntakeConfirmationLease:
    """Durable fenced lease metadata (or replay resolution) for confirmation."""

    lease_status: str  # "ACQUIRED" | "ALREADY_CONFIRMED"
    request_id: str
    existing_grievance_id: str | None
    prior_status: str
    lease_token: str | None
    lease_owner: str | None
    lease_expires_at: datetime | None
    language_hint: str
    sensitive: bool
    identity_hiding: bool
    recovered_stale_lease: bool


@contextmanager
def acquire_intake_session_process_lock(request_id: str) -> Iterator[None]:
    """Serialize in-process critical sections per request_id cleanly without unbounded map growth."""
    with _SESSION_LOCKS_GUARD:
        entry = _LOCAL_SESSION_LOCKS.get(request_id)
        if entry is None:
            lock = threading.RLock()
            _LOCAL_SESSION_LOCKS[request_id] = (1, lock)
        else:
            count, lock = entry
            _LOCAL_SESSION_LOCKS[request_id] = (count + 1, lock)

    try:
        with lock:
            yield
    finally:
        with _SESSION_LOCKS_GUARD:
            cur = _LOCAL_SESSION_LOCKS.get(request_id)
            if cur is not None:
                count, active_lock = cur
                if count <= 1:
                    _LOCAL_SESSION_LOCKS.pop(request_id, None)
                else:
                    _LOCAL_SESSION_LOCKS[request_id] = (count - 1, active_lock)


def _is_postgresql_session(db: Session) -> bool:
    return bool(getattr(db, "bind", None) is not None and db.bind.dialect.name == "postgresql")


def _as_utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _default_lease_owner() -> str:
    return f"worker-pid-{os.getpid()}-tid-{threading.get_ident()}"[:128]


def _legitimate_prior_status(session_row: IntakeSession, fallback: str) -> str:
    if session_row.status in {"CLARIFYING", "CONFIRMING"}:
        if session_row.prior_status and session_row.prior_status not in {"CLARIFYING", "CONFIRMING"}:
            return session_row.prior_status
        return fallback
    return session_row.status


def _is_lease_expired(
    session_row: IntakeSession,
    *,
    now: datetime,
    lease_ttl_seconds: float,
) -> bool:
    lease_exp = _as_utc(session_row.lease_expires_at)
    if lease_exp is not None:
        return lease_exp <= now
    updated_at = _as_utc(session_row.updated_at)
    if updated_at is None:
        return True
    return (updated_at + timedelta(seconds=lease_ttl_seconds)) <= now


def _validate_session_row_access(
    session_row: IntakeSession | None,
    *,
    actor: ActorContext,
    allow_system: bool = False,
    now: datetime | None = None,
) -> IntakeSession:
    if session_row is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Intake workflow session not found.",
        )

    current_now = now or datetime.now(timezone.utc)
    expires_at = _as_utc(session_row.expires_at)
    if expires_at is not None and expires_at < current_now and session_row.status != "SUBMITTED":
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
        lease_token=None,
        lease_expires_at=None,
        lease_owner=None,
        prior_status=None,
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
    return _validate_session_row_access(session_row, actor=actor, allow_system=allow_system)


def lock_intake_session_for_update(
    db: Session,
    *,
    request_id: str,
    actor: ActorContext,
    allow_system: bool = False,
    now: datetime | None = None,
) -> IntakeSession:
    """Acquire PostgreSQL SELECT FOR UPDATE lock (or SQLite equivalent) and validate session ownership."""
    if _is_postgresql_session(db):
        session_row = db.scalar(
            select(IntakeSession)
            .where(IntakeSession.request_id == request_id)
            .with_for_update()
        )
    else:
        session_row = db.get(IntakeSession, request_id)
    return _validate_session_row_access(
        session_row,
        actor=actor,
        allow_system=allow_system,
        now=now,
    )


def _self_heal_existing_grievance_if_present(
    db: Session,
    session_row: IntakeSession,
    *,
    idempotency_key: str | None = None,
    now: datetime,
) -> str | None:
    if session_row.grievance_id is not None:
        return session_row.grievance_id

    candidate_keys = [session_row.request_id]
    if idempotency_key and idempotency_key != session_row.request_id:
        candidate_keys.append(idempotency_key)

    existing_g = db.scalar(
        select(Grievance).where(
            Grievance.idempotency_key.in_(candidate_keys),
            Grievance.citizen_session_id == session_row.citizen_session_id,
        )
    )
    if existing_g is None:
        return None

    session_row.grievance_id = existing_g.grievance_id
    session_row.status = "SUBMITTED"
    session_row.lease_token = None
    session_row.lease_expires_at = None
    session_row.lease_owner = None
    session_row.prior_status = None
    session_row.updated_at = now
    db.commit()
    return existing_g.grievance_id


def acquire_intake_clarification_lease(
    db: Session,
    *,
    request_id: str,
    actor: ActorContext,
    expected_turn: int | None = None,
    checkpoint_turn: int | None = None,
    lease_ttl_seconds: float = DEFAULT_INTAKE_LEASE_TTL_SECONDS,
    lease_owner: str | None = None,
    now: datetime | None = None,
) -> IntakeClarificationLease:
    """Atomically claim or safely recover a fenced clarification lease, then close the DB session."""
    current_now = now or datetime.now(timezone.utc)
    with acquire_intake_session_process_lock(request_id):
        try:
            session_row = lock_intake_session_for_update(
                db,
                request_id=request_id,
                actor=actor,
                now=current_now,
            )
            if session_row.status == "SUBMITTED" or session_row.grievance_id is not None:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="Cannot clarify an intake session that has already been confirmed and submitted.",
                )

            recovered_stale = False
            if session_row.status == "CONFIRMING":
                if _self_heal_existing_grievance_if_present(db, session_row, now=current_now) is not None:
                    raise HTTPException(
                        status_code=status.HTTP_409_CONFLICT,
                        detail="Cannot clarify an intake session that has already been confirmed and submitted.",
                    )
                if not _is_lease_expired(session_row, now=current_now, lease_ttl_seconds=lease_ttl_seconds):
                    raise HTTPException(
                        status_code=status.HTTP_409_CONFLICT,
                        detail="Cannot clarify an intake session while confirmation is in progress.",
                    )
                recovered_stale = True
            elif session_row.status == "CLARIFYING":
                if not _is_lease_expired(session_row, now=current_now, lease_ttl_seconds=lease_ttl_seconds):
                    raise HTTPException(
                        status_code=status.HTTP_409_CONFLICT,
                        detail="A clarification response is already being processed for this intake session.",
                    )
                recovered_stale = True

            current_round = int(session_row.clarification_round or 0)
            if checkpoint_turn is not None and checkpoint_turn > current_round:
                if not recovered_stale:
                    raise HTTPException(
                        status_code=status.HTTP_409_CONFLICT,
                        detail="Stale clarification state detected against a newer checkpoint turn.",
                    )
                # Reconcile prior crashed turn already committed in LangGraph checkpointer before Scope 3 sync.
                current_round = int(checkpoint_turn)
                session_row.clarification_round = current_round

            if expected_turn is not None and expected_turn != current_round:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="Stale clarification request: intake session has already advanced to a newer turn.",
                )

            prior_status = _legitimate_prior_status(session_row, "CLARIFICATION_REQUIRED")
            language_hint = session_row.language_hint
            sensitive = bool(session_row.sensitive)
            identity_hiding = bool(session_row.identity_hiding)
            new_token = str(uuid4())
            owner = (lease_owner or _default_lease_owner())[:128]
            expires_at = current_now + timedelta(seconds=lease_ttl_seconds)

            session_row.status = "CLARIFYING"
            session_row.prior_status = prior_status
            session_row.lease_token = new_token
            session_row.lease_owner = owner
            session_row.lease_expires_at = expires_at
            session_row.updated_at = current_now
            db.commit()
            return IntakeClarificationLease(
                request_id=request_id,
                lease_token=new_token,
                lease_owner=owner,
                lease_expires_at=expires_at,
                prior_status=prior_status,
                current_round=current_round,
                language_hint=language_hint,
                sensitive=sensitive,
                identity_hiding=identity_hiding,
                recovered_stale_lease=recovered_stale,
            )
        except Exception:
            db.rollback()
            raise
        finally:
            db.close()


def acquire_intake_confirmation_lease(
    db: Session,
    *,
    request_id: str,
    actor: ActorContext,
    idempotency_key: str | None = None,
    lease_ttl_seconds: float = DEFAULT_INTAKE_LEASE_TTL_SECONDS,
    lease_owner: str | None = None,
    now: datetime | None = None,
) -> IntakeConfirmationLease:
    """Atomically claim or safely recover a fenced confirmation lease, or resolve existing grievance."""
    current_now = now or datetime.now(timezone.utc)
    with acquire_intake_session_process_lock(request_id):
        try:
            session_row = lock_intake_session_for_update(
                db,
                request_id=request_id,
                actor=actor,
                now=current_now,
            )
            existing_gid = _self_heal_existing_grievance_if_present(
                db,
                session_row,
                idempotency_key=idempotency_key,
                now=current_now,
            )
            if existing_gid is not None:
                return IntakeConfirmationLease(
                    lease_status="ALREADY_CONFIRMED",
                    request_id=request_id,
                    existing_grievance_id=existing_gid,
                    prior_status=session_row.status,
                    lease_token=None,
                    lease_owner=None,
                    lease_expires_at=None,
                    language_hint=session_row.language_hint,
                    sensitive=bool(session_row.sensitive),
                    identity_hiding=bool(session_row.identity_hiding),
                    recovered_stale_lease=False,
                )

            if session_row.status == "SUBMITTED":
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="Intake session is already marked submitted.",
                )

            recovered_stale = False
            if session_row.status == "CONFIRMING":
                if not _is_lease_expired(session_row, now=current_now, lease_ttl_seconds=lease_ttl_seconds):
                    raise HTTPException(
                        status_code=status.HTTP_409_CONFLICT,
                        detail="Intake confirmation is already in progress for this session.",
                    )
                recovered_stale = True
            elif session_row.status == "CLARIFYING":
                if not _is_lease_expired(session_row, now=current_now, lease_ttl_seconds=lease_ttl_seconds):
                    raise HTTPException(
                        status_code=status.HTTP_409_CONFLICT,
                        detail="Cannot confirm intake while a clarification turn is currently processing.",
                    )
                recovered_stale = True

            prior_status = _legitimate_prior_status(session_row, "AWAITING_CONFIRMATION")
            language_hint = session_row.language_hint
            sensitive = bool(session_row.sensitive)
            identity_hiding = bool(session_row.identity_hiding)
            new_token = str(uuid4())
            owner = (lease_owner or _default_lease_owner())[:128]
            expires_at = current_now + timedelta(seconds=lease_ttl_seconds)

            session_row.status = "CONFIRMING"
            session_row.prior_status = prior_status
            session_row.lease_token = new_token
            session_row.lease_owner = owner
            session_row.lease_expires_at = expires_at
            session_row.updated_at = current_now
            db.commit()
            return IntakeConfirmationLease(
                lease_status="ACQUIRED",
                request_id=request_id,
                existing_grievance_id=None,
                prior_status=prior_status,
                lease_token=new_token,
                lease_owner=owner,
                lease_expires_at=expires_at,
                language_hint=language_hint,
                sensitive=sensitive,
                identity_hiding=identity_hiding,
                recovered_stale_lease=recovered_stale,
            )
        except Exception:
            db.rollback()
            raise
        finally:
            db.close()


def renew_intake_lease(
    session_or_factory: Session | Callable[[], Session],
    *,
    request_id: str,
    lease_token: str,
    lease_ttl_seconds: float = DEFAULT_INTAKE_LEASE_TTL_SECONDS,
    now: datetime | None = None,
) -> datetime | None:
    """Conditionally extend lease_expires_at ONLY while lease_token still owns an in-flight lease."""
    current_now = now or datetime.now(timezone.utc)
    new_expires_at = current_now + timedelta(seconds=lease_ttl_seconds)
    owned_db: Session | None = None
    if isinstance(session_or_factory, Session):
        db = session_or_factory
    else:
        owned_db = session_or_factory()
        db = owned_db

    with acquire_intake_session_process_lock(request_id):
        try:
            stmt = (
                update(IntakeSession)
                .where(
                    IntakeSession.request_id == request_id,
                    IntakeSession.lease_token == lease_token,
                    IntakeSession.status.in_(("CLARIFYING", "CONFIRMING")),
                    IntakeSession.grievance_id.is_(None),
                )
                .values(lease_expires_at=new_expires_at, updated_at=current_now)
            )
            result = db.execute(stmt)
            db.commit()
            if int(result.rowcount or 0) == 1:
                return new_expires_at
            return None
        except Exception:
            db.rollback()
            raise
        finally:
            db.close()


class IntakeLeaseHeartbeat:
    """Background lease renewal helper that extends active leases without holding a DB session."""

    def __init__(
        self,
        session_factory: Callable[[], Session],
        *,
        request_id: str,
        lease_token: str | None,
        lease_ttl_seconds: float,
        renew_interval_seconds: float,
    ) -> None:
        self._session_factory = session_factory
        self._request_id = request_id
        self._lease_token = lease_token
        self._lease_ttl_seconds = lease_ttl_seconds
        self._renew_interval_seconds = renew_interval_seconds
        self._stop_event = threading.Event()
        self.lease_lost_event = threading.Event()
        self._thread: threading.Thread | None = None

    def _run(self) -> None:
        assert self._lease_token is not None
        while not self._stop_event.wait(self._renew_interval_seconds):
            try:
                renewed = renew_intake_lease(
                    self._session_factory,
                    request_id=self._request_id,
                    lease_token=self._lease_token,
                    lease_ttl_seconds=self._lease_ttl_seconds,
                )
                if renewed is None:
                    self.lease_lost_event.set()
                    return
            except Exception:
                # Transient errors must not crash the daemon thread; lease expiry enforces upper bound.
                pass

    def __enter__(self) -> "IntakeLeaseHeartbeat":
        if (
            self._lease_token
            and self._lease_ttl_seconds > 0
            and self._renew_interval_seconds > 0
            and self._renew_interval_seconds < self._lease_ttl_seconds
        ):
            self._thread = threading.Thread(
                target=self._run,
                name=f"intake-lease-hb-{self._request_id[:12]}",
                daemon=True,
            )
            self._thread.start()
        return self

    def __exit__(self, *_args: object) -> None:
        self._stop_event.set()
        if self._thread is not None:
            self._thread.join(timeout=2.0)


def assert_intake_lease_owner(
    db: Session,
    *,
    request_id: str,
    lease_token: str,
    expected_statuses: tuple[str, ...] = ("CLARIFYING", "CONFIRMING"),
    allow_expired: bool = False,
    now: datetime | None = None,
) -> IntakeSession:
    """Lock IntakeSession and verify caller still holds the authoritative lease_token."""
    current_now = now or datetime.now(timezone.utc)
    if _is_postgresql_session(db):
        session_row = db.scalar(
            select(IntakeSession)
            .where(IntakeSession.request_id == request_id)
            .with_for_update()
        )
    else:
        session_row = db.get(IntakeSession, request_id)

    if session_row is None:
        raise IntakeLeaseLostError("Intake workflow session not found.")

    if not session_row.lease_token or not hmac.compare_digest(session_row.lease_token, lease_token):
        raise IntakeLeaseLostError("Intake lease ownership was superseded by another worker.")

    if session_row.status not in expected_statuses:
        raise IntakeLeaseLostError(
            f"Intake lease is no longer active for operation (current status={session_row.status})."
        )

    if not allow_expired and session_row.status in {"CLARIFYING", "CONFIRMING"}:
        lease_exp = _as_utc(session_row.lease_expires_at)
        if lease_exp is not None and lease_exp <= current_now:
            raise IntakeLeaseLostError("Intake lease expired before worker finished execution.")

    return session_row


def verify_intake_lease_for_checkpoint_write(
    db_bind: Any,
    *,
    request_id: str,
    lease_token: str,
    expected_statuses: tuple[str, ...] = ("CLARIFYING", "CONFIRMING", "SUBMITTED"),
    now: datetime | None = None,
) -> None:
    """Verify fenced lease ownership against a SQLAlchemy bind before checkpoint persistence."""
    if db_bind is None:
        raise IntakeLeaseLostError("Missing database bind for checkpoint lease verification.")

    LocalSession = sessionmaker(bind=db_bind, autoflush=False, autocommit=False, future=True)
    with LocalSession() as db:
        try:
            assert_intake_lease_owner(
                db,
                request_id=request_id,
                lease_token=lease_token,
                expected_statuses=expected_statuses,
                now=now,
            )
            db.commit()
        except Exception:
            db.rollback()
            raise


def commit_fenced_clarification_sync(
    db: Session,
    *,
    request_id: str,
    actor: ActorContext,
    lease_token: str,
    expected_round: int,
    state_values: dict[str, Any],
    trace_enabled: bool | None = None,
    audit_fn: Callable[[Session], None] | None = None,
    now: datetime | None = None,
) -> IntakeSession:
    """Verify fenced clarification lease ownership under lock, commit state sync, and clear lease."""
    current_now = now or datetime.now(timezone.utc)
    with acquire_intake_session_process_lock(request_id):
        session_row = lock_intake_session_for_update(
            db,
            request_id=request_id,
            actor=actor,
            now=current_now,
        )
        assert_intake_lease_owner(
            db,
            request_id=request_id,
            lease_token=lease_token,
            expected_statuses=("CLARIFYING",),
            now=current_now,
        )
        if session_row.grievance_id is not None:
            raise IntakeLeaseLostError("Intake session has already been submitted.")

        actual_turn = int(state_values.get("clarification_turn_count", expected_round + 1))
        if actual_turn < expected_round:
            raise IntakeLeaseLostError("Stale clarification state detected; please refresh your intake session.")

        if audit_fn is not None:
            audit_fn(db)

        session_row.status = str(state_values.get("status") or session_row.prior_status or session_row.status)
        session_row.clarification_round = int(
            state_values.get(
                "clarification_turn_count",
                state_values.get("clarification_round", session_row.clarification_round),
            )
        )
        session_row.sensitive = bool(state_values.get("sensitive", session_row.sensitive))
        session_row.identity_hiding = bool(state_values.get("identity_hiding", session_row.identity_hiding))
        if session_row.sensitive or session_row.identity_hiding:
            session_row.external_tracing_enabled = False
        elif trace_enabled is not None:
            session_row.external_tracing_enabled = trace_enabled
        session_row.lease_token = None
        session_row.lease_expires_at = None
        session_row.lease_owner = None
        session_row.prior_status = None
        session_row.updated_at = current_now
        db.commit()
        db.refresh(session_row)
        return session_row


def release_completed_confirmation_lease(
    db: Session,
    *,
    request_id: str,
    lease_token: str,
    now: datetime | None = None,
) -> None:
    """Clear ephemeral lease metadata once confirmation and post-confirm persistence complete."""
    current_now = now or datetime.now(timezone.utc)
    with acquire_intake_session_process_lock(request_id):
        try:
            stmt = (
                update(IntakeSession)
                .where(
                    IntakeSession.request_id == request_id,
                    IntakeSession.lease_token == lease_token,
                    IntakeSession.status == "SUBMITTED",
                )
                .values(
                    lease_token=None,
                    lease_expires_at=None,
                    lease_owner=None,
                    prior_status=None,
                    updated_at=current_now,
                )
            )
            db.execute(stmt)
            db.commit()
        except Exception:
            db.rollback()
        finally:
            db.close()


def restore_intake_session_status_if_locked(
    db: Session,
    *,
    request_id: str,
    expected_inflight_status: str,
    restore_status: str,
    lease_token: str | None = None,
    now: datetime | None = None,
) -> bool:
    """Safely revert an in-flight lease status ONLY when this worker's lease_token still owns it."""
    current_now = now or datetime.now(timezone.utc)
    try:
        db.rollback()
    except Exception:
        pass
    with acquire_intake_session_process_lock(request_id):
        try:
            if _is_postgresql_session(db):
                session_row = db.scalar(
                    select(IntakeSession)
                    .where(IntakeSession.request_id == request_id)
                    .with_for_update()
                )
            else:
                session_row = db.get(IntakeSession, request_id)
            if (
                session_row is not None
                and session_row.grievance_id is None
                and session_row.status == expected_inflight_status
                and (
                    lease_token is None
                    or (session_row.lease_token is not None and hmac.compare_digest(session_row.lease_token, lease_token))
                )
            ):
                legit_restore = (
                    session_row.prior_status
                    if session_row.prior_status and session_row.prior_status not in {"CLARIFYING", "CONFIRMING"}
                    else restore_status
                )
                session_row.status = legit_restore
                session_row.lease_token = None
                session_row.lease_expires_at = None
                session_row.lease_owner = None
                session_row.prior_status = None
                session_row.updated_at = current_now
                db.commit()
                return True
            return False
        except Exception:
            db.rollback()
            return False
        finally:
            db.close()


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
