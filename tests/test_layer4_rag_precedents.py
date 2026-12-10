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
    RAG_VECTORIZER_FILENAME,
    build_precedents_payload_for_grievance,
    persist_precedent_links,
    retrieve_historical_precedents,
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
