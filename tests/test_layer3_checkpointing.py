import base64
import secrets
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Annotated, TypedDict
from operator import add

import pytest
from cryptography.exceptions import InvalidTag
from fastapi import HTTPException
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph import END, START, StateGraph
from langgraph.types import Command, interrupt
from sqlalchemy import text
from sqlalchemy.orm import sessionmaker

PROJECT_ROOT = Path(__file__).resolve().parents[1]
BACKEND_DIR = PROJECT_ROOT / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.agents.intake_state import (  # noqa: E402
    build_initial_intake_state,
    mask_pii_text,
    sanitize_state_for_trace,
    should_disable_external_tracing,
)
from app.core.config import Settings, settings  # noqa: E402
from app.core.security import ActorContext  # noqa: E402
from app.db.base import Base  # noqa: E402
from app.db.checkpointer import (  # noqa: E402
    REQUIRED_CHECKPOINT_TABLES,
    CheckpointManager,
    build_checkpoint_serializer,
)
from app.db.session import build_engine  # noqa: E402
from app.services.intake_session_service import (  # noqa: E402
    create_intake_session,
    read_authorized_checkpoint_state,
    verify_intake_session_ownership,
)


class _DummyCheckpointerState(TypedDict, total=False):
    request_id: str
    secret_complaint: str
    confirmed: bool
    trace: Annotated[list[str], add]


def _build_interrupt_test_graph(checkpointer):
    def prepare_node(state: _DummyCheckpointerState):
        return {"trace": ["prepared"]}

    def confirm_gate(state: _DummyCheckpointerState):
        decision = interrupt({"request_id": state["request_id"], "awaiting": "citizen_confirmation"})
        return {"confirmed": bool(decision.get("confirmed", False)), "trace": ["resumed"]}

    builder = StateGraph(_DummyCheckpointerState)
    builder.add_node("prepare", prepare_node)
    builder.add_node("confirm_gate", confirm_gate)
    builder.add_edge(START, "prepare")
    builder.add_edge("prepare", "confirm_gate")
    builder.add_edge("confirm_gate", END)
    return builder.compile(checkpointer=checkpointer)


def test_checkpoint_encryption_fails_safely_when_key_missing_or_invalid():
    no_key_settings = Settings(database_url="", checkpoint_encryption_key="")
    with pytest.raises(RuntimeError, match="CHECKPOINT_ENCRYPTION_KEY"):
        build_checkpoint_serializer(no_key_settings, require_encryption=True)

    bad_key_settings = Settings(database_url="", checkpoint_encryption_key="too-short-key")
    with pytest.raises(RuntimeError, match="32-byte"):
        build_checkpoint_serializer(bad_key_settings, require_encryption=True)

    pg_without_key = Settings(
        database_url="postgresql://user:pass@localhost:5432/postgres",
        checkpoint_encryption_key="",
    )
    mgr = CheckpointManager(pg_without_key, allow_in_memory_fallback=False)
    with pytest.raises(RuntimeError, match="CHECKPOINT_ENCRYPTION_KEY"):
        mgr.startup()


def test_encrypted_serializer_round_trip_blocks_tampering_and_disallows_pickle():
    key_b64 = base64.urlsafe_b64encode(secrets.token_bytes(32)).decode("ascii")
    cfg = Settings(database_url="", checkpoint_encryption_key=key_b64)

    serde_a = build_checkpoint_serializer(cfg, require_encryption=True)
    serde_b = build_checkpoint_serializer(cfg, require_encryption=True)

    payload = {"original_text": "Confidential complaint from Citizen", "confidence": 0.82}
    typ, encrypted = serde_a.dumps_typed(payload)
    assert typ.endswith("+aes256gcm")
    assert b"Confidential complaint" not in encrypted

    restored = serde_b.loads_typed((typ, encrypted))
    assert restored == payload

    tampered = encrypted[:-1] + bytes([encrypted[-1] ^ 0xFF])
    with pytest.raises(InvalidTag):
        serde_b.loads_typed((typ, tampered))

    # Strict deserialization rejects pickle payloads even if encrypted with valid key
    with pytest.raises(Exception):
        serde_b.loads_typed(("pickle", serde_b.cipher.encrypt(b"cos\nsystem\n")[1]))  # type: ignore[attr-defined]


def test_intake_state_privacy_and_langsmith_redaction():
    sensitive_text = "My phone is 9876543210 and email citizen@example.com regarding official misconduct."
    assert "[REDACTED_PHONE]" in mask_pii_text(sensitive_text)
    assert "[REDACTED_EMAIL]" in mask_pii_text(sensitive_text)
    assert mask_pii_text(sensitive_text, sensitive=True) == "[REDACTED_PROTECTED_CASE]"

    state = build_initial_intake_state(
        request_id="req-privacy-1",
        citizen_session_id="sess-1",
        owner_actor_id="cit-1",
        intake_mode="text",
        language_hint="mr",
        original_text=sensitive_text,
        external_tracing_enabled=True,
    )
    state["sensitive"] = True
    state["identity_hiding"] = True
    state["policy_decision"] = "HUMAN_REVIEW"
    state["policy_reason_codes"] = ["SENSITIVE_CASE", "IDENTITY_HIDING_ENABLED"]

    assert should_disable_external_tracing(state) is True
    trace_safe = sanitize_state_for_trace(state)
    assert trace_safe["external_tracing_enabled"] is False
    assert "9876543210" not in str(trace_safe)
    assert "citizen@example.com" not in str(trace_safe)
    assert "misconduct" not in str(trace_safe)


def test_intake_session_ownership_prevents_idor(tmp_path: Path):
    db_file = tmp_path / "session_security.db"
    engine = build_engine(database_url=f"sqlite:///{db_file.as_posix()}")
    Base.metadata.create_all(bind=engine)
    SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, future=True)

    owner = ActorContext(actor_type="CITIZEN", actor_id="citizen-owner", session_id="sess-owner")
    attacker = ActorContext(actor_type="CITIZEN", actor_id="citizen-other", session_id="sess-other")
    officer = ActorContext(actor_type="OFFICER", actor_id="officer-1")

    key_b64 = base64.urlsafe_b64encode(secrets.token_bytes(32)).decode("ascii")
    mem_saver = InMemorySaver(
        serde=build_checkpoint_serializer(Settings(checkpoint_encryption_key=key_b64), require_encryption=True)
    )
    graph = _build_interrupt_test_graph(mem_saver)

    with SessionLocal() as db:
        with pytest.raises(HTTPException) as non_cit_exc:
            create_intake_session(db, actor=officer, intake_mode="text", language_hint="en")
        assert non_cit_exc.value.status_code == 403

        session_row = create_intake_session(db, actor=owner, intake_mode="text", language_hint="hi")
        graph.invoke(
            {"request_id": session_row.request_id, "secret_complaint": "Private text", "confirmed": False},
            {"configurable": {"thread_id": session_row.request_id}},
        )

        # Owner can read checkpoint state
        owner_state = read_authorized_checkpoint_state(
            db, compiled_graph=graph, request_id=session_row.request_id, actor=owner
        )
        assert owner_state["secret_complaint"] == "Private text"

        # Another citizen (IDOR attempt) is blocked
        with pytest.raises(HTTPException) as idor_exc:
            read_authorized_checkpoint_state(
                db, compiled_graph=graph, request_id=session_row.request_id, actor=attacker
            )
        assert idor_exc.value.status_code == 403

        # Missing request_id returns 404
        with pytest.raises(HTTPException) as missing_exc:
            verify_intake_session_ownership(db, request_id="req-does-not-exist", actor=owner)
        assert missing_exc.value.status_code == 404

        # Expired unsubmitted session returns 410
        session_row.expires_at = datetime.now(timezone.utc) - timedelta(minutes=1)
        db.commit()
        with pytest.raises(HTTPException) as expired_exc:
            verify_intake_session_ownership(db, request_id=session_row.request_id, actor=owner)
        assert expired_exc.value.status_code == 410


def test_supabase_postgres_encrypted_checkpoint_persist_and_cross_instance_resume():
    if not settings.is_postgres_configured():
        pytest.skip("DATABASE_URL is not configured for live Supabase PostgreSQL verification.")
    # Verify stable key is configured in environment
    settings.resolved_checkpoint_encryption_key()

    test_thread_id = f"test-layer32-{secrets.token_hex(6)}"
    sentinel_plaintext = f"SensitiveMarker-{secrets.token_hex(8)}"

    mgr_a = CheckpointManager(settings, allow_in_memory_fallback=False, min_pool_size=1, max_pool_size=2)
    mgr_b = CheckpointManager(settings, allow_in_memory_fallback=False, min_pool_size=1, max_pool_size=2)

    try:
        saver_a = mgr_a.startup()
        schema_status = mgr_a.verify_postgres_schema()
        assert all(schema_status[tbl] for tbl in REQUIRED_CHECKPOINT_TABLES)

        graph_a = _build_interrupt_test_graph(saver_a)
        cfg = {"configurable": {"thread_id": test_thread_id}}
        paused = graph_a.invoke(
            {"request_id": test_thread_id, "secret_complaint": sentinel_plaintext, "confirmed": False},
            cfg,
        )
        assert "__interrupt__" in paused

        # Verify encrypted at rest in checkpoint_blobs (plaintext must not appear)
        assert mgr_a._pool is not None
        with mgr_a._pool.connection() as conn:
            blob_rows = conn.execute(
                "SELECT type, blob FROM checkpoint_blobs WHERE thread_id = %s AND blob IS NOT NULL",
                (test_thread_id,),
            ).fetchall()
            assert len(blob_rows) > 0
            assert all("+aes256gcm" in (row["type"] or "") for row in blob_rows)
            assert all(sentinel_plaintext.encode("utf-8") not in bytes(row["blob"]) for row in blob_rows)

            # Verify existing Layer 1/2 baseline counts remain intact
            counts = conn.execute(
                """
                SELECT
                    (SELECT count(*) FROM departments) AS depts,
                    (SELECT count(*) FROM categories) AS cats,
                    (SELECT count(*) FROM historical_grievances) AS hist
                """
            ).fetchone()
            assert counts == {"depts": 20, "cats": 30, "hist": 800}
    finally:
        mgr_a.shutdown()

    # Cross-instance resume from a brand new CheckpointManager instance
    try:
        saver_b = mgr_b.startup()
        graph_b = _build_interrupt_test_graph(saver_b)
        snapshot = graph_b.get_state(cfg)
        assert snapshot.values["secret_complaint"] == sentinel_plaintext
        assert snapshot.values["confirmed"] is False

        resumed = graph_b.invoke(Command(resume={"confirmed": True}), cfg)
        assert resumed["confirmed"] is True
        assert resumed["trace"] == ["prepared", "resumed"]
    finally:
        # Clean up test thread rows from Supabase checkpoint tables
        if mgr_b._pool is not None:
            with mgr_b._pool.connection() as conn:
                for table in ("checkpoint_writes", "checkpoint_blobs", "checkpoints"):
                    conn.execute(f"DELETE FROM {table} WHERE thread_id = %s", (test_thread_id,))
        mgr_b.shutdown()
