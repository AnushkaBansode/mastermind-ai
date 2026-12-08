from collections.abc import Generator

from sqlalchemy import create_engine, event
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import normalize_database_url, settings


def build_engine(
    database_url: str | None = None,
    connection_mode: str | None = None,
    for_migrations: bool = False,
) -> Engine:
    """Create a SQLAlchemy 2.0 engine configured for Supabase PostgreSQL (psycopg v3) or test SQLite."""
    if database_url:
        url = normalize_database_url(database_url)
    elif for_migrations:
        url = settings.resolved_migration_database_url()
    else:
        url = settings.resolved_database_url()

    mode = (connection_mode or settings.db_connection_mode).lower()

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

    return create_engine(
        url,
        future=True,
        pool_pre_ping=True,
        pool_size=5 if for_migrations else 10,
        max_overflow=5 if for_migrations else 20,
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
