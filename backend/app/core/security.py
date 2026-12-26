import base64
import hashlib
import hmac
import json
import secrets
import time
from datetime import datetime, timedelta, timezone
from dataclasses import dataclass
from typing import Any, Callable, Literal
from uuid import uuid4

from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import Settings, settings
from app.db.models import CitizenAccount, CitizenPasswordResetToken

ActorRole = Literal["CITIZEN", "OFFICER", "SUPERVISOR", "HUMAN_REVIEWER", "AI_SYSTEM"]
StaffRole = Literal["OFFICER", "SUPERVISOR", "HUMAN_REVIEWER"]
VALID_ROLES: set[str] = {"CITIZEN", "OFFICER", "SUPERVISOR", "HUMAN_REVIEWER", "AI_SYSTEM"}
STAFF_ROLES: frozenset[str] = frozenset({"OFFICER", "SUPERVISOR", "HUMAN_REVIEWER"})

_bearer_scheme = HTTPBearer(auto_error=False)


@dataclass(frozen=True)
class ActorContext:
    """Verified authenticated actor executing a backend operation."""

    actor_type: ActorRole
    actor_id: str
    department_id: str | None = None
    session_id: str | None = None


def _b64url_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64url_decode(segment: str) -> bytes:
    padding = "=" * (-len(segment) % 4)
    return base64.urlsafe_b64decode(segment + padding)


def create_access_token(
    actor_type: ActorRole,
    actor_id: str,
    department_id: str | None = None,
    session_id: str | None = None,
    ttl_seconds: int = 3600,
    auth_secret: str | None = None,
) -> str:
    """Create a signed HMAC-SHA256 bearer token for RBAC enforcement."""
    if actor_type not in VALID_ROLES:
        raise ValueError(f"Unsupported actor role: {actor_type}")

    now = int(time.time())
    payload = {
        "sub": actor_id,
        "role": actor_type,
        "dept": department_id,
        "sid": session_id,
        "iat": now,
        "exp": now + ttl_seconds,
    }
    secret = (auth_secret or settings.resolved_auth_secret()).encode("utf-8")
    header_b64 = _b64url_encode(json.dumps({"alg": "HS256", "typ": "JWT"}, separators=(",", ":")).encode("utf-8"))
    payload_b64 = _b64url_encode(json.dumps(payload, separators=(",", ":")).encode("utf-8"))
    signing_input = f"{header_b64}.{payload_b64}".encode("ascii")
    signature = hmac.new(
        secret,
        signing_input,
        hashlib.sha256,
    ).digest()
    return f"{header_b64}.{payload_b64}.{_b64url_encode(signature)}"


def verify_access_token(token: str, *, auth_secret: str | None = None) -> ActorContext:
    """Verify HMAC-SHA256 bearer token signature, expiry, and role."""
    parts = token.split(".")
    if len(parts) != 3:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication token format.",
        )

    header_b64, payload_b64, sig_b64 = parts
    signing_input = f"{header_b64}.{payload_b64}".encode("ascii")
    secret = (auth_secret or settings.resolved_auth_secret()).encode("utf-8")
    expected_sig = hmac.new(
        secret,
        signing_input,
        hashlib.sha256,
    ).digest()

    try:
        provided_sig = _b64url_decode(sig_b64)
        payload = json.loads(_b64url_decode(payload_b64).decode("utf-8"))
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Malformed authentication token.",
        ) from exc

    if not hmac.compare_digest(expected_sig, provided_sig):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication signature.",
        )

    if int(payload.get("exp", 0)) < int(time.time()):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication token has expired.",
        )

    role = payload.get("role")
    sub = payload.get("sub")
    if role not in VALID_ROLES or not isinstance(sub, str) or not sub.strip():
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid actor claims in token.",
        )

    return ActorContext(
        actor_type=role,
        actor_id=sub,
        department_id=payload.get("dept"),
        session_id=payload.get("sid"),
    )


def _active_auth_secret(request: Request) -> str:
    app_settings = getattr(request.app.state, "settings", None)
    if isinstance(app_settings, Settings):
        return app_settings.resolved_auth_secret()
    return settings.resolved_auth_secret()


def get_current_actor(
    request: Request,
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer_scheme),
) -> ActorContext:
    """Require a valid signed bearer token on protected endpoints."""
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required. Provide a valid Bearer token.",
        )
    return verify_access_token(credentials.credentials, auth_secret=_active_auth_secret(request))


def get_optional_actor(
    request: Request,
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer_scheme),
) -> ActorContext | None:
    """Allow optional authentication where citizen public lookup is permitted with masking."""
    if credentials is None:
        return None
    if credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication scheme.",
        )
    return verify_access_token(credentials.credentials, auth_secret=_active_auth_secret(request))


def require_roles(*allowed_roles: ActorRole) -> Callable[[ActorContext], ActorContext]:
    """Enforce backend role-based access control for protected operations."""
    allowed = set(allowed_roles)

    def _dependency(actor: ActorContext = Depends(get_current_actor)) -> ActorContext:
        if actor.actor_type not in allowed:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Role '{actor.actor_type}' is not authorised for this operation.",
            )
        return actor

    return _dependency


def hash_password(password: str, *, iterations: int = 200_000) -> str:
    """Hash a staff credential using PBKDF2-HMAC-SHA256 with a cryptographic random salt."""
    if not password:
        raise ValueError("Password cannot be empty.")
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, iterations)
    return f"pbkdf2_sha256${iterations}${_b64url_encode(salt)}${_b64url_encode(digest)}"


def verify_password(plain_password: str, stored_secret: str) -> bool:
    """Constant-time credential verification supporting PBKDF2-SHA256, scrypt, and env secrets."""
    if not plain_password or not stored_secret:
        return False
    secret_str = stored_secret.strip()
    if not secret_str:
        return False

    if secret_str.startswith("pbkdf2_sha256$"):
        parts = secret_str.split("$")
        if len(parts) != 4:
            return False
        try:
            iterations = int(parts[1])
            salt = _b64url_decode(parts[2])
            expected = _b64url_decode(parts[3])
        except Exception:
            return False
        candidate = hashlib.pbkdf2_hmac("sha256", plain_password.encode("utf-8"), salt, iterations)
        return hmac.compare_digest(candidate, expected)

    if secret_str.startswith("scrypt$"):
        parts = secret_str.split("$")
        if len(parts) != 6:
            return False
        try:
            n_val, r_val, p_val = int(parts[1]), int(parts[2]), int(parts[3])
            salt = _b64url_decode(parts[4])
            expected = _b64url_decode(parts[5])
        except Exception:
            return False
        candidate = hashlib.scrypt(
            plain_password.encode("utf-8"),
            salt=salt,
            n=n_val,
            r=r_val,
            p=p_val,
            dklen=len(expected),
        )
        return hmac.compare_digest(candidate, expected)

    return hmac.compare_digest(plain_password.encode("utf-8"), secret_str.encode("utf-8"))


def create_citizen_session_context() -> ActorContext:
    """Generate a server-authoritative anonymous citizen identity and session ID."""
    return ActorContext(
        actor_type="CITIZEN",
        actor_id=f"cit-{uuid4().hex[:12]}",
        session_id=f"sess-{uuid4().hex[:16]}",
    )


_DUMMY_CITIZEN_PBKDF2_HASH = hash_password("mastermind-dummy-timing-guard-v1", iterations=200_000)


def authenticate_citizen_account(
    db: Session,
    *,
    email: str,
    password: str,
) -> tuple[ActorContext, CitizenAccount]:
    """Authenticate a registered citizen with constant-time anti-enumeration checks."""
    normalized_email = email.strip().lower()
    account = db.scalar(select(CitizenAccount).where(CitizenAccount.email == normalized_email))
    if account is None:
        verify_password(password or "invalid", _DUMMY_CITIZEN_PBKDF2_HASH)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid citizen credentials or inactive account.",
        )

    password_valid = verify_password(password, account.password_hash)
    if not password_valid or not account.is_active or not account.is_verified:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid citizen credentials or inactive account.",
        )

    # Registered citizen logins are always strictly scoped to the CITIZEN role
    return (
        ActorContext(
            actor_type="CITIZEN",
            actor_id=account.actor_id,
            department_id=None,
            session_id=account.citizen_session_id,
        ),
        account,
    )


def register_citizen_account(
    db: Session,
    *,
    full_name: str,
    email: str,
    mobile_number: str | None,
    password: str,
    preferred_language: str,
) -> CitizenAccount:
    """Create a registered CitizenAccount with PBKDF2-SHA256 hashing and truthful verification state.

    Because MASTERmind AI currently has only a simulated notification sink (`notification_service.py`)
    and no integrated real email/SMS OTP provider, new self-registered accounts are created with
    `is_verified=False` and `verification_status='PENDING_VERIFICATION'` rather than falsely marking
    the email/mobile as verified. Milestone 2 login checks (`is_active and is_verified`) remain intact.
    """
    normalized_email = email.strip().lower()
    existing = db.scalar(select(CitizenAccount.account_id).where(CitizenAccount.email == normalized_email))
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email address is already registered.",
        )

    now = datetime.now(timezone.utc)
    lang = preferred_language if preferred_language in {"en", "mr", "hi"} else "en"
    account = CitizenAccount(
        account_id=str(uuid4()),
        actor_id=f"cit-reg-{uuid4().hex[:12]}",
        citizen_session_id=f"sess-reg-{uuid4().hex[:16]}",
        full_name=" ".join(full_name.strip().split()),
        email=normalized_email,
        mobile_number=mobile_number.strip() if mobile_number and mobile_number.strip() else None,
        password_hash=hash_password(password),
        preferred_language=lang,
        is_active=True,
        is_verified=False,
        verification_status="PENDING_VERIFICATION",
        consent_accepted_at=now,
        created_at=now,
        updated_at=now,
    )
    db.add(account)
    try:
        db.flush()
    except IntegrityError as exc:
        db.rollback()
        err_text = str(exc).lower()
        if "email" in err_text or "unique" in err_text:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="An account with this email address is already registered.",
            ) from exc
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to complete citizen registration due to a database integrity error.",
        ) from exc
    return account


def _ensure_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def hash_reset_token(raw_token: str) -> str:
    """Return SHA-256 hex digest of a raw password-reset token (never store raw tokens)."""
    return hashlib.sha256(raw_token.strip().encode("utf-8")).hexdigest()


def create_citizen_password_reset_token(
    db: Session,
    *,
    email: str,
    ttl_seconds: int = 1800,
) -> tuple[CitizenAccount | None, str | None, datetime | None]:
    """Generate and persist a hashed single-use reset token if an active citizen account matches."""
    normalized_email = email.strip().lower()
    account = db.scalar(select(CitizenAccount).where(CitizenAccount.email == normalized_email))
    if account is None or not account.is_active:
        return None, None, None

    now = datetime.now(timezone.utc)
    expires_at = now + timedelta(seconds=max(60, int(ttl_seconds)))

    # Invalidate any prior unused tokens for this citizen before issuing a fresh single-use token
    db.execute(
        update(CitizenPasswordResetToken)
        .where(
            CitizenPasswordResetToken.citizen_account_id == account.account_id,
            CitizenPasswordResetToken.used_at.is_(None),
        )
        .values(used_at=now)
    )

    raw_token = secrets.token_urlsafe(32)
    token_row = CitizenPasswordResetToken(
        id=str(uuid4()),
        citizen_account_id=account.account_id,
        token_hash=hash_reset_token(raw_token),
        created_at=now,
        expires_at=expires_at,
        used_at=None,
    )
    db.add(token_row)
    db.flush()
    return account, raw_token, expires_at


def consume_citizen_password_reset_token(
    db: Session,
    *,
    raw_token: str,
    new_password: str,
) -> CitizenAccount:
    """Validate single-use hashed token, update citizen password transactionally, and rotate session ID."""
    token_hash = hash_reset_token(raw_token)
    token_row = db.scalar(
        select(CitizenPasswordResetToken).where(CitizenPasswordResetToken.token_hash == token_hash)
    )
    if token_row is None or token_row.used_at is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or already used password reset token.",
        )

    now = datetime.now(timezone.utc)
    if _ensure_utc(token_row.expires_at) < now:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Password reset token has expired. Please request a new reset.",
        )

    account = db.scalar(
        select(CitizenAccount).where(CitizenAccount.account_id == token_row.citizen_account_id)
    )
    if account is None or not account.is_active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or inactive citizen account.",
        )

    account.password_hash = hash_password(new_password)
    account.citizen_session_id = f"sess-reg-{uuid4().hex[:16]}"
    account.updated_at = now
    db.execute(
        update(CitizenPasswordResetToken)
        .where(
            CitizenPasswordResetToken.citizen_account_id == account.account_id,
            CitizenPasswordResetToken.used_at.is_(None),
        )
        .values(used_at=now)
    )
    db.flush()
    return account


def _parse_staff_credentials_map(app_settings: Settings) -> dict[str, dict[str, Any]]:
    raw = app_settings.staff_auth_credentials_json.strip()
    if not raw:
        return {}
    try:
        parsed = json.loads(raw)
        return parsed if isinstance(parsed, dict) else {}
    except Exception:
        return {}


def authenticate_staff_user(
    app_settings: Settings,
    *,
    username: str,
    password: str,
    role: ActorRole,
    department_id: str | None = None,
) -> ActorContext:
    """Verify staff login against server-side credential configuration with strict production hardening."""
    if role not in STAFF_ROLES:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Staff login only supports OFFICER, SUPERVISOR, or HUMAN_REVIEWER roles.",
        )

    clean_user = username.strip()
    requested_dept = (department_id or "").strip() or None
    if not clean_user or not password:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid staff credentials.",
        )

    cred_map = _parse_staff_credentials_map(app_settings)
    role_env_secrets = {
        "OFFICER": app_settings.officer_login_password.strip(),
        "SUPERVISOR": app_settings.supervisor_login_password.strip(),
        "HUMAN_REVIEWER": app_settings.human_reviewer_login_password.strip(),
    }
    any_configured = bool(cred_map) or any(bool(v) for v in role_env_secrets.values())
    if not any_configured:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Staff authentication credentials are not configured on the server.",
        )

    # 1. Per-user (preferred) or role-keyed credential entry in STAFF_AUTH_CREDENTIALS_JSON
    entry: dict[str, Any] | None = None
    if clean_user in cred_map and isinstance(cred_map[clean_user], dict):
        entry = cred_map[clean_user]
    elif role in cred_map and isinstance(cred_map[role], dict):
        entry = cred_map[role]

    if entry is not None:
        entry_role = str(entry.get("role") or "").upper()
        entry_secret = str(entry.get("password_hash") or entry.get("password") or "")
        expected_user = str(entry.get("username") or clean_user).strip()
        if not expected_user or entry_role != role:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid staff credentials.",
            )
        if not (hmac.compare_digest(clean_user, expected_user) and verify_password(password, entry_secret)):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid staff credentials.",
            )

        assigned_dept = str(entry.get("department_id") or "").strip() or None
        if app_settings.is_production() and role == "OFFICER" and not assigned_dept:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Production OFFICER credential lacks server-pinned department_id.",
            )
        if assigned_dept is not None:
            if requested_dept is not None and requested_dept != assigned_dept:
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="Invalid staff credentials.",
                )
            final_dept: str | None = assigned_dept
        elif app_settings.is_production():
            if requested_dept is not None:
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="Invalid staff credentials.",
                )
            final_dept = None
        else:
            final_dept = requested_dept

        return ActorContext(
            actor_type=role,
            actor_id=expected_user,
            department_id=final_dept,
            session_id=f"staff-{uuid4().hex[:16]}",
        )

    # 2. Shared role-level environment password fallback (hardened in production)
    configured_secret = role_env_secrets.get(role, "")
    if app_settings.is_production():
        # Production officers are strictly department-scoped and cannot use shared role passwords
        if role == "OFFICER":
            if cred_map:
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="Invalid staff credentials.",
                )
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Production OFFICER authentication requires individual credentials in STAFF_AUTH_CREDENTIALS_JSON.",
            )
        # Never trust client-supplied department claims under production shared fallback
        if requested_dept is not None:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid staff credentials.",
            )
        if configured_secret and verify_password(password, configured_secret):
            return ActorContext(
                actor_type=role,
                actor_id=clean_user,
                department_id=None,
                session_id=f"staff-{uuid4().hex[:16]}",
            )
    else:
        if configured_secret and verify_password(password, configured_secret):
            return ActorContext(
                actor_type=role,
                actor_id=clean_user,
                department_id=requested_dept if role in {"OFFICER", "SUPERVISOR"} else None,
                session_id=f"staff-{uuid4().hex[:16]}",
            )

    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid staff credentials.",
    )
