import base64
import hashlib
import hmac
import json
import time
from dataclasses import dataclass
from typing import Callable, Literal

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.config import settings

ActorRole = Literal["CITIZEN", "OFFICER", "SUPERVISOR", "HUMAN_REVIEWER", "AI_SYSTEM"]
VALID_ROLES: set[str] = {"CITIZEN", "OFFICER", "SUPERVISOR", "HUMAN_REVIEWER", "AI_SYSTEM"}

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
    header_b64 = _b64url_encode(json.dumps({"alg": "HS256", "typ": "JWT"}, separators=(",", ":")).encode("utf-8"))
    payload_b64 = _b64url_encode(json.dumps(payload, separators=(",", ":")).encode("utf-8"))
    signing_input = f"{header_b64}.{payload_b64}".encode("ascii")
    signature = hmac.new(
        settings.resolved_auth_secret().encode("utf-8"),
        signing_input,
        hashlib.sha256,
    ).digest()
    return f"{header_b64}.{payload_b64}.{_b64url_encode(signature)}"


def verify_access_token(token: str) -> ActorContext:
    """Verify HMAC-SHA256 bearer token signature, expiry, and role."""
    parts = token.split(".")
    if len(parts) != 3:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication token format.",
        )

    header_b64, payload_b64, sig_b64 = parts
    signing_input = f"{header_b64}.{payload_b64}".encode("ascii")
    expected_sig = hmac.new(
        settings.resolved_auth_secret().encode("utf-8"),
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


def get_current_actor(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer_scheme),
) -> ActorContext:
    """Require a valid signed bearer token on protected endpoints."""
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required. Provide a valid Bearer token.",
        )
    return verify_access_token(credentials.credentials)


def get_optional_actor(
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
    return verify_access_token(credentials.credentials)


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
