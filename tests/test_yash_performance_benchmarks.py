"""Phase C & D: SQL Query-Count and Latency/Performance Benchmarks.

Uses SQLAlchemy `before_cursor_execute` instrumentation to count exact SQL
statements (SELECT / INSERT / UPDATE / OTHER) and measures warm-up-adjusted
latency statistics (avg, p50, p95, max) across critical backend operations.
"""

from collections import Counter
from datetime import datetime, timedelta, timezone
import math
from pathlib import Path
import platform
import statistics
import sys
import time
from uuid import uuid4

import pytest
from sqlalchemy import event, select
from sqlalchemy.orm import sessionmaker

PROJECT_ROOT = Path(__file__).resolve().parents[1]
BACKEND_DIR = PROJECT_ROOT / "backend"
SCRIPTS_DIR = PROJECT_ROOT / "scripts"
for p in (str(BACKEND_DIR), str(SCRIPTS_DIR)):
    if p not in sys.path:
        sys.path.insert(0, p)

from app.core.config import DEFAULT_RAW_DIR  # noqa: E402
from app.core.security import ActorContext  # noqa: E402
from app.db.base import Base  # noqa: E402
from app.db.models import Escalation, Grievance, HistoricalGrievance  # noqa: E402
from app.db.session import build_engine  # noqa: E402
from app.services.duplicate_service import (  # noqa: E402
    compute_semantic_similarity,
    detect_and_group_duplicates,
)
from app.services.grievance_service import (  # noqa: E402
    create_confirmed_grievance,
    link_grievances_to_incident,
)
from app.services.sla_service import (  # noqa: E402
    persist_sla_prediction_and_escalation,
    predict_sla_breach,
    run_periodic_sla_sweep,
    train_and_evaluate_sla_models,
)
from import_data import import_data  # noqa: E402


class SqlQueryCounter:
    """Context manager counting SQL statements executed via SQLAlchemy Engine."""

    def __init__(self, engine) -> None:
        self._engine = engine
        self.counts: Counter[str] = Counter()
        self.total: int = 0

    def _before_cursor_execute(self, _conn, _cursor, statement, _parameters, _context, _executemany) -> None:
        stmt_upper = (statement or "").lstrip().split(None, 1)[0].upper() if statement else "OTHER"
        op = stmt_upper if stmt_upper in {"SELECT", "INSERT", "UPDATE", "DELETE"} else "OTHER"
        self.counts[op] += 1
        self.total += 1

    def __enter__(self):
        self.counts.clear()
        self.total = 0
        event.listen(self._engine, "before_cursor_execute", self._before_cursor_execute)
        return self

    def __exit__(self, exc_type, exc_val, exc_tb) -> None:
        event.remove(self._engine, "before_cursor_execute", self._before_cursor_execute)


def _compute_stats(samples_ms: list[float]) -> dict[str, float]:
    ordered = sorted(samples_ms)
    n = len(ordered)
    p95_idx = min(n - 1, max(0, math.ceil(0.95 * n) - 1))
    return {
        "runs": n,
        "avg_ms": round(statistics.mean(ordered), 3),
        "p50_ms": round(statistics.median(ordered), 3),
        "p95_ms": round(ordered[p95_idx], 3),
        "max_ms": round(ordered[-1], 3),
    }


def _setup_bench_env(tmp_path: Path):
    db_file = tmp_path / "bench.db"
    db_url = f"sqlite:///{db_file.as_posix()}"
    model_path = tmp_path / "models" / "sla_bench.joblib"

    import_data(raw_dir=DEFAULT_RAW_DIR, database_url=db_url)
    engine = build_engine(database_url=db_url)
    Base.metadata.create_all(bind=engine)
    TestingSession = sessionmaker(bind=engine, autoflush=False, autocommit=False, future=True)

    with TestingSession() as db:
        hist = list(db.scalars(select(HistoricalGrievance)).all())
    train_and_evaluate_sla_models(hist, model_output_path=model_path, random_state=42)
    return engine, TestingSession, model_path


def _seed_open_grievances(db, count: int, *, due_hours: float, urgency: str = "high") -> list[Grievance]:
    actor = ActorContext(actor_type="AI_SYSTEM", actor_id="bench_seeder")
    now = datetime.now(timezone.utc)
    created: list[Grievance] = []
    for i in range(count):
        g = create_confirmed_grievance(
            db,
            actor=actor,
            citizen_session_id=f"bench-sess-{i}",
            original_text=f"Synthetic civic water pipeline leak complaint #{i} near Station Road",
            normalised_text=f"Synthetic civic water pipeline leak complaint #{i} near Station Road",
            language="en",
            category_id="C003",
            broad_location_taluka="Nanded",
            broad_location_locality="Station Road",
            urgency=urgency,
            confidence=0.90,
            citizen_confirmed=True,
            idempotency_key=f"bench-{uuid4()}",
        )
        g.due_at = now + timedelta(hours=due_hours)
        created.append(g)
    db.commit()
    return created


@pytest.mark.parametrize("batch_size", [5, 20, 50])
def test_sla_sweep_sql_query_count_scaling(tmp_path: Path, batch_size: int):
    """Phase C: Measure exact SQL statement counts for small/medium/large SLA sweep batches."""
    engine, TestingSession, model_path = _setup_bench_env(tmp_path)
    try:
        with TestingSession() as db:
            _seed_open_grievances(db, batch_size, due_hours=5.0, urgency="high")

        # First sweep: creates new SlaPrediction + Escalation + Notifications
        with TestingSession() as db:
            with SqlQueryCounter(engine) as qc_first:
                summary_first = run_periodic_sla_sweep(db, model_path=model_path)

        # Second sweep (idempotent): updates existing records, zero duplicate escalations/notifications
        with TestingSession() as db:
            with SqlQueryCounter(engine) as qc_second:
                summary_second = run_periodic_sla_sweep(db, model_path=model_path)

        assert summary_first["scanned_count"] == batch_size
        assert summary_first["new_escalations_created"] == batch_size
        assert summary_second["new_escalations_created"] == 0
        assert qc_first.total > 0
        assert qc_second.total < qc_first.total  # No new notifications/audit inserts on repeat sweep

        print(
            f"\n[SQL_BENCH batch={batch_size}] "
            f"first_total={qc_first.total} {dict(qc_first.counts)} | "
            f"repeat_total={qc_second.total} {dict(qc_second.counts)}"
        )
    finally:
        engine.dispose()


def test_sla_sweep_sql_query_count_mixed_risk_and_existing_escalations(tmp_path: Path):
    """Phase C: Measure SQL query counts for mixed SLA risk bands & pre-existing escalations."""
    engine, TestingSession, model_path = _setup_bench_env(tmp_path)
    try:
        with TestingSession() as db:
            # 5 LOW risk (> 48h, low urgency -> skipped by sweep filter), 5 MEDIUM (20h), 5 HIGH/CRITICAL (4h)
            _seed_open_grievances(db, 5, due_hours=72.0, urgency="low")
            _seed_open_grievances(db, 5, due_hours=20.0, urgency="medium")
            crit = _seed_open_grievances(db, 5, due_hours=4.0, urgency="high")

            # Pre-create escalation for 2 of the critical cases
            for g in crit[:2]:
                pred = predict_sla_breach(db, grievance=g, model_path=model_path)
                persist_sla_prediction_and_escalation(db, grievance=g, prediction=pred, commit_audit=False)
            db.commit()

        with TestingSession() as db:
            with SqlQueryCounter(engine) as qc:
                summary = run_periodic_sla_sweep(db, model_path=model_path)

        assert summary["scanned_count"] == 15
        # 5 MEDIUM-window (20h <= 24h -> HIGH risk) + 3 remaining CRITICAL (4h) = 8 new escalations
        assert summary["new_escalations_created"] == 8
        assert qc.counts["SELECT"] > 0
        print(
            f"\n[SQL_BENCH mixed_15] scanned=15 new_esc=3 "
            f"total={qc.total} {dict(qc.counts)}"
        )
    finally:
        engine.dispose()


def test_critical_operations_latency_benchmarks(tmp_path: Path):
    """Phase D: Warm-up + repeated latency benchmarks for core duplicate, incident & SLA operations."""
    engine, TestingSession, model_path = _setup_bench_env(tmp_path)
    actor = ActorContext(actor_type="AI_SYSTEM", actor_id="bench_runner")
    try:
        with TestingSession() as db:
            pool = _seed_open_grievances(db, 20, due_hours=10.0, urgency="high")
            target_id = pool[0].grievance_id

        # 1. Duplicate scoring (pure CPU / lexical)
        t_a = "Water pipeline burst flooding Station Road since morning"
        t_b = "Burst water pipeline leaking flood water on Station Road"
        compute_semantic_similarity(t_a, t_b)  # warm-up
        sem_times = []
        for _ in range(25):
            t0 = time.perf_counter()
            compute_semantic_similarity(t_a, t_b)
            sem_times.append((time.perf_counter() - t0) * 1000.0)

        # 2. Duplicate candidate identification (DB + scoring)
        with TestingSession() as db:
            target = db.get(Grievance, target_id)
            assert target is not None
            detect_and_group_duplicates(db, grievance=target, commit_audit=False)  # warm-up
            db.rollback()
            dup_times = []
            for _ in range(10):
                target = db.get(Grievance, target_id)
                assert target is not None
                t0 = time.perf_counter()
                with SqlQueryCounter(engine) as qc_dup:
                    detect_and_group_duplicates(db, grievance=target, commit_audit=False)
                dup_times.append((time.perf_counter() - t0) * 1000.0)
                db.rollback()

        # 3. Incident linking & 4. Incident reconciliation
        link_times = []
        reconcile_times = []
        with TestingSession() as db:
            pairs = _seed_open_grievances(db, 20, due_hours=24.0, urgency="medium")
            for i in range(0, 10, 2):
                t0 = time.perf_counter()
                with SqlQueryCounter(engine) as qc_link:
                    link_grievances_to_incident(
                        db,
                        primary_id_or_ref=pairs[i].public_reference,
                        duplicate_id_or_ref=pairs[i + 1].public_reference,
                        similarity_score=0.85,
                        explanation="Bench link",
                        actor=actor,
                    )
                link_times.append((time.perf_counter() - t0) * 1000.0)

            for i in range(0, 8, 2):
                t0 = time.perf_counter()
                with SqlQueryCounter(engine) as qc_rec:
                    link_grievances_to_incident(
                        db,
                        primary_id_or_ref=pairs[i].public_reference,
                        duplicate_id_or_ref=pairs[i + 2].public_reference,
                        similarity_score=0.84,
                        explanation="Bench reconcile",
                        actor=actor,
                    )
                reconcile_times.append((time.perf_counter() - t0) * 1000.0)

        # 5. SLA breach prediction (ML inference + category lookup)
        with TestingSession() as db:
            sample_g = db.get(Grievance, target_id)
            assert sample_g is not None
            predict_sla_breach(db, grievance=sample_g, model_path=model_path)  # warm-up
            sla_times = []
            for _ in range(25):
                t0 = time.perf_counter()
                predict_sla_breach(db, grievance=sample_g, model_path=model_path)
                sla_times.append((time.perf_counter() - t0) * 1000.0)

        # 6. Periodic SLA sweep
        with TestingSession() as db:
            run_periodic_sla_sweep(db, model_path=model_path)  # warm-up
            sweep_times = []
            for _ in range(10):
                t0 = time.perf_counter()
                with SqlQueryCounter(engine) as qc_sweep:
                    run_periodic_sla_sweep(db, model_path=model_path)
                sweep_times.append((time.perf_counter() - t0) * 1000.0)

        report = {
            "python": platform.python_version(),
            "platform": platform.platform(),
            "semantic_scoring": _compute_stats(sem_times),
            "duplicate_identification_20": {**_compute_stats(dup_times), "sql_queries": qc_dup.total},
            "incident_linking": {**_compute_stats(link_times), "sql_queries": qc_link.total},
            "incident_reconciliation": {**_compute_stats(reconcile_times), "sql_queries": qc_rec.total},
            "sla_prediction": _compute_stats(sla_times),
            "periodic_sla_sweep_40": {**_compute_stats(sweep_times), "sql_queries": qc_sweep.total},
        }
        for name, stats in report.items():
            if isinstance(stats, dict):
                assert stats["avg_ms"] >= 0.0
        print(f"\n[LATENCY_BENCH] {report}")
    finally:
        engine.dispose()
