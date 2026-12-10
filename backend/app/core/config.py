import base64
import binascii
import json
import secrets
from pathlib import Path
from typing import Any, Literal
from urllib.parse import parse_qs, urlencode, urlparse, urlunparse

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

PROJECT_ROOT = Path(__file__).resolve().parents[3]
DEFAULT_RAW_DIR = PROJECT_ROOT / "data" / "raw"
DEFAULT_PROCESSED_DIR = PROJECT_ROOT / "data" / "processed"
DEFAULT_SQLITE_PATH = DEFAULT_PROCESSED_DIR / "mastermind_dev.db"

_EPHEMERAL_DEV_SECRET = secrets.token_urlsafe(32)


def normalize_database_url(raw_url: str) -> str:
    """Normalize PostgreSQL URLs to psycopg v3 and enforce SSL for Supabase hosts."""
    url = raw_url.strip()
    if url.startswith("postgres://"):
        url = "postgresql+psycopg://" + url[len("postgres://") :]
    elif url.startswith("postgresql://"):
        url = "postgresql+psycopg://" + url[len("postgresql://") :]

    if url.startswith("postgresql+psycopg://"):
        parsed = urlparse(url)
        host = (parsed.hostname or "").lower()
        query = parse_qs(parsed.query, keep_blank_values=True)
        if ("supabase.co" in host or "supabase.com" in host) and "sslmode" not in query:
            query["sslmode"] = ["require"]
            new_query = urlencode(query, doseq=True)
            url = urlunparse(parsed._replace(query=new_query))
    return url


class Settings(BaseSettings):
    """Application configuration loaded strictly from environment variables."""

    app_env: str = "development"
    database_url: str = ""
    migration_database_url: str = ""
    db_connection_mode: Literal["session", "transaction", "direct"] = "session"

    supabase_url: str = ""
    supabase_anon_key: str = ""
    chroma_persist_directory: str = "./data/chroma"
    sla_model_path: str = "./data/models/sla_breach_model_v1.joblib"
    gemini_api_key: str = ""
    gemini_model: str = "gemini-2.5-flash"
    gemini_timeout_seconds: float = Field(default=15.0, ge=1.0, le=120.0)
    langsmith_tracing: bool = False
    langsmith_api_key: str = ""
    langsmith_project: str = "mastermind-ai"
    langsmith_endpoint: str = "https://api.smith.langchain.com"
    langchain_tracing_v2: bool = False
    langchain_api_key: str = ""
    langchain_project: str = "mastermind-ai"
    langchain_endpoint: str = "https://api.smith.langchain.com"

    auth_secret_key: str = ""
    checkpoint_encryption_key: str = ""
    confidence_threshold: float = Field(default=0.75, ge=0.0, le=1.0)
    officer_login_password: str = ""
    supervisor_login_password: str = ""
    human_reviewer_login_password: str = ""
    staff_auth_credentials_json: str = ""
    rate_limit_enabled: bool = True
    auth_rate_limit_requests: int = Field(default=60, ge=1, le=5000)
    auth_rate_limit_window_seconds: int = Field(default=60, ge=1, le=3600)
    intake_rate_limit_requests: int = Field(default=60, ge=1, le=5000)
    intake_rate_limit_window_seconds: int = Field(default=60, ge=1, le=3600)
    voice_max_audio_bytes: int = Field(default=10 * 1024 * 1024, ge=1024, le=25 * 1024 * 1024)
    sla_sweep_enabled: bool = True
    sla_sweep_interval_seconds: float = Field(default=300.0, ge=0.05, le=86400.0)
    sla_warning_hours: float = Field(default=24.0, ge=1.0, le=720.0)
    sla_escalation_hours: float = Field(default=12.0, ge=0.5, le=720.0)
    cors_origins: list[str] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:5174",
        "http://127.0.0.1:5174",
        "http://localhost:5175",
        "http://127.0.0.1:5175",
    ]

    @field_validator("cors_origins", mode="before")
    @classmethod
    def _parse_cors_origins(cls, value: Any) -> list[str]:
        if isinstance(value, str):
            stripped = value.strip()
            if not stripped:
                return []
            if stripped.startswith("["):
                parsed = json.loads(stripped)
                return [str(item).strip() for item in parsed if str(item).strip()]
            return [origin.strip() for origin in stripped.split(",") if origin.strip()]
        if isinstance(value, (list, tuple)):
            return [str(item).strip() for item in value if str(item).strip()]
        return list(value or [])

    model_config = SettingsConfigDict(
        env_file=str(PROJECT_ROOT / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    def is_production(self) -> bool:
        return self.app_env.strip().lower() == "production"

    def is_postgres_configured(self) -> bool:
        raw = self.database_url.strip()
        if not raw:
            return False
        return not normalize_database_url(raw).startswith("sqlite")

    def validate_production_configuration(self) -> None:
        """Fail fast on startup when APP_ENV=production without mandatory secrets/PostgreSQL."""
        if not self.is_production():
            return
        if not self.auth_secret_key.strip():
            raise RuntimeError("AUTH_SECRET_KEY must be configured in production.")
        # Validate 32-byte key format cleanly before opening pools or handling requests.
        self.resolved_checkpoint_encryption_key()
        db_url = self.resolved_database_url(require_postgres=True)
        if db_url.startswith("sqlite"):
            raise RuntimeError(
                "SQLite fallback is forbidden in production. Configure a PostgreSQL DATABASE_URL."
            )

    def resolved_database_url(self, require_postgres: bool = False) -> str:
        """Return normalized runtime PostgreSQL URI or local dev fallback when allowed."""
        raw = self.database_url.strip()
        if not raw:
            if require_postgres or self.is_production():
                raise RuntimeError(
                    "DATABASE_URL is not configured. Set your Supabase PostgreSQL URI in .env."
                )
            DEFAULT_PROCESSED_DIR.mkdir(parents=True, exist_ok=True)
            return f"sqlite:///{DEFAULT_SQLITE_PATH.as_posix()}"
        normalized = normalize_database_url(raw)
        if (require_postgres or self.is_production()) and normalized.startswith("sqlite"):
            raise RuntimeError(
                "SQLite fallback is forbidden when PostgreSQL is required or in production."
            )
        return normalized

    def resolved_migration_database_url(self, require_postgres: bool = False) -> str:
        """Use dedicated MIGRATION_DATABASE_URL for Alembic DDL if provided, else runtime URL."""
        mig = self.migration_database_url.strip()
        if mig:
            return normalize_database_url(mig)
        return self.resolved_database_url(require_postgres=require_postgres)

    def resolved_auth_secret(self) -> str:
        secret = self.auth_secret_key.strip()
        if secret:
            return secret
        if self.app_env.lower() == "production":
            raise RuntimeError("AUTH_SECRET_KEY must be configured in production.")
        return _EPHEMERAL_DEV_SECRET

    def resolve_checkpoint_postgres_uri(self, for_migrations: bool = False) -> str:
        """Return a psycopg-compatible PostgreSQL URI for LangGraph PostgresSaver."""
        sa_uri = (
            self.resolved_migration_database_url(require_postgres=True)
            if for_migrations
            else self.resolved_database_url(require_postgres=True)
        )
        if sa_uri.startswith("postgresql+psycopg://"):
            return "postgresql://" + sa_uri[len("postgresql+psycopg://") :]
        return sa_uri

    def resolved_checkpoint_encryption_key(self) -> bytes:
        """Return the stable 32-byte AES-256 key for checkpoint encryption or fail safely."""
        raw = self.checkpoint_encryption_key.strip()
        if not raw:
            raise RuntimeError(
                "CHECKPOINT_ENCRYPTION_KEY is not configured. Persistent encrypted checkpointing requires a stable 32-byte key."
            )

        if len(raw) == 64:
            try:
                decoded_hex = bytes.fromhex(raw)
                if len(decoded_hex) == 32:
                    return decoded_hex
            except ValueError:
                pass

        try:
            padded = raw + "=" * (-len(raw) % 4)
            decoded_b64 = base64.urlsafe_b64decode(padded.encode("ascii"))
            if len(decoded_b64) == 32:
                return decoded_b64
        except (ValueError, UnicodeEncodeError, binascii.Error):
            pass

        raw_bytes = raw.encode("utf-8")
        if len(raw_bytes) == 32:
            return raw_bytes

        raise RuntimeError(
            "CHECKPOINT_ENCRYPTION_KEY must be a valid 32-byte key (urlsafe-base64 or 64-char hex)."
        )

    def resolved_langsmith_api_key(self) -> str:
        """Return configured LangSmith/LangChain API key without exposing it."""
        return (self.langchain_api_key or self.langsmith_api_key).strip()

    def resolved_langsmith_project(self) -> str:
        """Return active LangSmith project name."""
        return (self.langchain_project or self.langsmith_project or "mastermind-ai").strip()

    def resolved_langsmith_endpoint(self) -> str:
        """Return active LangSmith API endpoint."""
        return (
            self.langchain_endpoint
            or self.langsmith_endpoint
            or "https://api.smith.langchain.com"
        ).strip()

    def is_langsmith_tracing_enabled(self) -> bool:
        """Return True only when tracing is enabled AND a non-empty API key is configured."""
        flag_enabled = bool(self.langchain_tracing_v2 or self.langsmith_tracing)
        return flag_enabled and bool(self.resolved_langsmith_api_key())


settings = Settings()
