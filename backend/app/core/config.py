import base64
import binascii
import secrets
from pathlib import Path
from typing import Literal
from urllib.parse import parse_qs, urlencode, urlparse, urlunparse

from pydantic import Field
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
    gemini_api_key: str = ""
    gemini_model: str = "gemini-2.5-flash"
    gemini_timeout_seconds: float = Field(default=15.0, ge=1.0, le=120.0)
    langsmith_tracing: bool = False
    langsmith_api_key: str = ""
    langsmith_project: str = "mastermind-ai"

    auth_secret_key: str = ""
    checkpoint_encryption_key: str = ""
    confidence_threshold: float = Field(default=0.75, ge=0.0, le=1.0)
    cors_origins: list[str] = ["http://localhost:5173", "http://127.0.0.1:5173"]

    model_config = SettingsConfigDict(
        env_file=str(PROJECT_ROOT / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    def is_postgres_configured(self) -> bool:
        return bool(self.database_url.strip())

    def resolved_database_url(self, require_postgres: bool = False) -> str:
        """Return normalized runtime PostgreSQL URI or local dev fallback when allowed."""
        raw = self.database_url.strip()
        if not raw:
            if require_postgres:
                raise RuntimeError(
                    "DATABASE_URL is not configured. Set your Supabase PostgreSQL URI in .env."
                )
            DEFAULT_PROCESSED_DIR.mkdir(parents=True, exist_ok=True)
            return f"sqlite:///{DEFAULT_SQLITE_PATH.as_posix()}"
        return normalize_database_url(raw)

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


settings = Settings()
