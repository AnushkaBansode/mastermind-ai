import base64
import secrets
import sys
from pathlib import Path

from fastapi.testclient import TestClient
from langgraph.checkpoint.memory import InMemorySaver
import pytest
from sqlalchemy import select
from sqlalchemy.orm import sessionmaker

PROJECT_ROOT = Path(__file__).resolve().parents[1]
BACKEND_DIR = PROJECT_ROOT / "backend"
SCRIPTS_DIR = PROJECT_ROOT / "scripts"
for p in (str(BACKEND_DIR), str(SCRIPTS_DIR)):
    if p not in sys.path:
        sys.path.insert(0, p)

from app.api.intake_routes import (  # noqa: E402
    get_checkpoint_manager,
    get_intake_llm_client,
    get_intake_settings,
    get_langsmith_trace_manager,
)
from app.core.config import DEFAULT_RAW_DIR, Settings  # noqa: E402
from app.core.security import create_access_token  # noqa: E402
from app.db.base import Base  # noqa: E402
from app.db.checkpointer import build_checkpoint_serializer  # noqa: E402
from app.db.models import AuditEvent, HistoricalGrievance, PrecedentLink  # noqa: E402
from app.db.session import build_engine, get_db  # noqa: E402
from app.main import app  # noqa: E402
from app.services.langsmith_service import LangSmithTraceManager  # noqa: E402
from app.services.rag_service import (  # noqa: E402
    MAX_VECTOR_DIMS,
    RAG_VECTORIZER_FILENAME,
    RagVectorizerValidationError,
    _load_cached_rag_embedder,
    build_precedents_payload_for_grievance,
    check_rag_store_readiness,
    clear_rag_cache,
    persist_precedent_links,
    retrieve_historical_precedents,
    validate_rag_vectorizer,
)
from import_data import import_data  # noqa: E402
from index_historical_grievances import index_historical_grievances_from_db  # noqa: E402


class _TestEncryptedCheckpointerManager:
    def __init__(self, key_b64: str) -> None:
        self._saver = InMemorySaver(
            serde=build_checkpoint_serializer(
                Settings(checkpoint_encryption_key=key_b64),
                require_encryption=True,
            )
        )

    def get_checkpointer(self):
        return self._saver

    def shutdown(self) -> None:
        return None


@pytest.fixture()
def rag_env(tmp_path: Path):
    db_file = tmp_path / "layer4_rag.db"
    db_url = f"sqlite:///{db_file.as_posix()}"
    chroma_dir = tmp_path / "chroma_store"

    import_data(raw_dir=DEFAULT_RAW_DIR, database_url=db_url)
    summary_first = index_historical_grievances_from_db(
        database_url=db_url,
        persist_directory=chroma_dir,
        batch_size=200,
    )

    engine = build_engine(database_url=db_url)
    Base.metadata.create_all(bind=engine)
    TestingSession = sessionmaker(bind=engine, autoflush=False, autocommit=False, future=True)

    key_b64 = base64.urlsafe_b64encode(secrets.token_bytes(32)).decode("ascii")
    test_settings = Settings(
        database_url="",
        chroma_persist_directory=str(chroma_dir),
        gemini_api_key="",
        checkpoint_encryption_key=key_b64,
        langchain_tracing_v2=False,
        confidence_threshold=0.75,
    )
    mgr = _TestEncryptedCheckpointerManager(key_b64)
    ls_mgr = LangSmithTraceManager(app_settings=test_settings)

    def override_get_db():
        db = TestingSession()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_checkpoint_manager] = lambda: mgr
    app.dependency_overrides[get_intake_settings] = lambda: test_settings
    app.dependency_overrides[get_intake_llm_client] = lambda: None
    app.dependency_overrides[get_langsmith_trace_manager] = lambda: ls_mgr

    with TestClient(app) as client:
        yield client, TestingSession, db_url, chroma_dir, summary_first
    app.dependency_overrides.clear()


def test_indexing_all_800_historical_grievances_is_idempotent_and_local(rag_env):
    _client, _TestingSession, db_url, chroma_dir, summary_first = rag_env

    assert summary_first.total_records == 800
    assert summary_first.newly_indexed == 800
    assert summary_first.updated_records == 0
    assert summary_first.collection_count == 800
    assert (chroma_dir / RAG_VECTORIZER_FILENAME).exists()

    # Running index script repeatedly must not create duplicate vector records
    summary_second = index_historical_grievances_from_db(
        database_url=db_url,
        persist_directory=chroma_dir,
        batch_size=200,
    )
    assert summary_second.total_records == 800
    assert summary_second.newly_indexed == 0
    assert summary_second.updated_records == 800
    assert summary_second.collection_count == 800


def test_rag_retrieval_privacy_filtering_for_citizens_and_masked_sensitive_records(rag_env):
    _client, TestingSession, _db_url, chroma_dir, _summary = rag_env

    with TestingSession() as db:
        # Routine query retrieves valid top-k advisory matches
        routine_hits = retrieve_historical_precedents(
            query_text="Severe water pipeline leakage flooding road for three days",
            db=db,
            category_id="C003",
            top_k=3,
            redact_for_citizen=True,
            persist_directory=chroma_dir,
        )
        assert len(routine_hits) == 3
        for item in routine_hits:
            assert item.advisory_only is True
            assert 0.0 <= item.similarity_score <= 1.0
            assert item.matched_excerpt
            assert item.resolution_summary
            hist = db.get(HistoricalGrievance, item.historical_case_id)
            assert hist is not None
            assert hist.sensitive is False
            assert hist.identity_hiding is False

        # Sensitive query for citizens MUST NEVER return sensitive or identity-hiding historical grievances
        citizen_sensitive_hits = retrieve_historical_precedents(
            query_text="Women safety harassment intimidation concern near workplace",
            db=db,
            category_id="C017",
            top_k=5,
            redact_for_citizen=True,
            persist_directory=chroma_dir,
        )
        for item in citizen_sensitive_hits:
            hist = db.get(HistoricalGrievance, item.historical_case_id)
            assert hist is not None
            assert hist.sensitive is False
            assert hist.identity_hiding is False

        # Even when privileged retrieval is requested, sensitive excerpts are masked
        privileged_hits = retrieve_historical_precedents(
            query_text="Women safety harassment intimidation concern near workplace",
            db=db,
            category_id="C017",
            top_k=5,
            redact_for_citizen=False,
            persist_directory=chroma_dir,
        )
        assert len(privileged_hits) >= 1
        for item in privileged_hits:
            hist = db.get(HistoricalGrievance, item.historical_case_id)
            assert hist is not None
            if hist.sensitive or hist.identity_hiding:
                assert item.matched_excerpt.startswith("[Protected Case Precedent]")
                assert hist.complaint_text not in item.matched_excerpt


def test_post_confirmation_langgraph_rag_persistence_and_api_integration(rag_env):
    client, TestingSession, _db_url, _chroma_dir, _summary = rag_env

    # Authenticate citizen
    cit_tok = client.post(
        "/api/auth/token",
        json={"actor_type": "CITIZEN", "actor_id": "cit-rag-1", "session_id": "sess-rag-1"},
    ).json()["access_token"]
    cit_hdr = {"Authorization": f"Bearer {cit_tok}"}

    off_tok = create_access_token(actor_type="OFFICER", actor_id="off-rag-1")
    off_hdr = {"Authorization": f"Bearer {off_tok}"}

    # Unauthenticated RAG query blocked by RBAC
    assert client.get("/api/rag/precedents?query=water+leak").status_code == 401

    # Citizen RAG endpoint returns non-sensitive advisory matches
    rag_resp = client.get(
        "/api/rag/precedents?query=damaged+road+potholes+accident+risk&top_k=3",
        headers=cit_hdr,
    )
    assert rag_resp.status_code == 200
    assert len(rag_resp.json()) == 3

    # Run complete Layer 3.8 -> 4.2 intake + confirmation workflow
    start = client.post(
        "/api/intake/text",
        headers=cit_hdr,
        json={
            "text": "Severe road potholes near Mudkhed Market causing accidents since 2026-12-09.",
            "language_hint": "en",
        },
    )
    assert start.status_code == 200
    draft_data = start.json()
    req_id = draft_data["request_id"]
    edited_draft = dict(draft_data["draft"])
    edited_draft["category_id"] = "C001"
    edited_draft["broad_location_taluka"] = "Mudkhed"
    edited_draft["broad_location_locality"] = "Market Road"

    confirm = client.post(
        f"/api/intake/{req_id}/confirm",
        headers={**cit_hdr, "Idempotency-Key": req_id},
        json={"confirmed": True, "language": "en", "draft": edited_draft},
    )
    assert confirm.status_code == 200
    receipt = confirm.json()
    assert receipt["category_id"] == "C001"
    assert receipt["department_id"] == "D001"
    assert len(receipt["precedents"]) == 3
    assert any(step["node_name"] == "rag" for step in receipt["workflow_trace"])

    # Verify PrecedentLink persisted in DB and idempotent re-save does not duplicate
    with TestingSession() as db:
        links = list(
            db.scalars(
                select(PrecedentLink).where(PrecedentLink.grievance_id == receipt["grievance_id"])
            ).all()
        )
        assert len(links) == 3

        audits = list(
            db.scalars(
                select(AuditEvent).where(
                    AuditEvent.entity_id == receipt["grievance_id"],
                    AuditEvent.agent_name == "rag_agent",
                )
            ).all()
        )
        assert len(audits) == 1
        assert audits[0].policy_rule == "ADVISORY_RAG_NO_POLICY_OVERRIDE"

        # Verify citizen serialization drops sensitive links even if inserted
        sens_hist = db.scalar(
            select(HistoricalGrievance).where(HistoricalGrievance.sensitive.is_(True))
        )
        assert sens_hist is not None
        extra_saved = persist_precedent_links(
            db,
            grievance_id=receipt["grievance_id"],
            precedents=receipt["precedents"][:1]
            and [
                type(
                    "_Item",
                    (),
                    {
                        "historical_case_id": sens_hist.grievance_id,
                        "similarity_score": 0.5,
                        "outcome_status": sens_hist.status,
                        "resolution_summary": "Protected",
                    },
                )()
            ],
        )
        db.commit()
        assert len(extra_saved) == 1

        citizen_payload = build_precedents_payload_for_grievance(
            db, grievance_id=receipt["grievance_id"], actor_type="CITIZEN"
        )
        assert all(p["historical_case_id"] != sens_hist.grievance_id for p in citizen_payload)

    # Verify GET /api/grievances/{ref} and /api/grievances expose live RAG precedents cleanly
    tracked = client.get(f"/api/grievances/{receipt['public_reference']}", headers=cit_hdr)
    assert tracked.status_code == 200
    assert len(tracked.json()["precedents"]) == 3

    officer_list = client.get("/api/grievances", headers=off_hdr)
    assert officer_list.status_code == 200
    assert len(officer_list.json()[0]["precedents"]) == 4


def test_real_rag_vectorizer_probe_and_failure_hardening(tmp_path: Path, monkeypatch: pytest.MonkeyPatch, rag_env):
    """Step 2 verification: real 192-dim vectorizer probe plus safe corrupted/unfitted/runtime-failure handling."""
    import joblib
    from sklearn.decomposition import TruncatedSVD
    from sklearn.feature_extraction.text import TfidfVectorizer
    from sklearn.pipeline import FeatureUnion, Pipeline
    from sklearn.preprocessing import Normalizer
    from app.core.config import Settings as _Settings
    from app.main import create_application

    _client, TestingSession, _db_url, valid_chroma_dir, _summary = rag_env
    real_chroma_dir = PROJECT_ROOT / "data" / "chroma"
    assert (real_chroma_dir / RAG_VECTORIZER_FILENAME).exists()

    # 1. Real existing vectorizer validation, 192-dim finite probe, and semantic retrieval
    clear_rag_cache()
    monkeypatch.chdir(BACKEND_DIR)
    real_readiness = check_rag_store_readiness()
    assert real_readiness["status"] == "ready"
    assert real_readiness["vectorizer_loaded"] is True
    assert real_readiness["probe_ok"] is True
    assert real_readiness["indexed_vectors"] == 800
    assert real_readiness["reason"] == "ok"

    embedder = _load_cached_rag_embedder(real_chroma_dir / RAG_VECTORIZER_FILENAME)
    probe_mat = embedder.transform(["Water pipeline rupture disrupting ward supply"])
    assert probe_mat.shape == (1, MAX_VECTOR_DIMS)

    real_hits = retrieve_historical_precedents(query_text="Water pipeline leakage in Nanded", top_k=3)
    assert len(real_hits) == 3
    assert all(0.0 <= h.similarity_score <= 1.0 and h.advisory_only for h in real_hits)

    # 2. Missing vectorizer artifact -> degraded (no HTTP 500, empty retrieval, no dir created)
    missing_dir = tmp_path / "missing_chroma_dir"
    miss_diag = check_rag_store_readiness(missing_dir)
    assert miss_diag["status"] == "degraded"
    assert miss_diag["vectorizer_loaded"] is False
    assert miss_diag["probe_ok"] is False
    assert miss_diag["reason"] == "missing_chroma_directory"
    assert not missing_dir.exists()
    assert retrieve_historical_precedents(query_text="Road pothole", persist_directory=missing_dir) == []

    # 3. Corrupted joblib artifact -> degraded diagnostics + zero caching + clean API readiness response
    corrupt_dir = tmp_path / "corrupt_chroma"
    corrupt_dir.mkdir(parents=True, exist_ok=True)
    (corrupt_dir / RAG_VECTORIZER_FILENAME).write_bytes(b"corrupted-not-a-joblib-file")
    clear_rag_cache()
    corrupt_diag = check_rag_store_readiness(corrupt_dir)
    assert corrupt_diag["status"] == "degraded"
    assert corrupt_diag["vectorizer_loaded"] is False
    assert corrupt_diag["probe_ok"] is False
    assert corrupt_diag["reason"] == "corrupted_vectorizer_artifact"
    assert retrieve_historical_precedents(query_text="Road pothole", persist_directory=corrupt_dir) == []
    with pytest.raises(RagVectorizerValidationError):
        _load_cached_rag_embedder(corrupt_dir / RAG_VECTORIZER_FILENAME)

    # Verify /api/health/ready handles corrupted vectorizer safely (no HTTP 500, non-secret response)
    corrupt_settings = _Settings(
        app_env="development",
        database_url="",
        auth_secret_key="rag-step2-secret",
        chroma_persist_directory=str(corrupt_dir),
        sla_sweep_enabled=False,
    )
    probe_app = create_application(corrupt_settings)

    def _override_db():
        db = TestingSession()
        try:
            yield db
        finally:
            db.close()

    probe_app.dependency_overrides[get_db] = _override_db
    with TestClient(probe_app) as test_client:
        non_strict = test_client.get("/api/health/ready")
        assert non_strict.status_code == 200
        rag_check = non_strict.json()["checks"]["rag_vector_store"]
        assert rag_check["status"] == "degraded"
        assert rag_check["vectorizer_loaded"] is False
        assert rag_check["probe_ok"] is False
        assert rag_check["reason"] == "corrupted_vectorizer_artifact"
        assert str(corrupt_dir) not in str(rag_check)

        strict_resp = test_client.get("/api/health/ready?strict=true")
        assert strict_resp.status_code == 503
        assert strict_resp.json()["status"] == "not_ready"
    probe_app.dependency_overrides.clear()

    # 4. Unfitted vectorizer -> rejected and not cached
    unfitted_dir = tmp_path / "unfitted_chroma"
    unfitted_dir.mkdir(parents=True, exist_ok=True)
    unfitted_pipe = Pipeline(
        [
            ("features", FeatureUnion([("word", TfidfVectorizer())])),
            ("svd", TruncatedSVD(n_components=MAX_VECTOR_DIMS)),
            ("norm", Normalizer()),
        ]
    )
    joblib.dump(unfitted_pipe, unfitted_dir / RAG_VECTORIZER_FILENAME)
    unfit_diag = check_rag_store_readiness(unfitted_dir)
    assert unfit_diag["status"] == "degraded"
    assert unfit_diag["vectorizer_loaded"] is False
    assert unfit_diag["reason"] == "unfitted_vectorizer"

    # 5. Incompatible dimension (< 192) -> rejected
    wrong_dim_vec = TfidfVectorizer().fit(["road pothole drainage blockage", "water supply disruption"])
    wrong_dim_dir = tmp_path / "wrong_dim_chroma"
    wrong_dim_dir.mkdir(parents=True, exist_ok=True)
    joblib.dump(wrong_dim_vec, wrong_dim_dir / RAG_VECTORIZER_FILENAME)
    dim_diag = check_rag_store_readiness(wrong_dim_dir)
    assert dim_diag["status"] == "degraded"
    assert dim_diag["vectorizer_loaded"] is False
    assert dim_diag["reason"] == "embedding_dimension_mismatch"

    # 6. Invalid transform output (NaN / 1D / runtime crash) -> rejected safely without fake precedents
    from sklearn.base import BaseEstimator, TransformerMixin

    class _NanVectorizer(TransformerMixin, BaseEstimator):
        def fit(self, _x, _y=None):
            return self

        def __sklearn_is_fitted__(self) -> bool:
            return True

        def transform(self, _texts):
            return [[float("nan")] * MAX_VECTOR_DIMS]

    with pytest.raises(RagVectorizerValidationError) as nan_exc:
        validate_rag_vectorizer(_NanVectorizer())
    assert nan_exc.value.reason == "non_finite_transform_values"

    class _FlatVectorizer(TransformerMixin, BaseEstimator):
        def fit(self, _x, _y=None):
            return self

        def __sklearn_is_fitted__(self) -> bool:
            return True

        def transform(self, _texts):
            return [0.1] * MAX_VECTOR_DIMS

    with pytest.raises(RagVectorizerValidationError) as flat_exc:
        validate_rag_vectorizer(_FlatVectorizer())
    assert flat_exc.value.reason == "invalid_transform_dimensions"

    class _CrashingEmbedder:
        fitted_ = True

        def transform(self, _texts):
            raise RuntimeError("Simulated runtime vector crash")

    clear_rag_cache()
    with pytest.MonkeyPatch.context() as mp:
        mp.setattr(
            "app.services.rag_service._load_cached_rag_embedder",
            lambda _path: _CrashingEmbedder(),
        )
        assert retrieve_historical_precedents(query_text="Water pipe leak", persist_directory=valid_chroma_dir) == []

    # 7. Real store vector count remains untouched at 800
    clear_rag_cache()
    final_real = check_rag_store_readiness(real_chroma_dir)
    assert final_real["status"] == "ready"
    assert final_real["indexed_vectors"] == 800


def test_chromadb_collection_integrity_dimensions_and_failure_modes(tmp_path: Path):
    """Step 3 verification: ChromaDB collection existence, count, 192-dim integrity, queryability, and error states."""
    import shutil
    import chromadb
    from app.services.rag_service import RAG_COLLECTION_NAME

    real_chroma_dir = PROJECT_ROOT / "data" / "chroma"
    real_vec_file = real_chroma_dir / RAG_VECTORIZER_FILENAME
    assert real_vec_file.exists()

    # 1. Real ChromaDB collection integrity + 800 vectors + 192 dims + queryability
    clear_rag_cache()
    real_diag = check_rag_store_readiness(real_chroma_dir)
    assert real_diag["status"] == "ready"
    assert real_diag["vectorizer_loaded"] is True
    assert real_diag["probe_ok"] is True
    assert real_diag["collection_exists"] is True
    assert real_diag["indexed_vectors"] == 800
    assert real_diag["embedding_dimension"] == MAX_VECTOR_DIMS
    assert real_diag["collection_queryable"] is True
    assert real_diag["reason"] == "ok"

    # 2. Missing collection (vectorizer present, chroma.sqlite3 absent) -> degraded
    no_db_dir = tmp_path / "no_chroma_sqlite"
    no_db_dir.mkdir(parents=True, exist_ok=True)
    shutil.copy2(real_vec_file, no_db_dir / RAG_VECTORIZER_FILENAME)
    no_db_diag = check_rag_store_readiness(no_db_dir)
    assert no_db_diag["status"] == "degraded"
    assert no_db_diag["vectorizer_loaded"] is True
    assert no_db_diag["probe_ok"] is True
    assert no_db_diag["collection_exists"] is False
    assert no_db_diag["indexed_vectors"] == 0
    assert no_db_diag["collection_queryable"] is False
    assert no_db_diag["reason"] == "missing_collection"

    # 3. Empty collection -> degraded
    empty_col_dir = tmp_path / "empty_col"
    empty_col_dir.mkdir(parents=True, exist_ok=True)
    shutil.copy2(real_vec_file, empty_col_dir / RAG_VECTORIZER_FILENAME)
    empty_client = chromadb.PersistentClient(path=str(empty_col_dir))
    empty_client.get_or_create_collection(name=RAG_COLLECTION_NAME, metadata={"hnsw:space": "cosine"})
    empty_diag = check_rag_store_readiness(empty_col_dir)
    assert empty_diag["status"] == "degraded"
    assert empty_diag["collection_exists"] is True
    assert empty_diag["indexed_vectors"] == 0
    assert empty_diag["collection_queryable"] is False
    assert empty_diag["reason"] == "empty_vector_collection"

    # 4. Corrupted chroma.sqlite3 -> degraded
    corrupt_db_dir = tmp_path / "corrupt_sqlite_dir"
    corrupt_db_dir.mkdir(parents=True, exist_ok=True)
    shutil.copy2(real_vec_file, corrupt_db_dir / RAG_VECTORIZER_FILENAME)
    (corrupt_db_dir / "chroma.sqlite3").write_bytes(b"corrupted-sqlite-bytes")
    corrupt_db_diag = check_rag_store_readiness(corrupt_db_dir)
    assert corrupt_db_diag["status"] == "degraded"
    assert corrupt_db_diag["vectorizer_loaded"] is True
    assert corrupt_db_diag["collection_exists"] is False
    assert corrupt_db_diag["collection_queryable"] is False
    assert corrupt_db_diag["reason"] == "chroma_store_unavailable"

    # 5. Stored embedding dimension mismatch (e.g. 16 dims instead of 192) -> degraded
    mismatch_dir = tmp_path / "dim_mismatch_col"
    mismatch_dir.mkdir(parents=True, exist_ok=True)
    shutil.copy2(real_vec_file, mismatch_dir / RAG_VECTORIZER_FILENAME)
    mis_client = chromadb.PersistentClient(path=str(mismatch_dir))
    mis_col = mis_client.get_or_create_collection(name=RAG_COLLECTION_NAME, metadata={"hnsw:space": "cosine"})
    mis_col.upsert(
        ids=["GRV-BAD-DIM"],
        embeddings=[[0.1] * 16],
        documents=["Bad dimension document"],
        metadatas=[{"grievance_id": "GRV-BAD-DIM", "sensitive": False, "identity_hiding": False}],
    )
    mis_diag = check_rag_store_readiness(mismatch_dir)
    assert mis_diag["status"] == "degraded"
    assert mis_diag["collection_exists"] is True
    assert mis_diag["embedding_dimension"] == 16
    assert mis_diag["collection_queryable"] is False
    assert mis_diag["reason"] == "embedding_dimension_mismatch"

    # 6. Non-cosine invalid metadata -> degraded
    bad_meta_dir = tmp_path / "bad_meta_col"
    bad_meta_dir.mkdir(parents=True, exist_ok=True)
    shutil.copy2(real_vec_file, bad_meta_dir / RAG_VECTORIZER_FILENAME)
    meta_client = chromadb.PersistentClient(path=str(bad_meta_dir))
    meta_col = meta_client.get_or_create_collection(name=RAG_COLLECTION_NAME, metadata={"hnsw:space": "l2"})
    meta_col.upsert(
        ids=["GRV-L2"],
        embeddings=[[0.1] * MAX_VECTOR_DIMS],
        documents=["Wrong space"],
        metadatas=[{"grievance_id": "GRV-L2", "sensitive": False, "identity_hiding": False}],
    )
    meta_diag = check_rag_store_readiness(bad_meta_dir)
    assert meta_diag["status"] == "degraded"
    assert meta_diag["reason"] == "invalid_collection_metadata"

    # 7. Valid smaller collection count (5 vectors of 192 dims) -> ready (800 is not hardcoded)
    small_dir = tmp_path / "small_valid_col"
    small_dir.mkdir(parents=True, exist_ok=True)
    shutil.copy2(real_vec_file, small_dir / RAG_VECTORIZER_FILENAME)
    embedder = _load_cached_rag_embedder(real_vec_file)
    sample_vec = [float(x) for x in embedder.transform(["Water pipeline breakage"])[0]]
    small_client = chromadb.PersistentClient(path=str(small_dir))
    small_col = small_client.get_or_create_collection(name=RAG_COLLECTION_NAME, metadata={"hnsw:space": "cosine"})
    small_col.upsert(
        ids=[f"GRV-S-{i}" for i in range(5)],
        embeddings=[sample_vec for _ in range(5)],
        documents=["Water pipe breakage"] * 5,
        metadatas=[{"grievance_id": f"GRV-S-{i}", "sensitive": False, "identity_hiding": False} for i in range(5)],
    )
    small_diag = check_rag_store_readiness(small_dir)
    assert small_diag["status"] == "ready"
    assert small_diag["indexed_vectors"] == 5
    assert small_diag["embedding_dimension"] == MAX_VECTOR_DIMS
    assert small_diag["collection_queryable"] is True
    assert small_diag["reason"] == "ok"

    # 8. Collection queryability failure (query raises RuntimeError) -> degraded
    with pytest.MonkeyPatch.context() as mp:
        class _BrokenQueryCol:
            metadata = {"hnsw:space": "cosine"}

            def count(self):
                return 5

            def get(self, **_kwargs):
                return {
                    "embeddings": [[0.1] * MAX_VECTOR_DIMS],
                    "metadatas": [{"grievance_id": "X", "sensitive": False, "identity_hiding": False}],
                }

            def query(self, **_kwargs):
                raise RuntimeError("Simulated HNSW query failure")

        class _BrokenClient:
            def __init__(self, **_kwargs):
                pass

            def get_collection(self, **_kwargs):
                return _BrokenQueryCol()

        mp.setattr("app.services.rag_service.chromadb.PersistentClient", _BrokenClient)
        q_fail_diag = check_rag_store_readiness(small_dir)
        assert q_fail_diag["status"] == "degraded"
        assert q_fail_diag["collection_exists"] is True
        assert q_fail_diag["collection_queryable"] is False
        assert q_fail_diag["reason"] == "collection_query_failed"

    # 9. Original 800 vectors remain untouched
    clear_rag_cache()
    after_real = check_rag_store_readiness(real_chroma_dir)
    assert after_real["status"] == "ready"
    assert after_real["indexed_vectors"] == 800
    assert after_real["embedding_dimension"] == MAX_VECTOR_DIMS
    assert after_real["collection_queryable"] is True


def test_fastapi_lifespan_rag_initialization_and_degraded_safety(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, rag_env
):
    """Step 4 verification: FastAPI lifespan warms/validates RAG cleanly from root & backend CWDs and survives degraded RAG."""
    import shutil
    import chromadb
    from app.core.config import Settings as _Settings
    from app.main import create_application
    from app.services.rag_service import RAG_COLLECTION_NAME, initialize_rag_store

    _client, TestingSession, _db_url, _valid_chroma, _summary = rag_env
    real_chroma_dir = PROJECT_ROOT / "data" / "chroma"
    real_vec_file = real_chroma_dir / RAG_VECTORIZER_FILENAME
    real_sla_file = PROJECT_ROOT / "data" / "models" / "sla_breach_model_v1.joblib"
    assert real_vec_file.exists() and real_sla_file.exists()

    def _run_app_startup(chroma_dir: Path | str, *, cwd: Path = PROJECT_ROOT) -> tuple[dict, dict, int, dict]:
        monkeypatch.chdir(cwd)
        clear_rag_cache()
        test_cfg = _Settings(
            app_env="development",
            database_url="",
            auth_secret_key="step4-lifespan-secret",
            chroma_persist_directory=str(chroma_dir),
            sla_model_path="./data/models/sla_breach_model_v1.joblib",
            sla_sweep_enabled=False,
        )
        test_app = create_application(test_cfg)

        def _override_db():
            db = TestingSession()
            try:
                yield db
            finally:
                db.close()

        test_app.dependency_overrides[get_db] = _override_db
        with TestClient(test_app) as test_client:
            rag_state = dict(test_app.state.rag_status)
            sla_state = dict(test_app.state.sla_model_status)
            strict_resp = test_client.get("/api/health/ready?strict=true")
            health_resp = test_client.get("/api/health")
            assert health_resp.status_code == 200
        test_app.dependency_overrides.clear()
        return rag_state, sla_state, strict_resp.status_code, strict_resp.json()

    # 1. Valid existing RAG store from repository root & backend/ directory
    for start_cwd in (PROJECT_ROOT, BACKEND_DIR):
        rag_st, sla_st, strict_code, strict_json = _run_app_startup("./data/chroma", cwd=start_cwd)
        assert rag_st["status"] == "ready"
        assert rag_st["vectorizer_loaded"] is True
        assert rag_st["probe_ok"] is True
        assert rag_st["collection_exists"] is True
        assert rag_st["indexed_vectors"] == 800
        assert rag_st["collection_queryable"] is True
        assert rag_st["reason"] == "ok"
        assert sla_st["status"] == "ready"
        assert strict_code == 200
        assert strict_json["status"] == "ready"

    # 2. Missing vectorizer artifact -> degraded startup, SLA still ready, app survives
    missing_vec_dir = tmp_path / "missing_vec"
    missing_vec_dir.mkdir(parents=True, exist_ok=True)
    rag_st, sla_st, strict_code, strict_json = _run_app_startup(missing_vec_dir)
    assert rag_st["status"] == "degraded"
    assert rag_st["reason"] == "missing_vectorizer_artifact"
    assert sla_st["status"] == "ready"
    assert strict_code == 503
    assert strict_json["status"] == "not_ready"

    # 3. Missing collection -> degraded startup safely
    missing_col_dir = tmp_path / "missing_col"
    missing_col_dir.mkdir(parents=True, exist_ok=True)
    shutil.copy2(real_vec_file, missing_col_dir / RAG_VECTORIZER_FILENAME)
    rag_st, sla_st, strict_code, _ = _run_app_startup(missing_col_dir)
    assert rag_st["status"] == "degraded"
    assert rag_st["collection_exists"] is False
    assert rag_st["reason"] == "missing_collection"
    assert sla_st["status"] == "ready"
    assert strict_code == 503

    # 4. Empty collection -> degraded startup safely
    empty_col_dir = tmp_path / "empty_col_startup"
    empty_col_dir.mkdir(parents=True, exist_ok=True)
    shutil.copy2(real_vec_file, empty_col_dir / RAG_VECTORIZER_FILENAME)
    chromadb.PersistentClient(path=str(empty_col_dir)).get_or_create_collection(
        name=RAG_COLLECTION_NAME, metadata={"hnsw:space": "cosine"}
    )
    rag_st, sla_st, strict_code, _ = _run_app_startup(empty_col_dir)
    assert rag_st["status"] == "degraded"
    assert rag_st["indexed_vectors"] == 0
    assert rag_st["reason"] == "empty_vector_collection"
    assert sla_st["status"] == "ready"
    assert strict_code == 503

    # 5. Corrupted vectorizer -> degraded startup safely
    corrupt_dir = tmp_path / "corrupt_startup"
    corrupt_dir.mkdir(parents=True, exist_ok=True)
    (corrupt_dir / RAG_VECTORIZER_FILENAME).write_bytes(b"corrupt-bytes")
    rag_st, sla_st, strict_code, _ = _run_app_startup(corrupt_dir)
    assert rag_st["status"] == "degraded"
    assert rag_st["reason"] == "corrupted_vectorizer_artifact"
    assert sla_st["status"] == "ready"
    assert strict_code == 503

    # 6. Unexpected initialization exception -> portal still starts cleanly with degraded status
    with pytest.MonkeyPatch.context() as mp:
        mp.setattr(
            "app.services.rag_service.check_rag_store_readiness",
            lambda _path=None: (_ for _ in ()).throw(RuntimeError("Simulated RAG startup boom")),
        )
        failed_diag = initialize_rag_store("./data/chroma")
        assert failed_diag["status"] == "degraded"
        assert failed_diag["reason"] == "startup_initialization_failed"

        rag_st, sla_st, strict_code, strict_json = _run_app_startup("./data/chroma")
        assert rag_st["status"] == "degraded"
        assert rag_st["reason"] == "startup_initialization_failed"
        assert sla_st["status"] == "ready"
        # Live /api/health/ready validates actual store independently without using startup error as stale cache
        assert strict_code == 200
        assert strict_json["checks"]["rag_vector_store"]["status"] == "ready"

    # 7. Real store vector count remains untouched at 800
    clear_rag_cache()
    final_diag = check_rag_store_readiness(real_chroma_dir)
    assert final_diag["status"] == "ready"
    assert final_diag["indexed_vectors"] == 800
    assert final_diag["embedding_dimension"] == MAX_VECTOR_DIMS
    assert final_diag["collection_queryable"] is True


def test_docker_persistence_guard_and_safe_indexing_workflow(tmp_path: Path, rag_env):
    """Step 5 verification: docker-entrypoint auto-build guard, empty/corrupt recovery, reuse, and config checks."""
    import shutil
    import subprocess
    import chromadb
    from index_historical_grievances import ensure_rag_index_ready
    from app.services.rag_service import RAG_COLLECTION_NAME

    _client, TestingSession, db_url, valid_chroma_dir, _summary = rag_env
    real_chroma_dir = PROJECT_ROOT / "data" / "chroma"
    vec_file = valid_chroma_dir / RAG_VECTORIZER_FILENAME

    # 1. Existing valid collection is reused without rebuilding (.joblib mtime stays identical)
    mtime_before = vec_file.stat().st_mtime_ns
    rebuilt_valid, diag_valid = ensure_rag_index_ready(
        database_url=db_url,
        persist_directory=valid_chroma_dir,
    )
    assert rebuilt_valid is False
    assert diag_valid["status"] == "ready"
    assert diag_valid["indexed_vectors"] == 800
    assert vec_file.stat().st_mtime_ns == mtime_before

    # 2. Vectorizer exists on disk, but Chroma collection is empty (0 vectors) -> guard detects & rebuilds!
    empty_vec_dir = tmp_path / "half_built_empty_col"
    empty_vec_dir.mkdir(parents=True, exist_ok=True)
    shutil.copy2(vec_file, empty_vec_dir / RAG_VECTORIZER_FILENAME)
    chromadb.PersistentClient(path=str(empty_vec_dir)).get_or_create_collection(
        name=RAG_COLLECTION_NAME, metadata={"hnsw:space": "cosine"}
    )
    assert check_rag_store_readiness(empty_vec_dir)["reason"] == "empty_vector_collection"

    rebuilt_empty, diag_empty = ensure_rag_index_ready(
        database_url=db_url,
        persist_directory=empty_vec_dir,
        batch_size=200,
    )
    assert rebuilt_empty is True
    assert diag_empty["status"] == "ready"
    assert diag_empty["indexed_vectors"] == 800
    assert diag_empty["embedding_dimension"] == MAX_VECTOR_DIMS
    assert diag_empty["collection_queryable"] is True

    # Confirm second run on the recovered persistent directory preserves existing vectors cleanly
    rebuilt_again, diag_again = ensure_rag_index_ready(
        database_url=db_url,
        persist_directory=empty_vec_dir,
    )
    assert rebuilt_again is False
    assert diag_again["indexed_vectors"] == 800

    # 3. Corrupted vectorizer triggers clean recovery without breaking PII masking
    corrupt_dir = tmp_path / "corrupt_volume_dir"
    corrupt_dir.mkdir(parents=True, exist_ok=True)
    (corrupt_dir / RAG_VECTORIZER_FILENAME).write_bytes(b"broken-pickle-bytes")
    rebuilt_corrupt, diag_corrupt = ensure_rag_index_ready(
        database_url=db_url,
        persist_directory=corrupt_dir,
        batch_size=200,
    )
    assert rebuilt_corrupt is True
    assert diag_corrupt["status"] == "ready"
    assert diag_corrupt["indexed_vectors"] == 800

    with TestingSession() as db:
        hits = retrieve_historical_precedents(
            query_text="Women safety harassment intimidation threat",
            db=db,
            category_id="C017",
            top_k=5,
            redact_for_citizen=True,
            persist_directory=corrupt_dir,
        )
        for item in hits:
            hist = db.get(HistoricalGrievance, item.historical_case_id)
            assert hist is not None and not hist.sensitive and not hist.identity_hiding

    # 4. Empty database table fails loudly instead of silently claiming success with 0 vectors
    empty_db_file = tmp_path / "empty_source.db"
    empty_db_url = f"sqlite:///{empty_db_file.as_posix()}"
    empty_engine = build_engine(empty_db_url)
    Base.metadata.create_all(bind=empty_engine)
    empty_engine.dispose()

    with pytest.raises(RuntimeError, match="0 vectors"):
        ensure_rag_index_ready(
            database_url=empty_db_url,
            persist_directory=tmp_path / "should_remain_unindexed",
        )

    cli_fail = subprocess.run(
        [
            sys.executable,
            str(SCRIPTS_DIR / "index_historical_grievances.py"),
            "--database-url",
            empty_db_url,
            "--persist-dir",
            str(tmp_path / "cli_fail_dir"),
            "--ensure-ready",
        ],
        capture_output=True,
        text=True,
    )
    assert cli_fail.returncode != 0

    cli_ok = subprocess.run(
        [
            sys.executable,
            str(SCRIPTS_DIR / "index_historical_grievances.py"),
            "--database-url",
            db_url,
            "--persist-dir",
            str(empty_vec_dir),
            "--ensure-ready",
        ],
        capture_output=True,
        text=True,
    )
    assert cli_ok.returncode == 0
    assert "preserved_existing" in cli_ok.stdout

    # 5. Static Docker configuration consistency checks
    entrypoint_src = (PROJECT_ROOT / "backend" / "docker-entrypoint.sh").read_text(encoding="utf-8")
    dockerfile_src = (PROJECT_ROOT / "backend" / "Dockerfile").read_text(encoding="utf-8")
    compose_src = (PROJECT_ROOT / "docker-compose.yml").read_text(encoding="utf-8")

    assert 'AUTO_BUILD_LOCAL_ARTIFACTS:-false' in entrypoint_src
    assert "index_historical_grievances.py --ensure-ready" in entrypoint_src
    assert "chown -R mastermind:mastermind /app/data" in dockerfile_src
    assert "/app/data/chroma" in dockerfile_src
    assert "mastermind_chroma:/app/data/chroma" in compose_src
    assert "CHROMA_PERSIST_DIRECTORY: /app/data/chroma" in compose_src

    # 6. Original 800-vector development store untouched
    clear_rag_cache()
    real_after = check_rag_store_readiness(real_chroma_dir)
    assert real_after["status"] == "ready"
    assert real_after["indexed_vectors"] == 800


def test_rag_endpoint_uses_active_runtime_settings_and_preserves_rbac_privacy(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, rag_env
):
    """Step 6 verification: GET /api/rag/precedents uses _resolve_runtime_settings(request), not stale global settings."""
    from app.core.config import Settings as _Settings
    from app.main import create_application

    _client, TestingSession, _db_url, custom_chroma_dir, _summary = rag_env
    real_chroma_dir = PROJECT_ROOT / "data" / "chroma"
    secret = "step6-runtime-settings-secret"

    # Point global settings.chroma_persist_directory to a missing directory to prove endpoint ignores stale global
    missing_global_dir = tmp_path / "broken_global_chroma"
    monkeypatch.setattr("app.api.routes.settings.chroma_persist_directory", str(missing_global_dir))

    # 1. App configured with custom runtime ChromaDB path succeeds despite broken global setting
    app_custom = create_application(
        _Settings(
            app_env="development",
            database_url="",
            auth_secret_key=secret,
            chroma_persist_directory=str(custom_chroma_dir),
            sla_sweep_enabled=False,
        )
    )

    def _override_db():
        db = TestingSession()
        try:
            yield db
        finally:
            db.close()

    app_custom.dependency_overrides[get_db] = _override_db

    cit_hdr = {"Authorization": f"Bearer {create_access_token(actor_type='CITIZEN', actor_id='cit-s6', session_id='s6', auth_secret=secret)}"}
    off_hdr = {"Authorization": f"Bearer {create_access_token(actor_type='OFFICER', actor_id='off-s6', auth_secret=secret)}"}
    ai_hdr = {"Authorization": f"Bearer {create_access_token(actor_type='AI_SYSTEM', actor_id='ai-s6', auth_secret=secret)}"}

    with TestClient(app_custom) as c_client:
        # Unauthenticated blocked 401; disallowed AI_SYSTEM blocked 403
        assert c_client.get("/api/rag/precedents?query=water+leakage").status_code == 401
        assert c_client.get("/api/rag/precedents?query=water+leakage", headers=ai_hdr).status_code == 403

        # Citizen receives real matches from custom runtime settings and expected response contract
        cit_resp = c_client.get(
            "/api/rag/precedents?query=severe+water+pipeline+leakage+road&category_id=C003&top_k=3",
            headers=cit_hdr,
        )
        assert cit_resp.status_code == 200
        hits = cit_resp.json()
        assert len(hits) == 3
        for item in hits:
            assert {"historical_case_id", "similarity_score", "matched_excerpt", "resolution_summary", "outcome_status", "advisory_only", "trust_level", "policy_override_permitted"}.issubset(item.keys())
            assert item["advisory_only"] is True
            assert item["policy_override_permitted"] is False

        # Sensitive query as CITIZEN never leaks sensitive historical grievances
        cit_sens = c_client.get(
            "/api/rag/precedents?query=women+safety+harassment+intimidation&category_id=C017&top_k=5",
            headers=cit_hdr,
        )
        assert cit_sens.status_code == 200
        with TestingSession() as db:
            for item in cit_sens.json():
                hist = db.get(HistoricalGrievance, item["historical_case_id"])
                assert hist is not None and hist.sensitive is False and hist.identity_hiding is False

        # Authorized staff receives masked [Protected Case Precedent] excerpts cleanly
        off_sens = c_client.get(
            "/api/rag/precedents?query=women+safety+harassment+intimidation&category_id=C017&top_k=5",
            headers=off_hdr,
        )
        assert off_sens.status_code == 200
        assert len(off_sens.json()) >= 1
        with TestingSession() as db:
            for item in off_sens.json():
                hist = db.get(HistoricalGrievance, item["historical_case_id"])
                if hist is not None and (hist.sensitive or hist.identity_hiding):
                    assert item["matched_excerpt"].startswith("[Protected Case Precedent]")
                    assert hist.complaint_text not in item["matched_excerpt"]

        # Switch app.state.settings dynamically -> endpoint switches cleanly to broken dir and returns safe []
        app_custom.state.settings = _Settings(
            app_env="development",
            database_url="",
            auth_secret_key=secret,
            chroma_persist_directory=str(missing_global_dir),
            sla_sweep_enabled=False,
        )
        degraded_resp = c_client.get(
            "/api/rag/precedents?query=water+pipeline+leakage",
            headers=off_hdr,
        )
        assert degraded_resp.status_code == 200
        assert degraded_resp.json() == []

    app_custom.dependency_overrides.clear()

    # 2. App with default "./data/chroma" runtime setting resolves real 800-vector store cleanly from backend/ CWD
    monkeypatch.chdir(BACKEND_DIR)
    clear_rag_cache()
    app_default = create_application(
        _Settings(
            app_env="development",
            database_url="",
            auth_secret_key=secret,
            chroma_persist_directory="./data/chroma",
            sla_sweep_enabled=False,
        )
    )
    app_default.dependency_overrides[get_db] = _override_db
    with TestClient(app_default) as def_client:
        def_resp = def_client.get(
            "/api/rag/precedents?query=water+pipeline+leakage+Nanded&top_k=3",
            headers=cit_hdr,
        )
        assert def_resp.status_code == 200
        assert len(def_resp.json()) == 3
    app_default.dependency_overrides.clear()

    # 3. Original 800-vector store untouched
    clear_rag_cache()
    assert check_rag_store_readiness(real_chroma_dir)["indexed_vectors"] == 800
