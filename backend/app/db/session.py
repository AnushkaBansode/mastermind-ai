from collections.abc import Generator

from sqlalchemy import create_engine, event
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import Settings, normalize_database_url, settings


def build_engine(
    database_url: str | None = None,
    connection_mode: str | None = None,
    for_migrations: bool = False,
    *,
    app_settings: Settings | None = None,
    pool_size: int | None = None,
    max_overflow: int | None = None,
    pool_timeout: float | None = None,
    pool_recycle: int | None = None,
) -> Engine:
    """Create a SQLAlchemy 2.0 engine configured for Supabase PostgreSQL (psycopg v3) or test SQLite."""
    active_settings = app_settings or settings

    if database_url:
        url = normalize_database_url(database_url)
    elif for_migrations:
        url = active_settings.resolved_migration_database_url()
    else:
        url = active_settings.resolved_database_url()

    if connection_mode is not None:
        mode = connection_mode.lower()
    else:
        mode = active_settings.resolved_connection_mode(
            for_migrations=for_migrations,
            target_url=url,
        )

    if url.startswith("sqlite"):
        engine = create_engine(
            url,
            future=True,
            pool_pre_ping=True,
            connect_args={"check_same_thread": False},
        )

        @event.listens_for(engine, "connect")
        def _enable_sqlite_fk(dbapi_conn, _conn_record) -> None:
            cursor = dbapi_conn.cursor()
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.close()

        return engine

    connect_args: dict[str, object] = {}
    if mode == "transaction":
        # Supabase Transaction Pooler (PgBouncer port 6543) does not support prepared statements
        connect_args["prepare_threshold"] = None

    resolved_pool_size = (
        pool_size
        if pool_size is not None
        else (
            active_settings.db_migration_pool_size
            if for_migrations
            else active_settings.db_pool_size
        )
    )
    resolved_max_overflow = (
        max_overflow
        if max_overflow is not None
        else (
            active_settings.db_migration_max_overflow
            if for_migrations
            else active_settings.db_max_overflow
        )
    )
    resolved_pool_timeout = (
        pool_timeout if pool_timeout is not None else active_settings.db_pool_timeout_seconds
    )
    resolved_pool_recycle = (
        pool_recycle if pool_recycle is not None else active_settings.db_pool_recycle_seconds
    )

    return create_engine(
        url,
        future=True,
        pool_pre_ping=True,
        pool_size=resolved_pool_size,
        max_overflow=resolved_max_overflow,
        pool_timeout=resolved_pool_timeout,
        pool_recycle=resolved_pool_recycle,
        connect_args=connect_args,
    )


engine = build_engine()
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, future=True)


def get_db() -> Generator[Session, None, None]:
    """Yield a database session per request and ensure cleanup."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
