"""Safe, repeatable migration & verification script for Supabase PostgreSQL.

Preserves data/raw/*.csv and data/processed/mastermind_dev.db completely unchanged.
"""

from __future__ import annotations

import argparse
import sqlite3
import sys
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[1]
BACKEND_DIR = PROJECT_ROOT / "backend"
SCRIPTS_DIR = PROJECT_ROOT / "scripts"
for p in (str(BACKEND_DIR), str(SCRIPTS_DIR)):
    if p not in sys.path:
        sys.path.insert(0, p)

from sqlalchemy import func, select  # noqa: E402
from sqlalchemy.orm import Session  # noqa: E402

from app.core.config import DEFAULT_RAW_DIR, DEFAULT_SQLITE_PATH, settings  # noqa: E402
from app.db.models import CategoryMaster, Department, HistoricalGrievance  # noqa: E402
from app.db.session import build_engine  # noqa: E402
from import_data import import_data  # noqa: E402


def verify_against_sqlite_readonly(
    target_db_url: str,
    sqlite_path: Path = DEFAULT_SQLITE_PATH,
) -> dict[str, int]:
    """Verify PostgreSQL counts, FK joins, and safety invariants against read-only SQLite reference."""
    if not sqlite_path.exists():
        raise FileNotFoundError(f"Reference SQLite database not found: {sqlite_path}")

    ro_uri = f"file:{sqlite_path.as_posix()}?mode=ro"
    with sqlite3.connect(ro_uri, uri=True) as conn:
        sq_depts = conn.execute("SELECT COUNT(*) FROM departments").fetchone()[0]
        sq_cats = conn.execute("SELECT COUNT(*) FROM categories").fetchone()[0]
        sq_hist = conn.execute("SELECT COUNT(*) FROM historical_grievances").fetchone()[0]

    engine = build_engine(database_url=target_db_url)
    try:
        with Session(engine) as session:
            pg_depts = session.scalar(select(func.count()).select_from(Department)) or 0
            pg_cats = session.scalar(select(func.count()).select_from(CategoryMaster)) or 0
            pg_hist = session.scalar(select(func.count()).select_from(HistoricalGrievance)) or 0

            dangling_cats = session.scalar(
                select(func.count())
                .select_from(CategoryMaster)
                .where(~CategoryMaster.responsible_department_id.in_(select(Department.department_id)))
            ) or 0
            dangling_hist_cat = session.scalar(
                select(func.count())
                .select_from(HistoricalGrievance)
                .where(~HistoricalGrievance.category_id.in_(select(CategoryMaster.category_id)))
            ) or 0
            dangling_hist_dept = session.scalar(
                select(func.count())
                .select_from(HistoricalGrievance)
                .where(~HistoricalGrievance.department_id.in_(select(Department.department_id)))
            ) or 0
            unsafe_sensitive = session.scalar(
                select(func.count())
                .select_from(HistoricalGrievance)
                .where(HistoricalGrievance.sensitive.is_(True), HistoricalGrievance.ai_auto_closed.is_(True))
            ) or 0
    finally:
        engine.dispose()

    if (pg_depts, pg_cats, pg_hist) != (sq_depts, sq_cats, sq_hist):
        raise AssertionError(
            f"Row count mismatch vs SQLite reference: target={(pg_depts, pg_cats, pg_hist)} != sqlite={(sq_depts, sq_cats, sq_hist)}"
        )
    if dangling_cats or dangling_hist_cat or dangling_hist_dept:
        raise AssertionError(
            f"Foreign-key integrity failure: {(dangling_cats, dangling_hist_cat, dangling_hist_dept)}"
        )
    if unsafe_sensitive != 0:
        raise AssertionError(f"Found {unsafe_sensitive} sensitive records with ai_auto_closed=True")

    return {
        "departments": pg_depts,
        "categories": pg_cats,
        "historical_grievances": pg_hist,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Import and verify data in Supabase PostgreSQL.")
    parser.add_argument(
        "--database-url",
        default=None,
        help="Optional target database URL override; defaults to DATABASE_URL from .env.",
    )
    args = parser.parse_args()

    target_url = args.database_url or settings.resolved_database_url(require_postgres=True)
    summary = import_data(raw_dir=DEFAULT_RAW_DIR, database_url=target_url)
    verified = verify_against_sqlite_readonly(target_db_url=target_url)
    print(
        "PostgreSQL migration & read-only SQLite parity verification passed: "
        f"departments={verified['departments']} (imported={summary.departments_count}), "
        f"categories={verified['categories']} (imported={summary.categories_count}), "
        f"historical_grievances={verified['historical_grievances']} (imported={summary.historical_grievances_count})."
    )


if __name__ == "__main__":
    main()
