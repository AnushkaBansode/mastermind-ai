from __future__ import annotations

from datetime import datetime, timezone
import hmac
from typing import Any, AsyncIterator, Iterator, Sequence

import anyio
from langchain_core.runnables import RunnableConfig
from langgraph.checkpoint.base import (
    BaseCheckpointSaver,
    ChannelVersions,
    Checkpoint,
    CheckpointMetadata,
    CheckpointTuple,
)
from langgraph.checkpoint.postgres import PostgresSaver, _internal as _pg_internal

from app.services.intake_session_service import (
    IntakeLeaseLostError,
    _as_utc,
    acquire_intake_session_process_lock,
    verify_intake_lease_for_checkpoint_write,
)


class FencedCheckpointSaver(BaseCheckpointSaver):
    """Lease-fenced BaseCheckpointSaver wrapper blocking stale workers from checkpoint writes."""

    def __init__(self, inner: BaseCheckpointSaver) -> None:
        super().__init__(serde=inner.serde)
        self._inner = inner

    @property
    def inner(self) -> BaseCheckpointSaver:
        return self._inner

    @property
    def config_specs(self):
        return self._inner.config_specs

    def get_next_version(self, current: Any, channel: None) -> Any:
        return self._inner.get_next_version(current, channel)

    def get_tuple(self, config: RunnableConfig) -> CheckpointTuple | None:
        return self._inner.get_tuple(config)

    def list(
        self,
        config: RunnableConfig | None,
        *,
        filter: dict[str, Any] | None = None,
        before: RunnableConfig | None = None,
        limit: int | None = None,
    ) -> Iterator[CheckpointTuple]:
        return self._inner.list(config, filter=filter, before=before, limit=limit)

    def delete_thread(self, thread_id: str) -> None:
        self._inner.delete_thread(thread_id)

    async def aget_tuple(self, config: RunnableConfig) -> CheckpointTuple | None:
        return await self._inner.aget_tuple(config)

    def alist(
        self,
        config: RunnableConfig | None,
        *,
        filter: dict[str, Any] | None = None,
        before: RunnableConfig | None = None,
        limit: int | None = None,
    ) -> AsyncIterator[CheckpointTuple]:
        return self._inner.alist(config, filter=filter, before=before, limit=limit)

    async def adelete_thread(self, thread_id: str) -> None:
        await self._inner.adelete_thread(thread_id)

    def _validate_postgres_tx_row(
        self,
        conn: Any,
        *,
        request_id: str,
        lease_token: str,
        expected_statuses: tuple[str, ...],
        now: datetime,
    ) -> None:
        row = conn.execute(
            """
            SELECT status, lease_token, lease_expires_at, grievance_id
            FROM intake_sessions
            WHERE request_id = %s
            FOR UPDATE
            """,
            (request_id,),
        ).fetchone()
        if row is None:
            raise IntakeLeaseLostError("Intake workflow session not found.")

        db_token = row.get("lease_token") if isinstance(row, dict) else row[1]
        db_status = row.get("status") if isinstance(row, dict) else row[0]
        db_expires = row.get("lease_expires_at") if isinstance(row, dict) else row[2]

        if not db_token or not hmac.compare_digest(str(db_token), str(lease_token)):
            raise IntakeLeaseLostError("Checkpoint write fenced: lease ownership was superseded.")

        if db_status not in expected_statuses:
            raise IntakeLeaseLostError(
                f"Checkpoint write fenced: session status={db_status} is not valid for this lease."
            )

        if db_status in {"CLARIFYING", "CONFIRMING"}:
            expires_utc = _as_utc(db_expires)
            if expires_utc is not None and expires_utc <= now:
                raise IntakeLeaseLostError("Checkpoint write fenced: intake lease expired.")

    def _fenced_execute(
        self,
        config: RunnableConfig,
        op: Any,
    ) -> Any:
        cfg = config.get("configurable", {})
        lease_token = cfg.get("lease_token")
        if not lease_token:
            return op(self._inner)

        request_id = str(cfg.get("thread_id") or "")
        expected_statuses = tuple(
            cfg.get("lease_expected_statuses") or ("CLARIFYING", "CONFIRMING", "SUBMITTED")
        )
        now_provider = cfg.get("lease_now_provider")
        current_now = now_provider() if callable(now_provider) else datetime.now(timezone.utc)
        before_hook = cfg.get("lease_before_checkpoint_write_hook")

        if callable(before_hook):
            before_hook(config=config)

        if isinstance(self._inner, PostgresSaver) and not cfg.get("lease_force_sqlalchemy_fence"):
            with _pg_internal.get_connection(self._inner.conn) as conn:
                with conn.transaction():
                    self._validate_postgres_tx_row(
                        conn,
                        request_id=request_id,
                        lease_token=str(lease_token),
                        expected_statuses=expected_statuses,
                        now=current_now,
                    )
                    tx_saver = PostgresSaver(conn, serde=self._inner.serde)
                    return op(tx_saver)

        db_bind = cfg.get("lease_db_bind")
        with acquire_intake_session_process_lock(request_id):
            verify_intake_lease_for_checkpoint_write(
                db_bind,
                request_id=request_id,
                lease_token=str(lease_token),
                expected_statuses=expected_statuses,
                now=current_now,
            )
            return op(self._inner)

    def put(
        self,
        config: RunnableConfig,
        checkpoint: Checkpoint,
        metadata: CheckpointMetadata,
        new_versions: ChannelVersions,
    ) -> RunnableConfig:
        return self._fenced_execute(
            config,
            lambda saver: saver.put(config, checkpoint, metadata, new_versions),
        )

    def put_writes(
        self,
        config: RunnableConfig,
        writes: Sequence[tuple[str, Any]],
        task_id: str,
        task_path: str = "",
    ) -> None:
        self._fenced_execute(
            config,
            lambda saver: saver.put_writes(config, writes, task_id, task_path),
        )

    async def aput(
        self,
        config: RunnableConfig,
        checkpoint: Checkpoint,
        metadata: CheckpointMetadata,
        new_versions: ChannelVersions,
    ) -> RunnableConfig:
        return await anyio.to_thread.run_sync(
            self.put,
            config,
            checkpoint,
            metadata,
            new_versions,
        )

    async def aput_writes(
        self,
        config: RunnableConfig,
        writes: Sequence[tuple[str, Any]],
        task_id: str,
        task_path: str = "",
    ) -> None:
        await anyio.to_thread.run_sync(
            self.put_writes,
            config,
            writes,
            task_id,
            task_path,
        )


def ensure_fenced_checkpointer(checkpointer: BaseCheckpointSaver) -> FencedCheckpointSaver:
    """Wrap checkpointer idempotently in FencedCheckpointSaver."""
    if isinstance(checkpointer, FencedCheckpointSaver):
        return checkpointer
    return FencedCheckpointSaver(checkpointer)
