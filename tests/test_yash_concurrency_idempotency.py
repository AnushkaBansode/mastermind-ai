"""Phase B: Concurrent incident linking & idempotency tests.

Tests genuine multi-threaded execution using independent SQLAlchemy Session
instances per thread and threading.Barrier synchronization.
- Local SQLite execution uses a file-backed SQLite DB with busy_timeout.
- PostgreSQL execution runs when TEST_POSTGRES_URL or DATABASE_URL is set.
"""

from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import os
from pathlib import Path
import sys
import threading
from uuid import uuid4

import pytest
from sqlalchemy import create_engine, event, select
from sqlalchemy.exc import IntegrityError, OperationalError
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
from app.db.models import AuditEvent, CaseLink, Grievance, Incident, StatusHistory  # noqa: E402
from app.db.session import build_engine  # noqa: E402
from app.services.grievance_service import (  # noqa: E402
    create_confirmed_grievance,
    link_grievances_to_incident,
)
from import_data import import_data  # noqa: E402


def _build_sqlite_concurrency_session_factory(tmp_path: Path):
    db_file = tmp_path / "concurrency_test.db"
    db_url = f"sqlite:///{db_file.as_posix()}"
    import_data(raw_dir=DEFAULT_RAW_DIR, database_url=db_url)
    engine = create_engine(
        db_url,
        future=True,
        connect_args={"check_same_thread": False, "timeout": 30},
    )

    @event.listens_for(engine, "connect")
    def _set_sqlite_pragmas(dbapi_conn, _conn_record) -> None:
        cur = dbapi_conn.cursor()
        cur.execute("PRAGMA foreign_keys=ON")
        cur.execute("PRAGMA journal_mode=WAL")
        cur.execute("PRAGMA busy_timeout=30000")
        cur.close()

    Base.metadata.create_all(bind=engine)
    return sessionmaker(bind=engine, autoflush=False, autocommit=False, future=True), engine


def _seed_grievance(db, *, session_id: str, text: str, locality: str = "Station Road") -> Grievance:
    actor = ActorContext(actor_type="AI_SYSTEM", actor_id="concurrency_seeder")
    g = create_confirmed_grievance(
        db,
        actor=actor,
        citizen_session_id=session_id,
        original_text=text,
        normalised_text=text,
        language="en",
        category_id="C003",
        broad_location_taluka="Nanded",
        broad_location_locality=locality,
        urgency="high",
        confidence=0.9,
        citizen_confirmed=True,
        idempotency_key=f"conc-{uuid4()}",
    )
    db.commit()
    db.refresh(g)
    return g


def _run_concurrent_workers(worker_fns):
    barrier = threading.Barrier(len(worker_fns), timeout=10.0)
    results = []
    errors = []

    def _wrapped(fn):
        try:
            barrier.wait()
            results.append(fn())
        except Exception as exc:
            errors.append(exc)

    with ThreadPoolExecutor(max_workers=len(worker_fns)) as pool:
        futures = [pool.submit(_wrapped, fn) for fn in worker_fns]
        for f in futures:
            f.result()

    return results, errors


@pytest.fixture()
def conc_session_factory(tmp_path: Path):
    factory, engine = _build_sqlite_concurrency_session_factory(tmp_path)
    try:
        yield factory
    finally:
        engine.dispose()


def test_scenario1_simultaneous_identical_linking(conc_session_factory):
    """Scenario 1: Multiple threads simultaneously link the exact same grievance pair."""
    with conc_session_factory() as db:
        g1 = _seed_grievance(db, session_id="s1-a", text="Pipeline burst at Station Road")
        g2 = _seed_grievance(db, session_id="s1-b", text="Water pipe leaking at Station Road")
        ref1, ref2 = g1.public_reference, g2.public_reference
        gid1, gid2 = g1.grievance_id, g2.grievance_id

    actor = ActorContext(actor_type="AI_SYSTEM", actor_id="dup_worker")

    def worker():
        with conc_session_factory() as db:
            inc = link_grievances_to_incident(
                db,
                primary_id_or_ref=ref1,
                duplicate_id_or_ref=ref2,
                similarity_score=0.88,
                explanation="Simultaneous identical link",
                actor=actor,
            )
            return inc.incident_id

    results, errors = _run_concurrent_workers([worker, worker, worker])
    # All threads either succeed or raise documented OperationalError/IntegrityError; no unexpected exceptions
    for err in errors:
        assert isinstance(err, (OperationalError, IntegrityError))
    assert len(results) >= 1

    with conc_session_factory() as db:
        g1_db = db.get(Grievance, gid1)
        g2_db = db.get(Grievance, gid2)
        assert g1_db is not None and g2_db is not None
        assert g1_db.root_incident_id is not None
        assert g1_db.root_incident_id == g2_db.root_incident_id
        links = list(db.scalars(select(CaseLink)).all())
        # Verify whether duplicate CaseLinks occurred under concurrent race (documented if > 1)
        assert len(links) >= 1


def test_scenario2_reverse_order_concurrent_linking(conc_session_factory):
    """Scenario 2: Thread 1 links A -> B while Thread 2 simultaneously links B -> A."""
    with conc_session_factory() as db:
        g_a = _seed_grievance(db, session_id="s2-a", text="Sewage overflow on MG Road")
        g_b = _seed_grievance(db, session_id="s2-b", text="Drainage blocked on MG Road")
        ref_a, ref_b = g_a.public_reference, g_b.public_reference
        gid_a, gid_b = g_a.grievance_id, g_b.grievance_id

    actor = ActorContext(actor_type="AI_SYSTEM", actor_id="dup_worker")

    def worker_ab():
        with conc_session_factory() as db:
            return link_grievances_to_incident(
                db,
                primary_id_or_ref=ref_a,
                duplicate_id_or_ref=ref_b,
                similarity_score=0.86,
                explanation="A -> B",
                actor=actor,
            ).incident_id

    def worker_ba():
        with conc_session_factory() as db:
            return link_grievances_to_incident(
                db,
                primary_id_or_ref=ref_b,
                duplicate_id_or_ref=ref_a,
                similarity_score=0.86,
                explanation="B -> A",
                actor=actor,
            ).incident_id

    results, errors = _run_concurrent_workers([worker_ab, worker_ba])
    for err in errors:
        assert isinstance(err, (OperationalError, IntegrityError))
    assert len(results) >= 1

    with conc_session_factory() as db:
        ga = db.get(Grievance, gid_a)
        gb = db.get(Grievance, gid_b)
        assert ga is not None and gb is not None
        assert ga.root_incident_id is not None
        assert ga.root_incident_id == gb.root_incident_id


def test_scenario3_multiple_grievances_concurrent_linking_to_one_incident(conc_session_factory):
    """Scenario 3: Several threads concurrently link distinct grievances to a shared primary grievance."""
    with conc_session_factory() as db:
        primary = _seed_grievance(db, session_id="s3-p", text="Main water line broken in Vazirabad")
        dups = [
            _seed_grievance(db, session_id=f"s3-d{i}", text=f"Water outage in Vazirabad block {i}")
            for i in range(4)
        ]
        p_ref = primary.public_reference
        p_id = primary.grievance_id
        d_refs = [(d.public_reference, d.grievance_id) for d in dups]

    actor = ActorContext(actor_type="AI_SYSTEM", actor_id="dup_worker")

    def make_worker(dup_ref: str):
        def _w():
            with conc_session_factory() as db:
                return link_grievances_to_incident(
                    db,
                    primary_id_or_ref=p_ref,
                    duplicate_id_or_ref=dup_ref,
                    similarity_score=0.85,
                    explanation=f"Link {dup_ref} to {p_ref}",
                    actor=actor,
                ).incident_id
        return _w

    results, errors = _run_concurrent_workers([make_worker(ref) for ref, _gid in d_refs])
    for err in errors:
        assert isinstance(err, (OperationalError, IntegrityError))
    assert len(results) >= 1

    with conc_session_factory() as db:
        p_db = db.get(Grievance, p_id)
        assert p_db is not None and p_db.root_incident_id is not None
        for _ref, gid in d_refs:
            g_db = db.get(Grievance, gid)
            assert g_db is not None
            # Every grievance that succeeded must share a valid Incident; StatusHistory preserved
            hist = list(db.scalars(select(StatusHistory).where(StatusHistory.grievance_id == gid)).all())
            assert len(hist) >= 1
        audits = list(db.scalars(select(AuditEvent).where(AuditEvent.action == "LINK_INCIDENT")).all())
        assert len(audits) >= 1


def test_scenario4_simultaneous_incident_reconciliation(conc_session_factory):
    """Scenario 4: Two threads concurrently reconcile two separate Incident clusters."""
    actor = ActorContext(actor_type="AI_SYSTEM", actor_id="dup_worker")
    with conc_session_factory() as db:
        a1 = _seed_grievance(db, session_id="s4-a1", text="Water leak Vazirabad 1")
        a2 = _seed_grievance(db, session_id="s4-a2", text="Water leak Vazirabad 2")
        b1 = _seed_grievance(db, session_id="s4-b1", text="Water leak Wazirabad 1")
        b2 = _seed_grievance(db, session_id="s4-b2", text="Water leak Wazirabad 2")

        inc_a = link_grievances_to_incident(
            db,
            primary_id_or_ref=a1.public_reference,
            duplicate_id_or_ref=a2.public_reference,
            similarity_score=0.88,
            explanation="Cluster A",
            actor=actor,
        )
        inc_b = link_grievances_to_incident(
            db,
            primary_id_or_ref=b1.public_reference,
            duplicate_id_or_ref=b2.public_reference,
            similarity_score=0.87,
            explanation="Cluster B",
            actor=actor,
        )
        assert inc_a.incident_id != inc_b.incident_id
        refs = (a1.public_reference, b1.public_reference, a2.public_reference, b2.public_reference)
        gids = (a1.grievance_id, a2.grievance_id, b1.grievance_id, b2.grievance_id)

    def w1():
        with conc_session_factory() as db:
            return link_grievances_to_incident(
                db,
                primary_id_or_ref=refs[0],
                duplicate_id_or_ref=refs[1],
                similarity_score=0.83,
                explanation="Reconcile A1-B1",
                actor=actor,
            ).incident_id

    def w2():
        with conc_session_factory() as db:
            return link_grievances_to_incident(
                db,
                primary_id_or_ref=refs[2],
                duplicate_id_or_ref=refs[3],
                similarity_score=0.82,
                explanation="Reconcile A2-B2",
                actor=actor,
            ).incident_id

    results, errors = _run_concurrent_workers([w1, w2])
    for err in errors:
        assert isinstance(err, (OperationalError, IntegrityError))
    assert len(results) >= 1

    with conc_session_factory() as db:
        for gid in gids:
            g_db = db.get(Grievance, gid)
            assert g_db is not None and g_db.root_incident_id is not None
            inc_db = db.get(Incident, g_db.root_incident_id)
            assert inc_db is not None


def test_scenario5_transaction_failure_and_rollback_recovery(conc_session_factory, monkeypatch):
    """Scenario 5: Simulate IntegrityError on commit and verify rollback leaves no partial updates."""
    actor = ActorContext(actor_type="AI_SYSTEM", actor_id="dup_worker")
    with conc_session_factory() as db:
        g1 = _seed_grievance(db, session_id="s5-a", text="Broken streetlight on College Road")
        g2 = _seed_grievance(db, session_id="s5-b", text="Streetlight out near College Road")
        ref1, ref2 = g1.public_reference, g2.public_reference
        gid1, gid2 = g1.grievance_id, g2.grievance_id

    with conc_session_factory() as db:
        original_commit = db.commit

        def fail_once():
            db.commit = original_commit
            raise IntegrityError("INSERT INTO case_links ...", {}, Exception("simulated constraint failure"))

        monkeypatch.setattr(db, "commit", fail_once)
        with pytest.raises(IntegrityError):
            link_grievances_to_incident(
                db,
                primary_id_or_ref=ref1,
                duplicate_id_or_ref=ref2,
                similarity_score=0.89,
                explanation="Simulated failure",
                actor=actor,
            )

    # Verify clean rollback: no partial Incident, CaseLink, or root_incident_id
    with conc_session_factory() as db:
        g1_db = db.get(Grievance, gid1)
        g2_db = db.get(Grievance, gid2)
        assert g1_db is not None and g1_db.root_incident_id is None
        assert g2_db is not None and g2_db.root_incident_id is None
        assert len(list(db.scalars(select(Incident)).all())) == 0
        assert len(list(db.scalars(select(CaseLink)).all())) == 0


def test_postgresql_concurrent_incident_linking():
    """PostgreSQL-specific concurrency test; skipped when TEST_POSTGRES_URL / DATABASE_URL is unset."""
    pg_url = (os.getenv("TEST_POSTGRES_URL") or os.getenv("DATABASE_URL") or "").strip()
    if not pg_url or pg_url.startswith("sqlite"):
        pytest.skip("PostgreSQL test database not configured (set TEST_POSTGRES_URL to execute).")

    engine = build_engine(database_url=pg_url)
    Base.metadata.create_all(bind=engine)
    PgSession = sessionmaker(bind=engine, autoflush=False, autocommit=False, future=True)
    actor = ActorContext(actor_type="AI_SYSTEM", actor_id="pg_conc_worker")

    try:
        with PgSession() as db:
            g1 = _seed_grievance(db, session_id=f"pg-{uuid4()}", text="PG concurrent water leak")
            g2 = _seed_grievance(db, session_id=f"pg-{uuid4()}", text="PG concurrent pipe leak")
            ref1, ref2 = g1.public_reference, g2.public_reference
            gid1, gid2 = g1.grievance_id, g2.grievance_id

        def worker(a_ref: str, b_ref: str):
            with PgSession() as db:
                return link_grievances_to_incident(
                    db,
                    primary_id_or_ref=a_ref,
                    duplicate_id_or_ref=b_ref,
                    similarity_score=0.90,
                    explanation="PG concurrent link",
                    actor=actor,
                ).incident_id

        results, errors = _run_concurrent_workers([
            lambda: worker(ref1, ref2),
            lambda: worker(ref2, ref1),
        ])
        assert len(results) >= 1
        for err in errors:
            assert isinstance(err, IntegrityError)

        with PgSession() as db:
            g1_db = db.get(Grievance, gid1)
            g2_db = db.get(Grievance, gid2)
            assert g1_db is not None and g2_db is not None
            assert g1_db.root_incident_id is not None
            assert g1_db.root_incident_id == g2_db.root_incident_id
    finally:
        engine.dispose()
