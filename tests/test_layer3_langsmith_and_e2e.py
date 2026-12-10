import base64
import secrets
import sys
from pathlib import Path
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient
from langgraph.checkpoint.memory import InMemorySaver
from sqlalchemy.orm import sessionmaker

PROJECT_ROOT = Path(__file__).resolve().parents[1]
BACKEND_DIR = PROJECT_ROOT / "backend"
SCRIPTS_DIR = PROJECT_ROOT / "scripts"
for p in (str(BACKEND_DIR), str(SCRIPTS_DIR)):
    if p not in sys.path:
        sys.path.insert(0, p)

from app.agents.classification_agent import GeminiClassificationSchema  # noqa: E402
from app.agents.extraction_agent import GeminiExtractionSchema  # noqa: E402
from app.agents.language_agent import GeminiLanguageSchema  # noqa: E402
from app.api.intake_routes import (  # noqa: E402
    get_checkpoint_manager,
    get_intake_llm_client,
    get_intake_settings,
    get_langsmith_trace_manager,
)
from app.core.config import DEFAULT_RAW_DIR, Settings  # noqa: E402
from app.db.base import Base  # noqa: E402
from app.db.checkpointer import build_checkpoint_serializer  # noqa: E402
from app.db.models import Grievance, IntakeSession  # noqa: E402
from app.db.session import build_engine, get_db  # noqa: E402
from app.main import app  # noqa: E402
from app.services.langsmith_service import (  # noqa: E402
    LangSmithTraceManager,
    build_workflow_trace_metadata,
    create_sanitized_langsmith_client,
    sanitize_payload_for_langsmith,
)
from app.services.llm_client import GeminiStructuredClient  # noqa: E402
from import_data import import_data  # noqa: E402


class _MockLangSmithClient:
    """In-memory mock of langsmith.Client capturing trace calls without network."""

    def __init__(self, *, fail_create: bool = False, fail_update: bool = False) -> None:
        self.created_runs: list[dict] = []
        self.updated_runs: list[dict] = []
        self.fail_create = fail_create
        self.fail_update = fail_update

    def create_run(self, **kwargs):
        if self.fail_create:
            raise ConnectionError("Simulated LangSmith API outage")
        self.created_runs.append(kwargs)

    def update_run(self, run_id, **kwargs):
        if self.fail_update:
            raise TimeoutError("Simulated LangSmith update timeout")
        self.updated_runs.append({"run_id": run_id, **kwargs})


class _FakeModels:
    def __init__(self, handler):
        self._handler = handler

    def generate_content(self, *, model, contents, config):
        return self._handler(model=model, contents=contents, config=config)


class _FakeGenAiClient:
    def __init__(self, handler):
        self.models = _FakeModels(handler)


class _IsolatedEncryptedCheckpointManager:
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
def layer310_env(tmp_path: Path):
    db_file = tmp_path / "layer310.db"
    db_url = f"sqlite:///{db_file.as_posix()}"
    import_data(raw_dir=DEFAULT_RAW_DIR, database_url=db_url)
    engine = build_engine(database_url=db_url)
    Base.metadata.create_all(bind=engine)
    TestingSession = sessionmaker(bind=engine, autoflush=False, autocommit=False, future=True)

    key_b64 = base64.urlsafe_b64encode(secrets.token_bytes(32)).decode("ascii")
    mock_ls_client = _MockLangSmithClient()

    def _gemini_handler(*, model, contents, config):
        if "Masked citizen complaint" in contents:
            return SimpleNamespace(
                parsed=GeminiLanguageSchema(
                    primary_language="en",
                    is_code_mixed=False,
                    detected_languages=["en"],
                    normalised_english_text="Water pipeline leakage on MG Road.",
                    intent_summary="Report pipeline leakage.",
                    confidence=0.92,
                )
            )
        if "Normalized English text" in contents:
            return SimpleNamespace(
                parsed=GeminiExtractionSchema(
                    grievance_description="Water pipeline leakage on MG Road.",
                    issue_type="water_supply_or_leakage",
                    location="MG Road",
                    affected_area="MG Road",
                    incident_date="2026-12-09",
                    incident_time=None,
                    department_hint="Water Supply",
                    urgency="high",
                    people_affected=None,
                    available_evidence=[],
                    missing_information=["incident_time", "people_affected", "available_evidence"],
                    extraction_confidence=0.91,
                )
            )
        if "Official Category Master" in contents:
            return SimpleNamespace(
                parsed=GeminiClassificationSchema(
                    category_id="C003",
                    classification_confidence=0.93,
                    alternative_categories=[],
                    classification_reason="Pipeline leakage reported.",
                    evidence_phrases=["Water pipeline leakage"],
                )
            )
        raise AssertionError(f"Unexpected LLM prompt: {contents}")

    ls_settings = Settings(
        database_url="",
        gemini_api_key="test-gemini-key",
        checkpoint_encryption_key=key_b64,
        langchain_tracing_v2=True,
        langchain_api_key="ls-test-key-never-exposed",
        langchain_project="mastermind-ai",
        langchain_endpoint="https://api.smith.langchain.com",
        confidence_threshold=0.75,
    )
    mock_gemini = GeminiStructuredClient(
        app_settings=ls_settings,
        client_factory=lambda _k, _t: _FakeGenAiClient(_gemini_handler),
    )
    mgr = _IsolatedEncryptedCheckpointManager(key_b64)
    trace_mgr = LangSmithTraceManager(
        app_settings=ls_settings,
        client_factory=lambda _cfg: mock_ls_client,
    )

    def override_get_db():
        db = TestingSession()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_checkpoint_manager] = lambda: mgr
    app.dependency_overrides[get_intake_settings] = lambda: ls_settings
    app.dependency_overrides[get_intake_llm_client] = lambda: mock_gemini
    app.dependency_overrides[get_langsmith_trace_manager] = lambda: trace_mgr

    with TestClient(app) as client:
        yield client, TestingSession, mock_ls_client, ls_settings
    app.dependency_overrides.clear()


def test_langsmith_config_enabled_disabled_and_metadata_structure():
    disabled_no_key = Settings(database_url="", langchain_tracing_v2=True, langchain_api_key="", langsmith_api_key="")
    assert disabled_no_key.is_langsmith_tracing_enabled() is False

    disabled_flag_off = Settings(database_url="", langchain_tracing_v2=False, langchain_api_key="ls-secret")
    assert disabled_flag_off.is_langsmith_tracing_enabled() is False

    enabled_cfg = Settings(
        database_url="",
        langchain_tracing_v2=True,
        langchain_api_key="ls-secret",
        langchain_project="mastermind-ai",
        langchain_endpoint="https://api.smith.langchain.com",
    )
    assert enabled_cfg.is_langsmith_tracing_enabled() is True
    assert enabled_cfg.resolved_langsmith_project() == "mastermind-ai"
    assert enabled_cfg.resolved_langsmith_endpoint() == "https://api.smith.langchain.com"

    meta = build_workflow_trace_metadata(
        workflow_run_id="run-123",
        request_id="req-123",
        agent_name="policy_validation_agent",
        model_name="gemini-2.5-flash",
        language="mr",
        classification_confidence=0.91,
        policy_decision="AUTO_ELIGIBLE",
        execution_status="POLICY_APPROVED",
    )
    assert meta["workflow_run_id"] == "run-123"
    assert meta["agent_name"] == "policy_validation_agent"
    assert meta["model_name"] == "gemini-2.5-flash"
    assert meta["language"] == "mr"
    assert meta["classification_confidence"] == 0.91
    assert meta["policy_decision"] == "AUTO_ELIGIBLE"
    assert meta["execution_status"] == "POLICY_APPROVED"
    assert "timestamp" in meta


def test_langsmith_payload_pii_and_secret_sanitization():
    raw_payload = {
        "original_text": "My name is Ramesh Kulkarni, phone 9876543210, House No 42, email ramesh@example.com.",
        "citizen_session_id": "sess-secret-citizen",
        "chain_of_thought": "Internal model scratchpad",
        "checkpoint_encryption_key": "super-secret-key",
        "notes": "Citizen phone 9876543210 and Aadhaar 1234 5678 9012 near House No 42, email citizen@example.com.",
        "nested": {"api_key": "secret-token"},
    }
    clean = sanitize_payload_for_langsmith(raw_payload)
    assert clean["original_text"] == "[REDACTED_INTERNAL]"
    assert clean["citizen_session_id"] == "[REDACTED_INTERNAL]"
    assert clean["chain_of_thought"] == "[REDACTED_INTERNAL]"
    assert clean["checkpoint_encryption_key"] == "[REDACTED_INTERNAL]"
    assert clean["nested"]["api_key"] == "[REDACTED_SECRET]"
    assert "9876543210" not in clean["notes"]
    assert "citizen@example.com" not in clean["notes"]
    assert "1234 5678 9012" not in clean["notes"]
    assert "House No 42" not in clean["notes"]
    assert "[REDACTED_PHONE]" in clean["notes"]
    assert "[REDACTED_EMAIL]" in clean["notes"]
    assert "[REDACTED_ADDRESS]" in clean["notes"]


def test_end_to_end_traced_workflow_and_layer39_frontend_compatibility(layer310_env):
    client, TestingSession, mock_ls_client, _cfg = layer310_env

    # 1. Obtain citizen auth token exactly like Layer 3.9 frontend
    tok_resp = client.post(
        "/api/auth/token",
        json={"actor_type": "CITIZEN", "actor_id": "cit-310", "session_id": "sess-310"},
    )
    assert tok_resp.status_code == 200
    citizen_hdr = {"Authorization": f"Bearer {tok_resp.json()['access_token']}"}

    # 2. Start workflow with non-sensitive complaint containing PII -> trace runs with redacted inputs
    start_resp = client.post(
        "/api/intake/text",
        headers=citizen_hdr,
        json={
            "text": "My name is Amit Rao, phone 9876543210, email amit@example.com. Pipeline leakage on MG Road since 2026-12-09.",
            "language_hint": "en",
        },
    )
    assert start_resp.status_code == 200
    draft = start_resp.json()
    req_id = draft["request_id"]
    assert draft["langsmith_trace_url"] is not None
    assert "smith.langchain.com" in draft["langsmith_trace_url"]
    assert "ls-test-key-never-exposed" not in start_resp.text

    # Verify mocked LangSmith received sanitized root span + all LangGraph agent spans without PII on root payload
    root_runs = [r for r in mock_ls_client.created_runs if r.get("name") == "intake_start_workflow"]
    assert len(root_runs) == 1
    root_updates = [u for u in mock_ls_client.updated_runs if u.get("run_id") == root_runs[0]["id"]]
    assert len(root_updates) == 1
    run_names = {r.get("name") for r in mock_ls_client.created_runs}
    assert {
        "LangGraph",
        "language_understanding",
        "information_extraction",
        "clarification",
        "category_classification",
        "policy_validation",
        "confirmation_gate",
    }.issubset(run_names)
    traced_str = str(root_runs[0]) + str(root_updates[0])
    assert "9876543210" not in traced_str
    assert "amit@example.com" not in traced_str
    assert "Amit Rao" not in traced_str
    assert root_updates[0]["extra"]["metadata"]["policy_decision"] == "AUTO_ELIGIBLE"
    assert root_updates[0]["extra"]["metadata"]["classification_confidence"] == 0.93

    # Verify real Client factory attaches PII sanitizers for child LangGraph node spans as well
    real_style_client = create_sanitized_langsmith_client(_cfg)
    assert real_style_client is not None
    scrubbed_child = real_style_client._hide_inputs(
        {"original_text": "Amit Rao 9876543210", "notes": "Contact amit@example.com or 9876543210"}
    )
    assert scrubbed_child["original_text"] == "[REDACTED_INTERNAL]"
    assert "9876543210" not in str(scrubbed_child)
    assert "amit@example.com" not in str(scrubbed_child)
    anonymized_child = real_style_client._anonymizer({"notes": "Call 9876543210 or amit@example.com"})
    assert "9876543210" not in str(anonymized_child)
    assert "amit@example.com" not in str(anonymized_child)

    # 3. Verify IDOR / RBAC preserved on session retrieval
    other_tok = client.post(
        "/api/auth/token",
        json={"actor_type": "CITIZEN", "actor_id": "cit-other", "session_id": "sess-other"},
    ).json()["access_token"]
    assert (
        client.get(f"/api/intake/sessions/{req_id}", headers={"Authorization": f"Bearer {other_tok}"}).status_code
        == 403
    )

    # 4. Confirm submission -> verify Layer 3.9 IntakeConfirmResponse compatibility + trace URL
    confirm_resp = client.post(
        f"/api/intake/{req_id}/confirm",
        headers={**citizen_hdr, "Idempotency-Key": req_id},
        json={"confirmed": True, "language": "en", "draft": draft["draft"]},
    )
    assert confirm_resp.status_code == 200
    confirmed = confirm_resp.json()
    assert confirmed["category_id"] == "C003"
    assert confirmed["department_id"] == "D002"
    assert confirmed["status"] == "ASSIGNED"
    assert confirmed["langsmith_trace_url"] is not None
    assert len(confirmed["workflow_trace"]) >= 6

    with TestingSession() as db:
        assert db.query(Grievance).count() == 1
        sess = db.get(IntakeSession, req_id)
        assert sess is not None and sess.external_tracing_enabled is True


def test_sensitive_and_identity_hiding_cases_disable_langsmith_tracing(layer310_env):
    client, TestingSession, mock_ls_client, _cfg = layer310_env
    tok_resp = client.post(
        "/api/auth/token",
        json={"actor_type": "CITIZEN", "actor_id": "cit-sens-310", "session_id": "sess-sens-310"},
    )
    citizen_hdr = {"Authorization": f"Bearer {tok_resp.json()['access_token']}"}

    start_resp = client.post(
        "/api/intake/text",
        headers=citizen_hdr,
        json={
            "text": "Officer demanded bribe near Ward 3; please hide my identity and keep my name secret (9876543210).",
            "language_hint": "en",
        },
    )
    assert start_resp.status_code == 200
    data = start_resp.json()
    req_id = data["request_id"]
    assert data["policy"]["sensitive"] is True
    assert data["policy"]["identity_hiding"] is True
    assert data["langsmith_trace_url"] is None
    assert len(mock_ls_client.created_runs) == 0

    confirm_resp = client.post(
        f"/api/intake/{req_id}/confirm",
        headers=citizen_hdr,
        json={"confirmed": True, "language": "en", "draft": data["draft"]},
    )
    assert confirm_resp.status_code == 200
    assert confirm_resp.json()["status"] == "HUMAN_REVIEW"
    assert confirm_resp.json()["langsmith_trace_url"] is None
    assert len(mock_ls_client.created_runs) == 0

    with TestingSession() as db:
        sess = db.get(IntakeSession, req_id)
        assert sess is not None and sess.external_tracing_enabled is False


def test_langsmith_api_unavailable_does_not_fail_workflow(layer310_env):
    client, TestingSession, _mock_ls, cfg = layer310_env
    failing_client = _MockLangSmithClient(fail_create=True, fail_update=True)
    app.dependency_overrides[get_langsmith_trace_manager] = lambda: LangSmithTraceManager(
        app_settings=cfg,
        client_factory=lambda _cfg: failing_client,
    )

    tok_resp = client.post(
        "/api/auth/token",
        json={"actor_type": "CITIZEN", "actor_id": "cit-outage", "session_id": "sess-outage"},
    )
    citizen_hdr = {"Authorization": f"Bearer {tok_resp.json()['access_token']}"}

    # Include clarification flow + confirm while LangSmith API raises ConnectionError
    start_resp = client.post(
        "/api/intake/text",
        headers=citizen_hdr,
        json={"text": "Potholes on the road are bad.", "language_hint": "en"},
    )
    assert start_resp.status_code == 200
    draft = start_resp.json()
    assert draft["langsmith_trace_url"] is None

    clarify_resp = client.post(
        f"/api/intake/{draft['request_id']}/clarify",
        headers=citizen_hdr,
        json={"response_text": "Located at MG Road since 2026-12-09."},
    )
    assert clarify_resp.status_code == 200
    assert clarify_resp.json()["langsmith_trace_url"] is None

    confirm_resp = client.post(
        f"/api/intake/{draft['request_id']}/confirm",
        headers=citizen_hdr,
        json={"confirmed": True, "language": "en", "draft": clarify_resp.json()["draft"]},
    )
    assert confirm_resp.status_code == 200
    assert confirm_resp.json()["langsmith_trace_url"] is None
    with TestingSession() as db:
        assert db.query(Grievance).count() == 1
