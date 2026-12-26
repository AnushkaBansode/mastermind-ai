"""Idempotent CSV validator and importer for MASTERmind AI Layer 1 Data Foundation."""

from __future__ import annotations

import csv
import sys
from dataclasses import dataclass
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[1]
BACKEND_DIR = PROJECT_ROOT / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from sqlalchemy import func, select  # noqa: E402
from sqlalchemy.orm import Session  # noqa: E402

from app.core.config import DEFAULT_RAW_DIR  # noqa: E402
from app.db.base import Base  # noqa: E402
from app.db.models import CategoryMaster, Department, HistoricalGrievance  # noqa: E402
from app.db.session import build_engine  # noqa: E402
from app.schemas.data_models import (  # noqa: E402
    CategoryMasterCsvRow,
    DepartmentCsvRow,
    HistoricalGrievanceCsvRow,
)

REQUIRED_DEPARTMENT_COLS = set(DepartmentCsvRow.model_fields.keys())
REQUIRED_CATEGORY_COLS = set(CategoryMasterCsvRow.model_fields.keys())
REQUIRED_HISTORY_COLS = set(HistoricalGrievanceCsvRow.model_fields.keys())


@dataclass(frozen=True)
class ImportSummary:
    departments_count: int
    categories_count: int
    historical_grievances_count: int


def _read_csv_rows(path: Path, expected_cols: set[str]) -> list[dict[str, str]]:
    if not path.exists():
        raise FileNotFoundError(f"Required CSV file not found: {path}")
    with path.open("r", encoding="utf-8-sig", newline="") as handle:
        reader = csv.DictReader(handle)
        if not reader.fieldnames:
            raise ValueError(f"CSV file has no header row: {path}")
        actual_cols = set(reader.fieldnames)
        missing = sorted(expected_cols - actual_cols)
        if missing:
            raise ValueError(f"Missing required columns in {path.name}: {missing}")
        return list(reader)


def import_data(raw_dir: Path = DEFAULT_RAW_DIR, database_url: str | None = None) -> ImportSummary:
    """Validate raw HackFusion CSVs without modifying them and upsert into the database."""
    dept_raw = _read_csv_rows(raw_dir / "department_directory.csv", REQUIRED_DEPARTMENT_COLS)
    cat_raw = _read_csv_rows(raw_dir / "grievance_category_master.csv", REQUIRED_CATEGORY_COLS)
    hist_raw = _read_csv_rows(raw_dir / "mock_grievance_history.csv", REQUIRED_HISTORY_COLS)

    departments = [DepartmentCsvRow.model_validate(row) for row in dept_raw]
    categories = [CategoryMasterCsvRow.model_validate(row) for row in cat_raw]
    history = [HistoricalGrievanceCsvRow.model_validate(row) for row in hist_raw]

    dept_ids = {d.department_id for d in departments}
    cat_ids = {c.category_id for c in categories}
    if len(dept_ids) != len(departments):
        raise ValueError("Duplicate department_id detected in department_directory.csv")
    if len(cat_ids) != len(categories):
        raise ValueError("Duplicate category_id detected in grievance_category_master.csv")
    if len({h.grievance_id for h in history}) != len(history):
        raise ValueError("Duplicate grievance_id detected in mock_grievance_history.csv")

    for c in categories:
        if c.responsible_department_id not in dept_ids:
            raise ValueError(
                f"Category {c.category_id} references unknown department {c.responsible_department_id}"
            )
    for h in history:
        if h.category_id not in cat_ids:
            raise ValueError(f"History {h.grievance_id} references unknown category {h.category_id}")
        if h.department_id not in dept_ids:
            raise ValueError(f"History {h.grievance_id} references unknown department {h.department_id}")

    engine = build_engine(database_url)
    try:
        Base.metadata.create_all(bind=engine)

        with Session(engine) as session:
            for d in departments:
                session.merge(Department(**d.model_dump()))
            session.flush()

            for c in categories:
                session.merge(CategoryMaster(**c.model_dump()))
            session.flush()

            for h in history:
                session.merge(HistoricalGrievance(**h.model_dump()))
            session.commit()

            dept_total = session.scalar(select(func.count()).select_from(Department)) or 0
            cat_total = session.scalar(select(func.count()).select_from(CategoryMaster)) or 0
            hist_total = session.scalar(select(func.count()).select_from(HistoricalGrievance)) or 0
    finally:
        engine.dispose()

    return ImportSummary(
        departments_count=dept_total,
        categories_count=cat_total,
        historical_grievances_count=hist_total,
    )


if __name__ == "__main__":
    summary = import_data()
    print(
        f"Layer 1 import complete: "
        f"{summary.departments_count} departments, "
        f"{summary.categories_count} categories, "
        f"{summary.historical_grievances_count} historical grievances."
    )
