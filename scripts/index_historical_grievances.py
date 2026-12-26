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
from app.services.rag_service import (  # noqa: E402
    RagIndexSummary,
    check_rag_store_readiness,
    index_historical_grievances,
    resolve_chroma_persist_directory,
)


def index_historical_grievances_from_db(
    *,
    database_url: str | None = None,
    persist_directory: str | Path | None = None,
    batch_size: int = 200,
) -> RagIndexSummary:
    """Load HistoricalGrievance rows from DB and upsert local TF-IDF vectors into ChromaDB."""
    engine = build_engine(database_url)
    target_dir = resolve_chroma_persist_directory(persist_directory)
    try:
        with Session(engine) as session:
            return index_historical_grievances(
                session,
                persist_directory=target_dir,
                batch_size=batch_size,
            )
    finally:
        engine.dispose()


def ensure_rag_index_ready(
    *,
    database_url: str | None = None,
    persist_directory: str | Path | None = None,
    batch_size: int = 200,
) -> tuple[bool, dict[str, object]]:
    """Ensure local ChromaDB RAG store is ready, indexing only when missing, empty, or invalid."""
    target_dir = resolve_chroma_persist_directory(persist_directory)
    current = check_rag_store_readiness(target_dir)
    if current.get("status") == "ready" and int(current.get("indexed_vectors") or 0) > 0:
        return False, current

    summary = index_historical_grievances_from_db(
        database_url=database_url,
        persist_directory=target_dir,
        batch_size=batch_size,
    )
    if summary.collection_count <= 0:
        raise RuntimeError(
            "RAG indexing completed with 0 vectors (historical_grievances source table empty or indexing failed)."
        )
    verified = check_rag_store_readiness(target_dir)
    if verified.get("status") != "ready" or int(verified.get("indexed_vectors") or 0) <= 0:
        raise RuntimeError(
            f"RAG post-index verification failed (status={verified.get('status')}, reason={verified.get('reason')})."
        )
    return True, verified


def main() -> None:
    parser = argparse.ArgumentParser(description="Index synthetic historical grievances into local ChromaDB.")
    parser.add_argument("--database-url", default=None, help="Optional database URI override.")
    parser.add_argument(
        "--persist-dir",
        default=None,
        help="ChromaDB persistence directory (defaults to resolved CHROMA_PERSIST_DIRECTORY).",
    )
    parser.add_argument("--batch-size", type=int, default=200)
    parser.add_argument(
        "--ensure-ready",
        action="store_true",
        help="Check existing store first and index only if missing, empty, or invalid.",
    )
    args = parser.parse_args()

    try:
        if args.ensure_ready:
            rebuilt, diag = ensure_rag_index_ready(
                database_url=args.database_url,
                persist_directory=args.persist_dir,
                batch_size=args.batch_size,
            )
            action = "rebuilt" if rebuilt else "preserved_existing"
            print(
                f"RAG store {action}: status={diag['status']}, indexed_vectors={diag['indexed_vectors']}, "
                f"embedding_dimension={diag['embedding_dimension']}."
            )
            return

        summary = index_historical_grievances_from_db(
            database_url=args.database_url,
            persist_directory=args.persist_dir,
            batch_size=args.batch_size,
        )
        if summary.collection_count <= 0:
            raise RuntimeError("Indexed 0 vectors into ChromaDB.")
        post = check_rag_store_readiness(summary.persist_directory)
        if post.get("status") != "ready":
            raise RuntimeError(f"RAG readiness verification failed after indexing (reason={post.get('reason')}).")
        print(
            f"Indexed {summary.total_records} historical grievances into '{summary.persist_directory}' "
            f"(newly_indexed={summary.newly_indexed}, updated={summary.updated_records}, "
            f"collection_count={summary.collection_count})."
        )
    except Exception as exc:
        print(f"RAG indexing failed: {exc}", file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()
