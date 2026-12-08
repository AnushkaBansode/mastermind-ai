import sys
from pathlib import Path

import pytest
from pydantic import ValidationError
from sqlalchemy import select
from sqlalchemy.orm import Session

PROJECT_ROOT = Path(__file__).resolve().parents[1]
BACKEND_DIR = PROJECT_ROOT / "backend"
SCRIPTS_DIR = PROJECT_ROOT / "scripts"
for p in (str(BACKEND_DIR), str(SCRIPTS_DIR)):
    if p not in sys.path:
        sys.path.insert(0, p)

from app.core.config import DEFAULT_RAW_DIR  # noqa: E402
from app.db.models import CategoryMaster, Department, HistoricalGrievance  # noqa: E402
from app.db.session import build_engine  # noqa: E402
from app.schemas.data_models import CategoryMasterCsvRow, HistoricalGrievanceCsvRow  # noqa: E402
from import_data import import_data  # noqa: E402


def test_raw_csv_files_exist_with_expected_headers_and_bom():
    expected_files = [
        ("department_directory.csv", "department_id,"),
        ("grievance_category_master.csv", "category_id,"),
        ("mock_grievance_history.csv", "grievance_id,"),
    ]
    for filename, header_prefix in expected_files:
        path = DEFAULT_RAW_DIR / filename
        assert path.exists(), f"Missing raw file: {path}"
        with path.open("r", encoding="utf-8-sig") as handle:
            first_line = handle.readline()
        assert first_line.startswith(header_prefix)


def test_idempotent_import_and_safety_invariants(tmp_path: Path):
    db_file = tmp_path / "layer1_test.db"
    db_url = f"sqlite:///{db_file.as_posix()}"

    first_run = import_data(raw_dir=DEFAULT_RAW_DIR, database_url=db_url)
    assert first_run.departments_count == 20
    assert first_run.categories_count == 30
    assert first_run.historical_grievances_count == 800

    # Re-running import must be idempotent without duplicating rows
    second_run = import_data(raw_dir=DEFAULT_RAW_DIR, database_url=db_url)
    assert second_run == first_run

    engine = build_engine(db_url)
    with Session(engine) as session:
        sensitive_cats = session.scalars(
            select(CategoryMaster).where(CategoryMaster.sensitive.is_(True))
        ).all()
        assert {c.category_id for c in sensitive_cats} == {"C010", "C017", "C018", "C026", "C030"}
        assert all(c.identity_hiding is True for c in sensitive_cats)
        assert all(c.auto_resolution_allowed is False for c in sensitive_cats)

        # Verify no sensitive historical record was ever ai_auto_closed
        unsafe_history = session.scalars(
            select(HistoricalGrievance).where(
                HistoricalGrievance.sensitive.is_(True),
                HistoricalGrievance.ai_auto_closed.is_(True),
            )
        ).all()
        assert unsafe_history == []

        # Verify D009 exists in departments directory even though unmapped in master
        d009 = session.get(Department, "D009")
        assert d009 is not None
        assert d009.is_real_contact is False


def test_schema_rejects_sensitive_auto_resolution_or_auto_close():
    with pytest.raises(ValidationError):
        CategoryMasterCsvRow(
            category_id="C999",
            category="Test",
            subcategory="Test Sub",
            responsible_department_id="D001",
            responsible_department="Public Works Department",
            default_assignee="Officer",
            sla_days=1,
            sensitive="True",
            identity_hiding="True",
            default_priority="CRITICAL",
            auto_resolution_allowed="True",
            policy_note="Invalid",
        )

    with pytest.raises(ValidationError):
        HistoricalGrievanceCsvRow(
            grievance_id="GRV-99999",
            complaint_text="Sensitive test complaint",
            category_id="C017",
            category="Women and Child Welfare",
            subcategory="Women safety / harassment concern",
            department_id="D017",
            broad_location_taluka="Nanded",
            broad_location_locality="Taroda",
            submission_date="2026-01-01",
            resolution_date="2026-01-02",
            status="Closed",
            resolution_text="Closed",
            citizen_feedback="Satisfied",
            priority="CRITICAL",
            sla_days=1,
            sensitive="True",
            identity_hiding="True",
            resolution_actor="AI_SYSTEM_DEMO",
            ai_auto_closed="True",
            data_origin="SYNTHETIC_DEMO",
        )
