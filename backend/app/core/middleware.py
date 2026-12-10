"""Reliability, correlation, rate-limiting, and sanitized error-handling middleware (Stage 5.1)."""

from __future__ import annotations

from collections import defaultdict, deque
import logging
import re
import threading
import time
from typing import Callable
from uuid import uuid4

from fastapi import FastAPI, HTTPException, Request, Response, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.core.config import Settings, settings

logger = logging.getLogger("mastermind.security")

_SAFE_REQUEST_ID_RE = re.compile(r"^[A-Za-z0-9._-]{4,64}$")
_SECRET_LEAK_RE = re.compile(
    r"(postgres(?:ql)?(?:\+psycopg)?://[^\s]+|AIza[0-9A-Za-z\-_]{10,}|lsv2_[0-9A-Za-z\-_]{10,}|Bearer\s+[A-Za-z0-9\-._~+/]+=*)",
    re.IGNORECASE,
)


def resolve_request_id(request: Request) -> str:
    """Return validated X-Request-ID from state/header or generate a fresh UUID."""
    existing = getattr(request.state, "request_id", None)
    if isinstance(existing, str) and existing:
        return existing
    raw_header = (request.headers.get("X-Request-ID") or "").strip()
    if raw_header and _SAFE_REQUEST_ID_RE.match(raw_header):
        request.state.request_id = raw_header
        return raw_header
    generated = str(uuid4())
    request.state.request_id = generated
    return generated


def sanitize_public_error_text(detail: object) -> str:
    """Strip credentials, tokens, or connection URIs before returning error text."""
    text = str(detail or "Request could not be processed.")
    return _SECRET_LEAK_RE.sub("[REDACTED]", text)[:300]


class SlidingWindowRateLimiter:
    """Thread-safe in-memory sliding-window rate limiter keyed by (bucket, client_ip)."""

    def __init__(self, app_settings: Settings = settings) -> None:
        self._settings = app_settings
        self._lock = threading.Lock()
        self._hits: dict[tuple[str, str], deque[float]] = defaultdict(deque)

    def _bucket_policy(self, path: str) -> tuple[str, int, int] | None:
        if path.startswith("/api/auth/"):
            return (
                "auth",
                int(self._settings.auth_rate_limit_requests),
                int(self._settings.auth_rate_limit_window_seconds),
            )
        if path.startswith("/api/intake/"):
            return (
                "intake",
                int(self._settings.intake_rate_limit_requests),
                int(self._settings.intake_rate_limit_window_seconds),
            )
        return None

    def check(self, *, path: str, client_ip: str, now: float | None = None) -> tuple[bool, int, int, int]:
        """Record a request if permitted.

        Returns `(allowed, limit, remaining, retry_after_seconds)`.
        """
        if not self._settings.rate_limit_enabled:
            return True, 0, 0, 0

        policy = self._bucket_policy(path)
        if policy is None:
            return True, 0, 0, 0

        bucket, max_requests, window_seconds = policy
        current = now if now is not None else time.monotonic()
        cutoff = current - window_seconds
        key = (bucket, client_ip or "unknown")

        with self._lock:
            queue = self._hits[key]
            while queue and queue[0] <= cutoff:
                queue.popleft()

            if len(queue) >= max_requests:
                oldest = queue[0]
                retry_after = max(1, int(window_seconds - (current - oldest)) + 1)
                return False, max_requests, 0, retry_after

            queue.append(current)
            remaining = max(0, max_requests - len(queue))
            return True, max_requests, remaining, 0

    def reset(self) -> None:
        """Clear all recorded windows (primarily for deterministic automated testing)."""
        with self._lock:
            self._hits.clear()


def _extract_client_ip(request: Request) -> str:
    forwarded_for = (request.headers.get("X-Forwarded-For") or "").strip()
    if forwarded_for:
        return forwarded_for.split(",")[0].strip()
    if request.client and request.client.host:
        return request.client.host
    return "unknown"


def _apply_security_headers(response: Response, *, request_id: str, path: str) -> None:
    response.headers["X-Request-ID"] = request_id
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "no-referrer")
    if path.startswith("/api/auth/"):
        response.headers.setdefault("Cache-Control", "no-store")


def install_reliability_middleware(app: FastAPI, *, app_settings: Settings = settings) -> None:
    """Attach X-Request-ID correlation, sliding-window rate limiting, and sanitized error handlers."""
    limiter = getattr(app.state, "rate_limiter", None)
    if not isinstance(limiter, SlidingWindowRateLimiter):
        limiter = SlidingWindowRateLimiter(app_settings=app_settings)
        app.state.rate_limiter = limiter

    @app.middleware("http")
    async def request_correlation_and_rate_limit_middleware(
        request: Request,
        call_next: Callable[[Request], Response],
    ) -> Response:
        request_id = resolve_request_id(request)
        path = request.url.path
        active_limiter = getattr(request.app.state, "rate_limiter", limiter)

        allowed, limit, remaining, retry_after = active_limiter.check(
            path=path,
            client_ip=_extract_client_ip(request),
        )
        if not allowed:
            resp = JSONResponse(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                content={
                    "error": "rate_limit_exceeded",
                    "detail": "Rate limit exceeded. Please wait before retrying.",
                    "request_id": request_id,
                },
                headers={
                    "Retry-After": str(retry_after),
                    "X-RateLimit-Limit": str(limit),
                    "X-RateLimit-Remaining": "0",
                },
            )
            _apply_security_headers(resp, request_id=request_id, path=path)
            return resp

        try:
            response = await call_next(request)
        except Exception as exc:
            logger.exception(
                "Unhandled server exception request_id=%s path=%s exc_type=%s",
                request_id,
                path,
                type(exc).__name__,
            )
            response = JSONResponse(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                content={
                    "error": "internal_server_error",
                    "detail": "An unexpected internal error occurred. Reference X-Request-ID for diagnostics.",
                    "request_id": request_id,
                },
            )

        if limit > 0:
            response.headers.setdefault("X-RateLimit-Limit", str(limit))
            response.headers.setdefault("X-RateLimit-Remaining", str(remaining))
        _apply_security_headers(response, request_id=request_id, path=path)
        return response

    @app.exception_handler(StarletteHTTPException)
    async def sanitized_http_exception_handler(
        request: Request,
        exc: StarletteHTTPException,
    ) -> JSONResponse:
        request_id = resolve_request_id(request)
        detail = (
            exc.detail
            if isinstance(exc.detail, str) and not _SECRET_LEAK_RE.search(exc.detail)
            else sanitize_public_error_text(exc.detail)
        )
        resp = JSONResponse(
            status_code=exc.status_code,
            content={"detail": detail, "request_id": request_id},
            headers=dict(exc.headers or {}),
        )
        _apply_security_headers(resp, request_id=request_id, path=request.url.path)
        return resp

    @app.exception_handler(HTTPException)
    async def sanitized_fastapi_http_exception_handler(
        request: Request,
        exc: HTTPException,
    ) -> JSONResponse:
        request_id = resolve_request_id(request)
        detail = (
            exc.detail
            if isinstance(exc.detail, str) and not _SECRET_LEAK_RE.search(exc.detail)
            else sanitize_public_error_text(exc.detail)
        )
        resp = JSONResponse(
            status_code=exc.status_code,
            content={"detail": detail, "request_id": request_id},
            headers=dict(exc.headers or {}),
        )
        _apply_security_headers(resp, request_id=request_id, path=request.url.path)
        return resp

    @app.exception_handler(RequestValidationError)
    async def sanitized_validation_exception_handler(
        request: Request,
        exc: RequestValidationError,
    ) -> JSONResponse:
        request_id = resolve_request_id(request)
        sanitized_errors = [
            {
                "loc": err.get("loc", ()),
                "msg": sanitize_public_error_text(err.get("msg", "Invalid value")),
                "type": err.get("type", "value_error"),
            }
            for err in exc.errors()
        ]
        resp = JSONResponse(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            content={
                "error": "validation_error",
                "detail": sanitized_errors,
                "request_id": request_id,
            },
        )
        _apply_security_headers(resp, request_id=request_id, path=request.url.path)
        return resp

    @app.exception_handler(Exception)
    async def sanitized_unhandled_exception_handler(
        request: Request,
        exc: Exception,
    ) -> JSONResponse:
        request_id = resolve_request_id(request)
        logger.exception(
            "Unhandled application error request_id=%s path=%s exc_type=%s",
            request_id,
            request.url.path,
            type(exc).__name__,
        )
        resp = JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content={
                "error": "internal_server_error",
                "detail": "An unexpected internal error occurred. Reference X-Request-ID for diagnostics.",
                "request_id": request_id,
            },
        )
        _apply_security_headers(resp, request_id=request_id, path=request.url.path)
        return resp
