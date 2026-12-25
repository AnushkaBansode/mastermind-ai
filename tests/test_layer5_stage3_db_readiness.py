import base64
import secrets
import sys
from pathlib import Path
from types import SimpleNamespace

from alembic import command as alembic_command
from alembic.config import Config as AlembicConfig
from fastapi.testclient import TestClient
from langgraph.checkpoint.memory import InMemorySaver
import pytest
from sqlalchemy import event, inspect, select
from sqlalchemy.orm import sessionmaker

PROJECT_ROOT = Path(__file__).resolve().parents[1]
BACKEND_DIR = PROJECT_ROOT / "backend"
SCRIPTS_DIR = PROJECT_ROOT / "scripts"
for p in (str(BACKEND_DIR), str(SCRIPTS_DIR)):
    if p not in sys.path:
        sys.path.insert(0, p)

from app.core.config import DEFAULT_RAW_DIR, Settings, settings  # noqa: E402
from app.core.security import ActorContext, create_access_token  # noqa: E402
from app.db.base import Base  # noqa: E402
from app.db.checkpointer import build_checkpoint_serializer  # noqa: E402
from app.db.models import CategoryMaster, HistoricalGrievance  # noqa: E402
from app.db.session import build_engine, get_db  # noqa: E402
from app.main import create_application  # noqa: E402
from app.services.grievance_service import (  # noqa: E402
    create_confirmed_grievance,
    link_grievances_to_incident,
)
from app.services.rag_service import (  # noqa: E402
    PrecedentEvidenceItem,
    _load_cached_rag_embedder,
    clear_rag_cache,
    index_historical_grievances,
    persist_precedent_links,
)
from app.services.sla_service import (  # noqa: E402
    _load_sla_artifact,
    clear_sla_artifact_cache,
    persist_sla_prediction_and_escalation,
    predict_sla_breach,
    train_and_evaluate_sla_models,
)
from import_data import import_data  # noqa: E402


def test_alembic_0003_indexes_upgrade_and_downgrade(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    mig_db_path = tmp_path / "alembic_stage53.db"
    mig_db_url = f"sqlite:///{mig_db_path.as_posix()}"

    alembic_cfg = AlembicConfig(str(BACKEND_DIR / "alembic.ini"))
    alembic_cfg.set_main_option("script_location", str(BACKEND_DIR / "alembic"))
    alembic_cfg.set_main_option("sqlalchemy.url", mig_db_url)
    monkeypatch.setenv("DATABASE_URL", mig_db_url)
    monkeypatch.setattr(settings, "database_url", mig_db_url)
    monkeypatch.setattr(settings, "migration_database_url", "")

    # Upgrade from scratch through 0001 -> 0002 -> 0003
    alembic_command.upgrade(alembic_cfg, "head")

    engine = build_engine(database_url=mig_db_url)
    inspector = inspect(engine)

    expected_indexes = {
        "grievances": {
            "ix_grievances_created_at",
            "ix_grievances_status_created_at",
            "ix_grievances_dept_created_at",
            "ix_grievances_status_due_at",
            "ix_grievances_dup_scan",
        },
        "status_history": {"ix_status_history_grievance_created_at"},
        "case_links": {"ix_case_links_related_grievance_id", "ix_case_links_root_incident_id"},
        "sla_predictions": {"ix_sla_predictions_grievance_created_at"},
        "escalations": {"ix_escalations_grievance_created_at"},
        "human_reviews": {"ix_human_reviews_created_at"},
        "notifications": {"ix_notifications_created_at", "ix_notifications_grievance_created_at"},
        "audit_events": {"ix_audit_events_entity_timestamp", "ix_audit_events_action_entity"},
        "intake_sessions": {"ix_intake_sessions_expires_at"},
    }

    for table_name, req_names in expected_indexes.items():
        actual_names = {idx["name"] for idx in inspector.get_indexes(table_name)}
        assert req_names.issubset(actual_names), f"Missing expected indexes on {table_name}: {req_names - actual_names}"

    # Verify clean rollback to 0002 removes only 0003 indexes and re-upgrade restores them
    alembic_command.downgrade(alembic_cfg, "0002_intake_checkpoints")
    inspector_after_down = inspect(engine)
    for table_name, req_names in expected_indexes.items():
        actual_names = {idx["name"] for idx in inspector_after_down.get_indexes(table_name)}
        assert req_names.isdisjoint(actual_names)

    alembic_command.upgrade(alembic_cfg, "head")
    inspector_reup = inspect(engine)
    assert "ix_case_links_related_grievance_id" in {
        idx["name"] for idx in inspector_reup.get_indexes("case_links")
    }
    engine.dispose()


def test_n_plus_one_batch_optimization_caching_and_pagination(tmp_path: Path):
    db_file = tmp_path / "stage53_perf.db"
    db_url = f"sqlite:///{db_file.as_posix()}"
    chroma_dir = tmp_path / "chroma_store"
    model_path = tmp_path / "models" / "sla_model.joblib"

    import_data(raw_dir=DEFAULT_RAW_DIR, database_url=db_url)
    engine = build_engine(database_url=db_url)
    Base.metadata.create_all(bind=engine)
    TestingSession = sessionmaker(bind=engine, autoflush=False, autocommit=False, future=True)

    with TestingSession() as db:
        index_historical_grievances(db, persist_directory=chroma_dir, batch_size=200)
        hist_rows = list(
            db.scalars(select(HistoricalGrievance).order_by(HistoricalGrievance.grievance_id.asc())).all()
        )
        train_and_evaluate_sla_models(hist_rows, model_output_path=model_path, random_state=42)

        sample_hist_id = hist_rows[0].grievance_id
        created_refs: list[str] = []
        created_ids: list[str] = []
        for idx in range(8):
            is_sens = idx == 7
            g = create_confirmed_grievance(
                db,
                actor=ActorContext(actor_type="AI_SYSTEM", actor_id="coord_53"),
                citizen_session_id=f"sess-53-{idx}",
                original_text=f"Municipal complaint number {idx} on Station Road.",
                normalised_text=f"Municipal complaint number {idx} on Station Road.",
                language="en",
                category_id="C017" if is_sens else "C003",
                broad_location_taluka="Nanded",
                broad_location_locality=f"Secret Masked Spot {idx}" if is_sens else f"Ward {idx}",
                urgency="high" if idx % 2 == 0 else "medium",
                confidence=0.91,
                citizen_confirmed=True,
                idempotency_key=f"stage53-{idx}",
            )
            persist_precedent_links(
                db,
                grievance_id=g.grievance_id,
                precedents=[
                    PrecedentEvidenceItem(
                        historical_case_id=sample_hist_id,
                        similarity_score=0.88,
                        matched_excerpt="Sample excerpt",
                        resolution_summary="Sample resolution",
                        outcome_status="RESOLVED",
                    )
                ],
            )
            pred = predict_sla_breach(db, grievance=g, model_path=model_path)
            persist_sla_prediction_and_escalation(db, grievance=g, prediction=pred, commit_audit=True)
            created_refs.append(g.public_reference)
            created_ids.append(g.grievance_id)

        link_grievances_to_incident(
            db,
            primary_id_or_ref=created_refs[0],
            duplicate_id_or_ref=created_refs[1],
            similarity_score=0.91,
            explanation="Linked Station Road disruption.",
            actor=ActorContext(actor_type="OFFICER", actor_id="off-53"),
        )

    # Verify in-memory artifact & RAG embedder caching avoid redundant disk loads
    clear_sla_artifact_cache()
    art_1 = _load_sla_artifact(model_path)
    art_2 = _load_sla_artifact(model_path)
    assert art_1 is not None and art_1 is art_2

    clear_rag_cache()
    vec_file = chroma_dir / "tfidf_rag_pipeline.joblib"
    emb_1 = _load_cached_rag_embedder(vec_file)
    emb_2 = _load_cached_rag_embedder(vec_file)
    assert emb_1 is emb_2

    # Count SQL SELECTs executed during /api/grievances?limit=8 (batch serialization)
    sql_count = {"selects": 0}

    def _count_selects(conn, cursor, statement, parameters, context, executemany):
        if statement.lstrip().upper().startswith("SELECT"):
            sql_count["selects"] += 1

    app_settings = Settings(
        app_env="development",
        database_url="",
        auth_secret_key="stage53-secret-" + secrets.token_hex(8),
        chroma_persist_directory=str(chroma_dir),
        sla_model_path=str(model_path),
    )
    app = create_application(app_settings)

    def override_get_db():
        db = TestingSession()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db

    off_hdr = {
        "Authorization": f"Bearer {create_access_token(actor_type='OFFICER', actor_id='off-53', auth_secret=app_settings.resolved_auth_secret())}"
    }
    sup_hdr = {
        "Authorization": f"Bearer {create_access_token(actor_type='SUPERVISOR', actor_id='sup-53', auth_secret=app_settings.resolved_auth_secret())}"
    }
    cit_hdr = {
        "Authorization": f"Bearer {create_access_token(actor_type='CITIZEN', actor_id='cit-53', session_id='sess-53-0', auth_secret=app_settings.resolved_auth_secret())}"
    }

    with TestClient(app) as client:
        event.listen(engine, "before_cursor_execute", _count_selects)
        try:
            sql_count["selects"] = 0
            list_resp = client.get("/api/grievances?limit=8&offset=0", headers=off_hdr)
            assert list_resp.status_code == 200
            rows = list_resp.json()
            assert len(rows) == 8
            # Constant bounded batch queries regardless of N=8 rows (well under old ~13*N = 104 queries)
            assert sql_count["selects"] <= 15

            # Sensitive locality stays masked for OFFICER after batch refactor
            sens_item = next(r for r in rows if r["sensitive"] is True)
            assert sens_item["broad_location_locality"] == "Protected (Identity Masked)"
        finally:
            event.remove(engine, "before_cursor_execute", _count_selects)

        # Pagination checks across /api/grievances, /api/audit-logs, /api/notifications
        p1 = client.get("/api/grievances?limit=3&offset=0", headers=off_hdr).json()
        p2 = client.get("/api/grievances?limit=3&offset=3", headers=off_hdr).json()
        assert len(p1) == 3 and len(p2) == 3
        assert {r["public_reference"] for r in p1}.isdisjoint({r["public_reference"] for r in p2})

        a1 = client.get("/api/audit-logs?limit=2&offset=0", headers=off_hdr).json()
        a2 = client.get("/api/audit-logs?limit=2&offset=2", headers=off_hdr).json()
        assert len(a1) == 2 and len(a2) == 2
        assert {a["event_id"] for a in a1}.isdisjoint({a["event_id"] for a in a2})

        n_sup = client.get("/api/notifications?limit=3&offset=0", headers=sup_hdr).json()
        n_sup_2 = client.get("/api/notifications?limit=3&offset=3", headers=sup_hdr).json()
        assert len(n_sup) == 3 and len(n_sup_2) >= 1
        assert {n["notification_id"] for n in n_sup}.isdisjoint({n["notification_id"] for n in n_sup_2})

        # RBAC preserved after optimization
        assert client.get("/api/grievances", headers=cit_hdr).status_code == 403
        assert client.get("/api/reviews", headers=off_hdr).status_code == 403
        sup_rev = client.get("/api/reviews?limit=5&offset=0", headers=sup_hdr)
        assert sup_rev.status_code == 200 and len(sup_rev.json()) == 1
        dash = client.get("/api/dashboard/sla-risk", headers=sup_hdr)
        assert dash.status_code == 200 and len(dash.json()["incidents"]) == 1

    app.dependency_overrides.clear()
    engine.dispose()


def test_readiness_probe_states_and_failure_isolation(tmp_path: Path):
    db_file = tmp_path / "stage53_ready.db"
    db_url = f"sqlite:///{db_file.as_posix()}"
    chroma_dir = tmp_path / "chroma_ready"
    model_path = tmp_path / "models" / "sla_model.joblib"

    import_data(raw_dir=DEFAULT_RAW_DIR, database_url=db_url)
    engine = build_engine(database_url=db_url)
    Base.metadata.create_all(bind=engine)
    TestingSession = sessionmaker(bind=engine, autoflush=False, autocommit=False, future=True)

    with TestingSession() as db:
        index_historical_grievances(db, persist_directory=chroma_dir, batch_size=200)
        rows = list(db.scalars(select(HistoricalGrievance)).all())
        train_and_evaluate_sla_models(rows, model_output_path=model_path, random_state=42)

    secret_val = "super-secret-stage53-token-never-expose"
    app_settings = Settings(
        app_env="development",
        database_url="",
        auth_secret_key=secret_val,
        checkpoint_encryption_key=base64.urlsafe_b64encode(secrets.token_bytes(32)).decode("ascii"),
        chroma_persist_directory=str(chroma_dir),
        sla_model_path=str(model_path),
    )
    app = create_application(app_settings)

    def override_get_db():
        db = TestingSession()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db

    with TestClient(app) as client:
        # 1. Healthy & strict ready pass with HTTP 200 and expose zero secrets
        ready_resp = client.get("/api/health/ready?strict=true")
        assert ready_resp.status_code == 200
        body = ready_resp.json()
        assert body["status"] == "ready"
        assert body["checks"]["database"]["status"] == "ready"
        assert body["checks"]["master_data"]["categories_count"] == 30
        assert body["checks"]["master_data"]["departments_count"] == 20
        assert body["checks"]["sla_model"]["status"] == "ready"
        assert body["checks"]["rag_vector_store"]["status"] == "ready"
        assert body["checks"]["rag_vector_store"]["indexed_vectors"] == 800
        assert secret_val not in str(body)

        # 2. Missing ML/RAG artifacts degrade gracefully in non-strict mode, fail 503 in strict mode
        degraded_settings = Settings(
            app_env="development",
            database_url="",
            auth_secret_key=secret_val,
            chroma_persist_directory=str(tmp_path / "missing_chroma"),
            sla_model_path=str(tmp_path / "missing_model.joblib"),
        )
        app.state.settings = degraded_settings
        non_strict = client.get("/api/health/ready")
        assert non_strict.status_code == 200
        assert non_strict.json()["checks"]["sla_model"]["status"] == "degraded"

        strict_missing = client.get("/api/health/ready?strict=true")
        assert strict_missing.status_code == 503
        assert strict_missing.json()["status"] == "not_ready"

        # 3. DB connection error returns HTTP 503 safely without leaking secrets/tracebacks
        class _BrokenDb:
            bind = SimpleNamespace(dialect=SimpleNamespace(name="postgresql"))

            def execute(self, *_args, **_kwargs):
                raise RuntimeError("Failed connecting to postgresql://user:SecretDBPass@db.host/postgres")

        app.dependency_overrides[get_db] = lambda: _BrokenDb()
        broken_resp = client.get("/api/health/ready")
        assert broken_resp.status_code == 503
        broken_json = broken_resp.json()
        assert broken_json["status"] == "not_ready"
        assert broken_json["checks"]["database"]["status"] == "unavailable"
        assert "SecretDBPass" not in str(broken_json)
        assert "Traceback" not in str(broken_json)

    app.dependency_overrides.clear()
    engine.dispose()
