import base64
from pathlib import Path
import secrets
import sys

from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from psycopg.rows import dict_row
from pydantic import ValidationError
import pytest
from sqlalchemy import create_engine, event, text
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import QueuePool

PROJECT_ROOT = Path(__file__).resolve().parents[1]
BACKEND_DIR = PROJECT_ROOT / "backend"
SCRIPTS_DIR = PROJECT_ROOT / "scripts"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))
if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))

from app.core.config import DEFAULT_RAW_DIR, Settings, is_transaction_pooler_url, settings as global_settings  # noqa: E402
from app.db.checkpointer import (  # noqa: E402
    CheckpointManager,
    _checkpoint_pool_kwargs,
    describe_checkpoint_connection_compatibility,
    setup_postgres_checkpoint_tables,
)
from app.db.session import build_engine, engine as global_runtime_engine, get_db  # noqa: E402
from app.main import create_application  # noqa: E402
from app.services.sla_service import SlaSweepScheduler  # noqa: E402


def test_sqlalchemy_pool_settings_defaults_and_env_overrides(monkeypatch: pytest.MonkeyPatch):
    """Verify conservative defaults for 15-client Supabase Session Mode and env overrides."""
    monkeypatch.delenv("DB_POOL_SIZE", raising=False)
    monkeypatch.delenv("DB_MAX_OVERFLOW", raising=False)
    monkeypatch.delenv("DB_POOL_TIMEOUT_SECONDS", raising=False)
    monkeypatch.delenv("DB_POOL_RECYCLE_SECONDS", raising=False)
    monkeypatch.delenv("DB_MIGRATION_POOL_SIZE", raising=False)
    monkeypatch.delenv("DB_MIGRATION_MAX_OVERFLOW", raising=False)

    defaults = Settings(_env_file=None)
    assert defaults.db_connection_mode == "session"
    assert defaults.db_pool_size == 3
    assert defaults.db_max_overflow == 2
    assert defaults.db_pool_timeout_seconds == 15.0
    assert defaults.db_pool_recycle_seconds == 300
    assert defaults.db_migration_pool_size == 1
    assert defaults.db_migration_max_overflow == 1

    monkeypatch.setenv("DB_POOL_SIZE", "4")
    monkeypatch.setenv("DB_MAX_OVERFLOW", "3")
    monkeypatch.setenv("DB_POOL_TIMEOUT_SECONDS", "20.5")
    monkeypatch.setenv("DB_POOL_RECYCLE_SECONDS", "600")
    monkeypatch.setenv("DB_MIGRATION_POOL_SIZE", "2")
    monkeypatch.setenv("DB_MIGRATION_MAX_OVERFLOW", "0")

    overridden = Settings(_env_file=None)
    assert overridden.db_pool_size == 4
    assert overridden.db_max_overflow == 3
    assert overridden.db_pool_timeout_seconds == 20.5
    assert overridden.db_pool_recycle_seconds == 600
    assert overridden.db_migration_pool_size == 2
    assert overridden.db_migration_max_overflow == 0


def test_build_engine_applies_runtime_migration_and_explicit_pool_settings():
    """Verify PostgreSQL runtime, migration, and explicit pool overrides without breaking Session Mode."""
    custom_settings = Settings(
        _env_file=None,
        db_connection_mode="session",
        db_pool_size=3,
        db_max_overflow=2,
        db_pool_timeout_seconds=12.0,
        db_pool_recycle_seconds=240,
        db_migration_pool_size=1,
        db_migration_max_overflow=1,
    )
    pg_url = "postgresql://user:pass@aws-1-ap-south-1.pooler.supabase.com:5432/postgres"

    runtime_engine = build_engine(database_url=pg_url, app_settings=custom_settings)
    migration_engine = build_engine(
        database_url=pg_url,
        for_migrations=True,
        app_settings=custom_settings,
    )
    explicit_engine = build_engine(
        database_url=pg_url,
        app_settings=custom_settings,
        pool_size=2,
        max_overflow=1,
        pool_timeout=8.0,
        pool_recycle=120,
    )
    try:
        assert "sslmode=require" in str(runtime_engine.url)
        assert runtime_engine.pool.size() == 3
        assert runtime_engine.pool._max_overflow == 2
        assert runtime_engine.pool._timeout == 12.0
        assert runtime_engine.pool._recycle == 240
        assert runtime_engine.pool._pre_ping is True

        assert migration_engine.pool.size() == 1
        assert migration_engine.pool._max_overflow == 1
        assert migration_engine.pool._timeout == 12.0
        assert migration_engine.pool._recycle == 240

        assert explicit_engine.pool.size() == 2
        assert explicit_engine.pool._max_overflow == 1
        assert explicit_engine.pool._timeout == 8.0
        assert explicit_engine.pool._recycle == 120
    finally:
        runtime_engine.dispose()
        migration_engine.dispose()
        explicit_engine.dispose()


def test_build_engine_preserves_session_vs_transaction_connect_args(monkeypatch: pytest.MonkeyPatch):
    """Verify Session Mode keeps default prepared statements while Transaction Mode sets prepare_threshold=None."""
    captured: list[dict[str, object]] = []
    real_create_engine = create_engine

    def _spy_create_engine(url: str, **kwargs):
        captured.append({"url": url, "kwargs": dict(kwargs)})
        return real_create_engine(url, **kwargs)

    monkeypatch.setattr("app.db.session.create_engine", _spy_create_engine)

    pg_url = "postgresql://user:pass@localhost:5432/postgres"
    sess_engine = build_engine(database_url=pg_url, connection_mode="session")
    tx_engine = build_engine(database_url=pg_url, connection_mode="transaction")
    try:
        assert len(captured) == 2
        assert captured[0]["kwargs"]["connect_args"] == {}
        assert captured[1]["kwargs"]["connect_args"] == {"prepare_threshold": None}
    finally:
        sess_engine.dispose()
        tx_engine.dispose()


def test_sqlite_engine_fk_and_queuepool_connection_reuse(tmp_path: Path):
    """Verify SQLite FK pragma preservation and QueuePool DBAPI connection reuse across sessions."""
    db_file = tmp_path / "pool_reuse_test.db"
    sqlite_engine = build_engine(database_url=f"sqlite:///{db_file.as_posix()}")
    # Explicit QueuePool engine to verify sequential session checkout/checkin reuses a single DBAPI connection
    reusable_engine = create_engine(
        f"sqlite:///{db_file.as_posix()}",
        poolclass=QueuePool,
        pool_size=2,
        max_overflow=1,
        pool_timeout=15.0,
        pool_recycle=300,
        pool_pre_ping=True,
    )
    try:
        with sqlite_engine.connect() as conn:
            fk_enabled = conn.execute(text("PRAGMA foreign_keys")).scalar_one()
            assert fk_enabled == 1

        SessionFactory = sessionmaker(bind=reusable_engine, autoflush=False, autocommit=False, future=True)
        conn_ids: list[int] = []
        for _ in range(5):
            with SessionFactory() as db:
                raw_conn = db.connection().connection.driver_connection
                conn_ids.append(id(raw_conn))
                db.execute(text("SELECT 1")).scalar_one()

        assert len(set(conn_ids)) == 1
        assert reusable_engine.pool.checkedout() == 0
    finally:
        sqlite_engine.dispose()
        reusable_engine.dispose()


def test_checkpoint_pool_settings_defaults_env_overrides_and_validation(
    monkeypatch: pytest.MonkeyPatch,
):
    """Verify conservative LangGraph checkpointer pool defaults, env overrides, and bounds validation."""
    for key in (
        "CHECKPOINT_POOL_MIN_SIZE",
        "CHECKPOINT_POOL_MAX_SIZE",
        "CHECKPOINT_POOL_TIMEOUT_SECONDS",
        "CHECKPOINT_POOL_MAX_IDLE_SECONDS",
    ):
        monkeypatch.delenv(key, raising=False)

    defaults = Settings(_env_file=None)
    assert defaults.checkpoint_pool_min_size == 1
    assert defaults.checkpoint_pool_max_size == 2
    assert defaults.checkpoint_pool_timeout_seconds == 15.0
    assert defaults.checkpoint_pool_max_idle_seconds == 120.0

    monkeypatch.setenv("CHECKPOINT_POOL_MIN_SIZE", "0")
    monkeypatch.setenv("CHECKPOINT_POOL_MAX_SIZE", "3")
    monkeypatch.setenv("CHECKPOINT_POOL_TIMEOUT_SECONDS", "25.0")
    monkeypatch.setenv("CHECKPOINT_POOL_MAX_IDLE_SECONDS", "90.0")

    overridden = Settings(_env_file=None)
    assert overridden.checkpoint_pool_min_size == 0
    assert overridden.checkpoint_pool_max_size == 3
    assert overridden.checkpoint_pool_timeout_seconds == 25.0
    assert overridden.checkpoint_pool_max_idle_seconds == 90.0

    # Invalid min > max must fail validation
    with pytest.raises(ValidationError):
        Settings(_env_file=None, checkpoint_pool_min_size=3, checkpoint_pool_max_size=2)

    # Negative min_size, zero max_size, and out-of-range timeout/idle must fail validation
    with pytest.raises(ValidationError):
        Settings(_env_file=None, checkpoint_pool_min_size=-1)
    with pytest.raises(ValidationError):
        Settings(_env_file=None, checkpoint_pool_max_size=0)
    with pytest.raises(ValidationError):
        Settings(_env_file=None, checkpoint_pool_timeout_seconds=0.0)
    with pytest.raises(ValidationError):
        Settings(_env_file=None, checkpoint_pool_max_idle_seconds=0.0)


def test_checkpoint_manager_propagates_pool_settings_and_preserves_postgres_kwargs(
    monkeypatch: pytest.MonkeyPatch,
):
    """Verify CheckpointManager passes pool settings and exact Session Mode kwargs into ConnectionPool."""
    pool_calls: list[dict[str, object]] = []
    saver_calls: list[dict[str, object]] = []

    class _FakeConnectionPool:
        def __init__(self, **kwargs):
            self.closed = False
            pool_calls.append(dict(kwargs))

        def close(self) -> None:
            self.closed = True

    class _FakePostgresSaver:
        def __init__(self, conn, serde=None):
            self.conn = conn
            self.serde = serde
            saver_calls.append({"conn": conn, "serde": serde})

    monkeypatch.setattr("app.db.checkpointer.ConnectionPool", _FakeConnectionPool)
    monkeypatch.setattr("app.db.checkpointer.PostgresSaver", _FakePostgresSaver)

    key_b64 = base64.urlsafe_b64encode(secrets.token_bytes(32)).decode("ascii")
    cfg = Settings(
        _env_file=None,
        database_url="postgresql://user:pass@aws-1-ap-south-1.pooler.supabase.com:5432/postgres",
        db_connection_mode="session",
        checkpoint_encryption_key=key_b64,
        checkpoint_pool_min_size=1,
        checkpoint_pool_max_size=2,
        checkpoint_pool_timeout_seconds=15.0,
        checkpoint_pool_max_idle_seconds=120.0,
    )

    mgr = CheckpointManager(cfg, allow_in_memory_fallback=False)
    saver = mgr.startup()
    assert isinstance(saver, _FakePostgresSaver)
    assert len(pool_calls) == 1
    captured = pool_calls[0]
    assert str(captured["conninfo"]).startswith("postgresql://")
    assert "sslmode=require" in str(captured["conninfo"])
    assert captured["min_size"] == 1
    assert captured["max_size"] == 2
    assert captured["timeout"] == 15.0
    assert captured["max_idle"] == 120.0
    assert captured["open"] is True
    assert captured["kwargs"] == {
        "autocommit": True,
        "prepare_threshold": 0,
        "row_factory": dict_row,
    }
    assert _checkpoint_pool_kwargs() == captured["kwargs"]

    pool_ref = mgr._pool
    mgr.shutdown()
    assert getattr(pool_ref, "closed", False) is True
    assert mgr._pool is None
    assert mgr._checkpointer is None

    # Invalid explicit CheckpointManager overrides must raise ValueError
    with pytest.raises(ValueError):
        CheckpointManager(cfg, min_pool_size=3, max_pool_size=2)
    with pytest.raises(ValueError):
        CheckpointManager(cfg, min_pool_size=-1, max_pool_size=2)
    with pytest.raises(ValueError):
        CheckpointManager(cfg, min_pool_size=0, max_pool_size=0)
    with pytest.raises(ValueError):
        CheckpointManager(cfg, pool_timeout_seconds=0)
    with pytest.raises(ValueError):
        CheckpointManager(cfg, pool_max_idle_seconds=0)


def test_fastapi_lifespan_disposes_owned_engine_and_orders_cleanup(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
):
    """Verify Step 3: normal shutdown stops scheduler, shuts down checkpointer, then disposes owned engine."""
    db_file = tmp_path / "lifespan_owned.db"
    owned_engine = create_engine(
        f"sqlite:///{db_file.as_posix()}",
        poolclass=QueuePool,
        pool_size=2,
        max_overflow=1,
        connect_args={"check_same_thread": False},
    )
    events: list[str] = []

    orig_stop = SlaSweepScheduler.stop
    orig_shutdown = CheckpointManager.shutdown
    orig_dispose = owned_engine.dispose

    async def _spy_stop(self):
        events.append("scheduler.stop")
        return await orig_stop(self)

    def _spy_shutdown(self):
        events.append("checkpointer.shutdown")
        return orig_shutdown(self)

    def _spy_dispose():
        events.append("engine.dispose")
        return orig_dispose()

    monkeypatch.setattr(SlaSweepScheduler, "stop", _spy_stop)
    monkeypatch.setattr(CheckpointManager, "shutdown", _spy_shutdown)
    monkeypatch.setattr(owned_engine, "dispose", _spy_dispose)

    custom_cfg = Settings(
        _env_file=None,
        app_env="development",
        database_url="",
        sla_sweep_enabled=True,
        sla_sweep_interval_seconds=300.0,
    )
    test_app = create_application(custom_cfg, db_engine=owned_engine)

    TestingSession = sessionmaker(bind=owned_engine, autoflush=False, autocommit=False, future=True)

    def _override_get_db():
        db = TestingSession()
        try:
            yield db
        finally:
            db.close()

    test_app.dependency_overrides[get_db] = _override_get_db

    # Repeated startup/shutdown cycles work cleanly and dispose owned engine on each exit
    for _cycle in range(2):
        events.clear()
        with TestClient(test_app) as client:
            health = client.get("/api/health")
            assert health.status_code == 200
            assert test_app.state.db_engine is owned_engine
            assert test_app.state.sla_scheduler._task is not None
        assert events == ["scheduler.stop", "checkpointer.shutdown", "engine.dispose"]
        assert test_app.state.sla_scheduler._task is None
        assert test_app.state.checkpoint_manager._pool is None

    test_app.dependency_overrides.clear()
    owned_engine.dispose()


def test_fastapi_lifespan_cleanup_resilient_to_shutdown_exceptions_and_partial_startup(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
):
    """Verify Step 3: engine.dispose() still runs if scheduler.stop() or manager.shutdown() raises, and partial startup is safe."""
    db_file = tmp_path / "lifespan_resilient.db"
    owned_engine = create_engine(
        f"sqlite:///{db_file.as_posix()}",
        connect_args={"check_same_thread": False},
    )
    events: list[str] = []

    async def _failing_stop(self):
        events.append("scheduler.stop:error")
        raise RuntimeError("simulated scheduler stop failure")

    def _failing_shutdown(self):
        events.append("checkpointer.shutdown:error")
        raise RuntimeError("simulated checkpointer shutdown failure")

    orig_dispose = owned_engine.dispose

    def _spy_dispose():
        events.append("engine.dispose")
        return orig_dispose()

    monkeypatch.setattr(SlaSweepScheduler, "stop", _failing_stop)
    monkeypatch.setattr(CheckpointManager, "shutdown", _failing_shutdown)
    monkeypatch.setattr(owned_engine, "dispose", _spy_dispose)

    custom_cfg = Settings(
        _env_file=None,
        app_env="development",
        database_url="",
        sla_sweep_enabled=False,
    )
    test_app = create_application(custom_cfg, db_engine=owned_engine)

    with TestClient(test_app) as client:
        assert client.app is test_app

    assert events == [
        "scheduler.stop:error",
        "checkpointer.shutdown:error",
        "engine.dispose",
    ]

    # Partial startup failure (before scheduler/manager complete) still attempts engine disposal without crashing cleanup
    events.clear()
    partial_cfg = Settings(
        _env_file=None,
        app_env="production",
        database_url="",
        auth_secret_key="",
    )
    partial_app = create_application(partial_cfg, db_engine=owned_engine)
    with pytest.raises(RuntimeError, match="AUTH_SECRET_KEY"):
        with TestClient(partial_app):
            pass
    assert events == ["engine.dispose"]


def test_fastapi_lifespan_does_not_dispose_foreign_or_shared_engine(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
):
    """Verify Step 3: isolated custom-settings apps never dispose global session.engine, while global-settings app owns it."""
    dispose_calls: list[str] = []
    orig_global_dispose = global_runtime_engine.dispose

    def _spy_global_dispose():
        dispose_calls.append("global_engine.dispose")
        return orig_global_dispose()

    monkeypatch.setattr(global_runtime_engine, "dispose", _spy_global_dispose)

    foreign_cfg = Settings(
        _env_file=None,
        app_env="development",
        database_url="",
        sla_sweep_enabled=False,
    )
    foreign_app = create_application(foreign_cfg)
    with TestClient(foreign_app):
        assert foreign_app.state.db_engine is None
    assert dispose_calls == []

    # Global-settings application DOES own and dispose global_runtime_engine on shutdown
    global_app = create_application(global_settings)
    db_file = tmp_path / "override_only.db"
    sqlite_engine = build_engine(database_url=f"sqlite:///{db_file.as_posix()}")
    TestingSession = sessionmaker(bind=sqlite_engine, autoflush=False, autocommit=False, future=True)

    def _override_get_db():
        db = TestingSession()
        try:
            yield db
        finally:
            db.close()

    global_app.dependency_overrides[get_db] = _override_get_db
    try:
        with TestClient(global_app) as client:
            assert global_app.state.db_engine is global_runtime_engine
            assert client.get("/api/health").status_code == 200
        assert dispose_calls == ["global_engine.dispose"]
    finally:
        global_app.dependency_overrides.clear()
        sqlite_engine.dispose()


def _instrument_build_engine(events: list[str], *, real_build_engine=build_engine):
    """Wrap build_engine to record DBAPI checkin/connection close ordering before engine.dispose()."""
    created_engines = []

    def _wrapped(*args, **kwargs):
        eng = real_build_engine(*args, **kwargs)
        created_engines.append(eng)
        events.append("engine.created")

        @event.listens_for(eng, "checkin")
        def _on_checkin(_dbapi_conn, _conn_record):
            events.append("conn.checkin")

        orig_dispose = eng.dispose

        def _spy_dispose():
            events.append("engine.dispose")
            return orig_dispose()

        eng.dispose = _spy_dispose  # type: ignore[method-assign]
        return eng

    return _wrapped, created_engines


def test_alembic_online_migration_disposes_engine_on_success_and_failure(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
):
    """Verify Step 4: Alembic run_migrations_online closes connection and disposes engine on success & error."""
    db_file = tmp_path / "alembic_step4.db"
    db_url = f"sqlite:///{db_file.as_posix()}"
    monkeypatch.setenv("MIGRATION_DATABASE_URL", db_url)
    monkeypatch.setattr(global_settings, "migration_database_url", db_url)

    events: list[str] = []
    wrapped_build, _engines = _instrument_build_engine(events)
    monkeypatch.setattr("app.db.session.build_engine", wrapped_build)

    cfg = Config(str(BACKEND_DIR / "alembic.ini"))
    cfg.set_main_option("script_location", str(BACKEND_DIR / "alembic"))
    command.upgrade(cfg, "head")

    assert "engine.created" in events
    assert "engine.dispose" in events
    assert events[-1] == "engine.dispose"
    # Migration connection must check in / close before engine.dispose()
    last_checkin = max(i for i, e in enumerate(events) if e == "conn.checkin")
    dispose_idx = events.index("engine.dispose")
    assert last_checkin < dispose_idx

    # Failure path: migration error must still close connection and dispose engine
    events.clear()
    from alembic import context as alembic_context

    def _failing_run_migrations():
        raise RuntimeError("simulated alembic failure")

    monkeypatch.setattr(alembic_context, "run_migrations", _failing_run_migrations)
    with pytest.raises(RuntimeError, match="simulated alembic failure"):
        command.upgrade(cfg, "head")

    assert "engine.created" in events
    assert events[-1] == "engine.dispose"
    last_checkin_err = max(i for i, e in enumerate(events) if e == "conn.checkin")
    assert last_checkin_err < events.index("engine.dispose")


def test_cli_scripts_close_sessions_and_dispose_engines_on_success_and_error(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
):
    """Verify Step 4: all 5 CLI scripts close active sessions/connections before disposing engine on success & failure."""
    import demo_seed
    import import_data as import_data_mod
    import index_historical_grievances as rag_script
    import migrate_to_postgres as mig_script
    import train_sla_model as sla_script

    db_file = tmp_path / "cli_step4.db"
    db_url = f"sqlite:///{db_file.as_posix()}"
    chroma_dir = tmp_path / "chroma_cli"
    model_path = tmp_path / "sla_cli.joblib"

    events: list[str] = []
    orig_session_close = Session.close

    def _spy_session_close(self):
        events.append("session.close")
        return orig_session_close(self)

    monkeypatch.setattr(Session, "close", _spy_session_close)

    def _assert_session_and_conn_closed_before_dispose() -> None:
        assert "session.close" in events
        assert "conn.checkin" in events
        assert events[-1] == "engine.dispose"
        dispose_idx = len(events) - 1
        assert max(i for i, e in enumerate(events) if e == "session.close") < dispose_idx
        assert max(i for i, e in enumerate(events) if e == "conn.checkin") < dispose_idx

    # 1. import_data.py (success + exception)
    events.clear()
    wrapped, _ = _instrument_build_engine(events)
    monkeypatch.setattr(import_data_mod, "build_engine", wrapped)
    summary = import_data_mod.import_data(raw_dir=DEFAULT_RAW_DIR, database_url=db_url)
    assert summary.departments_count == 20
    _assert_session_and_conn_closed_before_dispose()

    events.clear()

    def _fail_commit(self):
        raise RuntimeError("simulated import_data commit error")

    monkeypatch.setattr(Session, "commit", _fail_commit)
    with pytest.raises(RuntimeError, match="simulated import_data commit error"):
        import_data_mod.import_data(raw_dir=DEFAULT_RAW_DIR, database_url=db_url)
    _assert_session_and_conn_closed_before_dispose()
    monkeypatch.undo()
    monkeypatch.setattr(Session, "close", _spy_session_close)

    # 2. migrate_to_postgres.py verify_against_sqlite_readonly (success + mismatch error)
    events.clear()
    wrapped_mig, _ = _instrument_build_engine(events)
    monkeypatch.setattr(mig_script, "build_engine", wrapped_mig)
    verified = mig_script.verify_against_sqlite_readonly(target_db_url=db_url)
    assert verified == {"departments": 20, "categories": 30, "historical_grievances": 800}
    _assert_session_and_conn_closed_before_dispose()

    empty_db_url = f"sqlite:///{(tmp_path / 'empty_cli.db').as_posix()}"
    empty_engine = build_engine(empty_db_url)
    try:
        import_data_mod.Base.metadata.create_all(bind=empty_engine)
    finally:
        empty_engine.dispose()
    events.clear()
    with pytest.raises(AssertionError, match="Row count mismatch"):
        mig_script.verify_against_sqlite_readonly(target_db_url=empty_db_url)
    _assert_session_and_conn_closed_before_dispose()

    # 3. index_historical_grievances.py (success + exception)
    events.clear()
    wrapped_rag, _ = _instrument_build_engine(events)
    monkeypatch.setattr(rag_script, "build_engine", wrapped_rag)
    rag_summary = rag_script.index_historical_grievances_from_db(
        database_url=db_url,
        persist_directory=chroma_dir,
        batch_size=200,
    )
    assert rag_summary.collection_count == 800
    _assert_session_and_conn_closed_before_dispose()

    events.clear()

    def _boom_rag(session, *_args, **_kwargs):
        session.execute(text("SELECT 1"))
        raise RuntimeError("simulated rag indexing failure")

    monkeypatch.setattr(rag_script, "index_historical_grievances", _boom_rag)
    with pytest.raises(RuntimeError, match="simulated rag indexing failure"):
        rag_script.index_historical_grievances_from_db(
            database_url=db_url,
            persist_directory=chroma_dir,
        )
    _assert_session_and_conn_closed_before_dispose()

    # 4. train_sla_model.py (success + exception)
    events.clear()
    wrapped_sla, _ = _instrument_build_engine(events)
    monkeypatch.setattr(sla_script, "build_engine", wrapped_sla)
    report = sla_script.train_sla_model_from_db(
        database_url=db_url,
        output_path=model_path,
        random_state=42,
    )
    assert "selected_model" in report
    _assert_session_and_conn_closed_before_dispose()

    events.clear()
    with pytest.raises(Exception):
        sla_script.train_sla_model_from_db(
            database_url=empty_db_url,
            output_path=model_path,
        )
    _assert_session_and_conn_closed_before_dispose()

    # 5. demo_seed.py main() (success + exception)
    events.clear()
    wrapped_demo, _ = _instrument_build_engine(events)
    monkeypatch.setattr(demo_seed, "build_engine", wrapped_demo)
    monkeypatch.setattr(sys, "argv", ["demo_seed.py", "--seed", "--database-url", db_url])
    demo_seed.main()
    _assert_session_and_conn_closed_before_dispose()

    events.clear()

    def _boom_seed(session, *_args, **_kwargs):
        session.execute(text("SELECT 1"))
        raise RuntimeError("simulated demo seed failure")

    monkeypatch.setattr(demo_seed, "seed_demo_scenarios", _boom_seed)
    monkeypatch.setattr(sys, "argv", ["demo_seed.py", "--reset", "--database-url", db_url])
    with pytest.raises(RuntimeError, match="simulated demo seed failure"):
        demo_seed.main()
    _assert_session_and_conn_closed_before_dispose()


def test_session_vs_transaction_url_resolution_and_prepared_statement_config(
    monkeypatch: pytest.MonkeyPatch,
):
    """Verify Step 5: URL resolution, runtime/migration mode separation, and prepared-statement args."""
    session_uri = "postgresql://user:pass@aws-1-ap-south-1.pooler.supabase.com:5432/postgres"
    tx_uri = "postgresql://user:pass@aws-1-ap-south-1.pooler.supabase.com:6543/postgres"

    assert is_transaction_pooler_url(tx_uri) is True
    assert is_transaction_pooler_url(session_uri) is False
    assert is_transaction_pooler_url("sqlite:///./local.db") is False

    # Active Session Mode defaults remain unchanged
    sess_cfg = Settings(
        _env_file=None,
        database_url=session_uri,
        migration_database_url="",
        db_connection_mode="session",
    )
    assert sess_cfg.resolved_connection_mode(for_migrations=False) == "session"
    assert sess_cfg.resolved_connection_mode(for_migrations=True) == "session"
    assert sess_cfg.resolve_checkpoint_postgres_uri(for_migrations=False).startswith("postgresql://")
    assert sess_cfg.resolve_checkpoint_postgres_uri(for_migrations=True).startswith("postgresql://")

    # Separate runtime Transaction Mode (:6543) and migration Session Mode (:5432)
    split_cfg = Settings(
        _env_file=None,
        database_url=tx_uri,
        migration_database_url=session_uri,
        db_connection_mode="transaction",
    )
    assert ":6543/" in split_cfg.resolved_database_url(require_postgres=True)
    assert ":5432/" in split_cfg.resolved_migration_database_url(require_postgres=True)
    assert split_cfg.resolved_connection_mode(for_migrations=False) == "transaction"
    assert split_cfg.resolved_connection_mode(for_migrations=True) == "session"
    assert ":6543/" in split_cfg.resolve_checkpoint_postgres_uri(for_migrations=False)
    assert ":5432/" in split_cfg.resolve_checkpoint_postgres_uri(for_migrations=True)

    # Even if db_connection_mode is left as 'session', port 6543 is safely detected as transaction mode for SQLAlchemy
    auto_tx_cfg = Settings(
        _env_file=None,
        database_url=tx_uri,
        migration_database_url=session_uri,
        db_connection_mode="session",
    )
    assert auto_tx_cfg.resolved_connection_mode(for_migrations=False) == "transaction"
    assert auto_tx_cfg.resolved_connection_mode(for_migrations=True) == "session"

    captured: list[dict[str, object]] = []
    real_create_engine = create_engine

    def _spy_create_engine(url: str, **kwargs):
        captured.append({"url": url, "kwargs": dict(kwargs)})
        return real_create_engine(url, **kwargs)

    monkeypatch.setattr("app.db.session.create_engine", _spy_create_engine)

    # 1. Session Mode runtime & migration keep default prepared statements (connect_args == {})
    e_sess_rt = build_engine(app_settings=sess_cfg, for_migrations=False)
    e_sess_mig = build_engine(app_settings=sess_cfg, for_migrations=True)
    # 2. Split config: runtime (:6543) disables prepared statements, migration (:5432) preserves Session Mode!
    e_split_rt = build_engine(app_settings=split_cfg, for_migrations=False)
    e_split_mig = build_engine(app_settings=split_cfg, for_migrations=True)
    # 3. Port 6543 safety auto-detection when db_connection_mode wasn't updated
    e_auto_tx = build_engine(app_settings=auto_tx_cfg, for_migrations=False)
    try:
        assert captured[0]["kwargs"]["connect_args"] == {}
        assert captured[1]["kwargs"]["connect_args"] == {}
        assert captured[2]["kwargs"]["connect_args"] == {"prepare_threshold": None}
        assert captured[3]["kwargs"]["connect_args"] == {}
        assert captured[4]["kwargs"]["connect_args"] == {"prepare_threshold": None}
    finally:
        for eng in (e_sess_rt, e_sess_mig, e_split_rt, e_split_mig, e_auto_tx):
            eng.dispose()


def test_checkpoint_mode_compatibility_audit_and_migration_guard():
    """Verify Step 5: Session Mode checkpointer kwargs preserved and setup rejects Transaction Mode (:6543)."""
    session_uri = "postgresql://user:pass@aws-1-ap-south-1.pooler.supabase.com:5432/postgres"
    tx_uri = "postgresql://user:pass@aws-1-ap-south-1.pooler.supabase.com:6543/postgres"

    assert _checkpoint_pool_kwargs() == {
        "autocommit": True,
        "prepare_threshold": 0,
        "row_factory": dict_row,
    }

    sess_cfg = Settings(_env_file=None, database_url=session_uri, db_connection_mode="session")
    diag = describe_checkpoint_connection_compatibility(sess_cfg)
    assert diag["runtime_mode"] == "session"
    assert diag["migration_mode"] == "session"
    assert diag["session_mode_verified"] is True
    assert diag["transaction_mode_compatible"] is False
    assert diag["checkpoint_kwargs"]["prepare_threshold"] == 0

    bad_mig_cfg = Settings(_env_file=None, database_url=tx_uri, db_connection_mode="transaction")
    with pytest.raises(RuntimeError, match="Session Mode"):
        setup_postgres_checkpoint_tables(bad_mig_cfg, for_migrations=True)
