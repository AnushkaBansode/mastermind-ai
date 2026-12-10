from __future__ import annotations

import os
from typing import Iterable

from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from langgraph.checkpoint.base import BaseCheckpointSaver
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.checkpoint.postgres import PostgresSaver
from langgraph.checkpoint.serde.base import CipherProtocol, SerializerProtocol
from langgraph.checkpoint.serde.encrypted import EncryptedSerializer
from langgraph.checkpoint.serde.jsonplus import JsonPlusSerializer
from psycopg import Connection
from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool

from app.core.config import Settings, settings

REQUIRED_CHECKPOINT_TABLES: tuple[str, ...] = (
    "checkpoint_migrations",
    "checkpoints",
    "checkpoint_blobs",
    "checkpoint_writes",
)


class AesGcmCheckpointCipher(CipherProtocol):
    """Authenticated AES-256-GCM cipher for LangGraph checkpoint payloads at rest."""

    CIPHER_NAME = "aes256gcm"
    NONCE_BYTES = 12
    MIN_PAYLOAD_BYTES = 28  # 12-byte nonce + 16-byte GCM authentication tag

    def __init__(self, key: bytes) -> None:
        if len(key) != 32:
            raise ValueError("Checkpoint AES-GCM encryption key must be exactly 32 bytes.")
        self._aesgcm = AESGCM(key)

    def encrypt(self, plaintext: bytes) -> tuple[str, bytes]:
        nonce = os.urandom(self.NONCE_BYTES)
        ciphertext = self._aesgcm.encrypt(nonce, plaintext, None)
        return self.CIPHER_NAME, nonce + ciphertext

    def decrypt(self, ciphername: str, ciphertext: bytes) -> bytes:
        if ciphername != self.CIPHER_NAME:
            raise ValueError(f"Unsupported checkpoint cipher: {ciphername}")
        if len(ciphertext) < self.MIN_PAYLOAD_BYTES:
            raise ValueError("Corrupted or truncated encrypted checkpoint payload.")
        nonce = ciphertext[: self.NONCE_BYTES]
        encrypted_body = ciphertext[self.NONCE_BYTES :]
        return self._aesgcm.decrypt(nonce, encrypted_body, None)


def build_strict_jsonplus_serializer(
    extra_allowlist: Iterable[tuple[str, ...] | type] | None = None,
) -> JsonPlusSerializer:
    """Build a strict JsonPlusSerializer that forbids pickle fallback and arbitrary constructors."""
    serializer = JsonPlusSerializer(
        pickle_fallback=False,
        allowed_json_modules=None,
        allowed_msgpack_modules=None,
    )
    if extra_allowlist:
        serializer = serializer.with_msgpack_allowlist(extra_allowlist)
    return serializer


def build_checkpoint_serializer(
    app_settings: Settings = settings,
    *,
    require_encryption: bool = True,
    encryption_key: bytes | None = None,
) -> SerializerProtocol:
    """Build strict allowlisted + AES-256-GCM encrypted checkpoint serializer.

    Fails safely with RuntimeError if encryption is required and no stable key is configured.
    """
    base_serde = build_strict_jsonplus_serializer()
    key = encryption_key
    if key is None:
        if require_encryption:
            key = app_settings.resolved_checkpoint_encryption_key()
        elif app_settings.checkpoint_encryption_key.strip():
            key = app_settings.resolved_checkpoint_encryption_key()

    if key is None:
        return base_serde

    return EncryptedSerializer(cipher=AesGcmCheckpointCipher(key), serde=base_serde)


def _checkpoint_pool_kwargs() -> dict[str, object]:
    return {
        "autocommit": True,
        "prepare_threshold": 0,
        "row_factory": dict_row,
    }


def setup_postgres_checkpoint_tables(
    app_settings: Settings = settings,
    *,
    for_migrations: bool = True,
) -> None:
    """Idempotently initialize LangGraph PostgresSaver tables using autocommit connection."""
    pg_uri = app_settings.resolve_checkpoint_postgres_uri(for_migrations=for_migrations)
    with Connection.connect(pg_uri, **_checkpoint_pool_kwargs()) as conn:
        saver = PostgresSaver(conn, serde=build_strict_jsonplus_serializer())
        saver.setup()


class CheckpointManager:
    """Lifecycle-managed LangGraph checkpointer backed by encrypted Supabase PostgreSQL."""

    def __init__(
        self,
        app_settings: Settings = settings,
        *,
        allow_in_memory_fallback: bool = False,
        min_pool_size: int = 1,
        max_pool_size: int = 4,
    ) -> None:
        self._settings = app_settings
        self._allow_in_memory_fallback = allow_in_memory_fallback
        self._min_pool_size = min_pool_size
        self._max_pool_size = max_pool_size
        self._pool: ConnectionPool | None = None
        self._checkpointer: BaseCheckpointSaver | None = None

    @property
    def is_postgres(self) -> bool:
        return self._settings.is_postgres_configured()

    def startup(self) -> BaseCheckpointSaver:
        """Open the checkpoint pool (if PostgreSQL is configured) and build the checkpointer."""
        if self._checkpointer is not None:
            return self._checkpointer

        if self._settings.is_production():
            self._settings.validate_production_configuration()

        if not self._settings.is_postgres_configured():
            if self._settings.is_production() or not self._allow_in_memory_fallback:
                raise RuntimeError(
                    "DATABASE_URL is required for persistent PostgreSQL checkpointing."
                )
            serde = build_checkpoint_serializer(
                self._settings,
                require_encryption=bool(self._settings.checkpoint_encryption_key.strip()),
            )
            self._checkpointer = InMemorySaver(serde=serde)
            return self._checkpointer

        # Fail closed if encryption key is absent/invalid before opening a PostgreSQL pool.
        serde = build_checkpoint_serializer(self._settings, require_encryption=True)
        pg_uri = self._settings.resolve_checkpoint_postgres_uri(for_migrations=False)
        self._pool = ConnectionPool(
            conninfo=pg_uri,
            min_size=self._min_pool_size,
            max_size=self._max_pool_size,
            open=True,
            kwargs=_checkpoint_pool_kwargs(),
        )
        self._checkpointer = PostgresSaver(self._pool, serde=serde)
        return self._checkpointer

    def get_checkpointer(self) -> BaseCheckpointSaver:
        """Return active checkpointer instance, starting it if needed."""
        return self.startup()

    def verify_postgres_schema(self) -> dict[str, bool]:
        """Verify all required LangGraph checkpoint tables exist in PostgreSQL."""
        if not self._settings.is_postgres_configured():
            raise RuntimeError("Cannot verify PostgreSQL schema without DATABASE_URL configured.")
        if self._pool is None:
            self.startup()
        assert self._pool is not None
        with self._pool.connection() as conn:
            rows = conn.execute(
                """
                SELECT tablename
                FROM pg_tables
                WHERE schemaname = 'public' AND tablename = ANY(%s)
                """,
                (list(REQUIRED_CHECKPOINT_TABLES),),
            ).fetchall()
        present = {row["tablename"] for row in rows}
        return {table: (table in present) for table in REQUIRED_CHECKPOINT_TABLES}

    def shutdown(self) -> None:
        """Close the PostgreSQL connection pool cleanly."""
        if self._pool is not None:
            self._pool.close()
            self._pool = None
        self._checkpointer = None
