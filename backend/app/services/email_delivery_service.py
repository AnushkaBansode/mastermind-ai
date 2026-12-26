"""Provider abstraction for truthful password-reset delivery (Milestone 5/10).

When external SMTP credentials are configured in environment variables (`SMTP_HOST`,
`SMTP_FROM_EMAIL`, etc.), `SmtpPasswordResetProvider` sends a real email containing the
single-use password reset link without ever returning the raw token in API responses.
When external credentials are not configured, `NullPasswordResetProvider` truthfully
reports `delivery_configured=False` and `delivery_status='pending_external_provider'`
rather than simulating email delivery.
"""

from __future__ import annotations

from dataclasses import dataclass
from email.message import EmailMessage
import smtplib
from typing import Protocol
from urllib.parse import urlencode

from app.core.config import Settings


@dataclass(frozen=True)
class DeliveryAttemptResult:
    """Truthful outcome of attempting to deliver a citizen password-reset message."""

    delivery_configured: bool
    dispatched: bool
    delivery_status: str
    provider_name: str


class PasswordResetDeliveryProvider(Protocol):
    """Protocol for password-reset message delivery backends."""

    @property
    def is_configured(self) -> bool:
        ...

    def send_password_reset(
        self,
        *,
        recipient_email: str,
        reset_token: str,
        expires_minutes: int,
        language_hint: str = "en",
    ) -> DeliveryAttemptResult:
        ...


class NullPasswordResetProvider:
    """Fallback used when no real SMTP/email provider is configured."""

    is_configured = False

    def send_password_reset(
        self,
        *,
        recipient_email: str,
        reset_token: str,
        expires_minutes: int,
        language_hint: str = "en",
    ) -> DeliveryAttemptResult:
        del recipient_email, reset_token, expires_minutes, language_hint
        return DeliveryAttemptResult(
            delivery_configured=False,
            dispatched=False,
            delivery_status="pending_external_provider",
            provider_name="none",
        )


class SmtpPasswordResetProvider:
    """Environment-configured SMTP email provider using Python stdlib `smtplib`."""

    def __init__(self, app_settings: Settings) -> None:
        self._settings = app_settings

    @property
    def is_configured(self) -> bool:
        return bool(self._settings.smtp_host.strip() and self._settings.smtp_from_email.strip())

    def build_reset_link(self, reset_token: str) -> str:
        base = (self._settings.password_reset_base_url or "http://localhost:5174/forgot-password").strip()
        separator = "&" if "?" in base else "?"
        return f"{base}{separator}{urlencode({'token': reset_token})}"

    def send_password_reset(
        self,
        *,
        recipient_email: str,
        reset_token: str,
        expires_minutes: int,
        language_hint: str = "en",
    ) -> DeliveryAttemptResult:
        if not self.is_configured:
            return NullPasswordResetProvider().send_password_reset(
                recipient_email=recipient_email,
                reset_token=reset_token,
                expires_minutes=expires_minutes,
                language_hint=language_hint,
            )

        reset_link = self.build_reset_link(reset_token)
        msg = EmailMessage()
        msg["Subject"] = "MASTERmind AI — Password Reset Instructions"
        msg["From"] = self._settings.smtp_from_email.strip()
        msg["To"] = recipient_email
        msg.set_content(
            "\n".join(
                [
                    "A password reset was requested for your MASTERmind AI citizen account.",
                    "",
                    f"Use this single-use reset link within {expires_minutes} minutes:",
                    reset_link,
                    "",
                    "If you did not request this reset, you can safely ignore this message.",
                ]
            )
        )

        host = self._settings.smtp_host.strip()
        port = int(self._settings.smtp_port)
        username = self._settings.smtp_username.strip()
        password = self._settings.smtp_password

        with smtplib.SMTP(host, port, timeout=10) as client:
            if self._settings.smtp_use_tls:
                client.starttls()
            if username and password:
                client.login(username, password)
            client.send_message(msg)

        return DeliveryAttemptResult(
            delivery_configured=True,
            dispatched=True,
            delivery_status="sent",
            provider_name="smtp",
        )


def resolve_password_reset_provider(app_settings: Settings) -> PasswordResetDeliveryProvider:
    """Select the active environment-configured delivery provider."""
    smtp_provider = SmtpPasswordResetProvider(app_settings)
    if smtp_provider.is_configured:
        return smtp_provider
    return NullPasswordResetProvider()
