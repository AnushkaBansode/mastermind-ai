"""Idempotent local TF-IDF + ChromaDB indexer for the 800 synthetic HistoricalGrievance rows."""

from __future__ import annotations

import argparse
from pathlib import Path
import sys

PROJECT_ROOT = Path(__file__).resolve().parents[1]
BACKEND_DIR = PROJECT_ROOT / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from sqlalchemy.orm import Session  # noqa: E402

from app.core.config import settings  # noqa: E402
from app.db.session import build_engine  # noqa: E402
from app.services.rag_service import RagIndexSummary, index_historical_grievances  # noqa: E402


def index_historical_grievances_from_db(
    *,
    database_url: str | None = None,
    persist_directory: str | Path | None = None,
    batch_size: int = 200,
) -> RagIndexSummary:
    """Load HistoricalGrievance rows from DB and upsert local TF-IDF vectors into ChromaDB."""
    engine = build_engine(database_url)
    target_dir = persist_directory or settings.chroma_persist_directory
    with Session(engine) as session:
        return index_historical_grievances(
            session,
            persist_directory=target_dir,
            batch_size=batch_size,
        )


def main() -> None:
    parser = argparse.ArgumentParser(description="Index synthetic historical grievances into local ChromaDB.")
    parser.add_argument("--database-url", default=None, help="Optional database URI override.")
    parser.add_argument(
        "--persist-dir",
        default=settings.chroma_persist_directory,
        help="ChromaDB persistence directory (default: ./data/chroma).",
    )
    parser.add_argument("--batch-size", type=int, default=200)
    args = parser.parse_args()

    summary = index_historical_grievances_from_db(
        database_url=args.database_url,
        persist_directory=args.persist_dir,
        batch_size=args.batch_size,
    )
    print(
        f"Indexed {summary.total_records} historical grievances into '{summary.persist_directory}' "
        f"(newly_indexed={summary.newly_indexed}, updated={summary.updated_records}, "
        f"collection_count={summary.collection_count})."
    )


if __name__ == "__main__":
    main()
