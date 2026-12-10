import base64
import hashlib
import hmac
import json
import secrets
import time
from dataclasses import dataclass
from typing import Any, Callable, Literal
from uuid import uuid4

from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.config import Settings, settings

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
    """Verify staff login strictly against environment-configured credentials or hashes."""
    if role not in STAFF_ROLES:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Staff login only supports OFFICER, SUPERVISOR, or HUMAN_REVIEWER roles.",
        )

    clean_user = username.strip()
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

    # 1. Check user-keyed or role-keyed JSON credential map first
    entry: dict[str, Any] | None = None
    if clean_user in cred_map and isinstance(cred_map[clean_user], dict):
        entry = cred_map[clean_user]
    elif role in cred_map and isinstance(cred_map[role], dict):
        entry = cred_map[role]

    if entry is not None:
        entry_role = str(entry.get("role") or role).upper()
        entry_secret = str(entry.get("password_hash") or entry.get("password") or "")
        expected_user = str(entry.get("username") or clean_user).strip()
        if (
            entry_role == role
            and hmac.compare_digest(clean_user, expected_user)
            and verify_password(password, entry_secret)
        ):
            return ActorContext(
                actor_type=role,
                actor_id=clean_user,
                department_id=str(entry.get("department_id") or department_id or "") or None,
            )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid staff credentials.",
        )

    # 2. Check role-specific environment credential/hash
    configured_secret = role_env_secrets.get(role, "")
    if configured_secret and verify_password(password, configured_secret):
        return ActorContext(
            actor_type=role,
            actor_id=clean_user,
            department_id=department_id,
        )

    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid staff credentials.",
    )
