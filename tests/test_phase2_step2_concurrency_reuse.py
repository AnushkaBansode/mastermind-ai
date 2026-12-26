from __future__ import annotations

import asyncio
import base64
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import secrets
import sys
import threading
import time
from types import SimpleNamespace

import httpx
from fastapi.testclient import TestClient
from langgraph.checkpoint.memory import InMemorySaver
import pytest
from sqlalchemy.orm import sessionmaker

PROJECT_ROOT = Path(__file__).resolve().parents[1]
BACKEND_DIR = PROJECT_ROOT / "backend"
SCRIPTS_DIR = PROJECT_ROOT / "scripts"
for path_str in (str(BACKEND_DIR), str(SCRIPTS_DIR)):
    if path_str not in sys.path:
        sys.path.insert(0, path_str)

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
from app.db.session import build_engine, get_db  # noqa: E402
from app.main import create_application  # noqa: E402
from app.services.langsmith_service import LangSmithTraceManager  # noqa: E402
from app.services.llm_client import (  # noqa: E402
    GeminiInvocationError,
    GeminiStructuredClient,
    GeminiTranscriptionSchema,
    GeminiUnavailableError,
    clear_gemini_client_cache,
)
from app.services.rag_service import (  # noqa: E402
    check_rag_store_readiness,
    clear_rag_cache,
    retrieve_historical_precedents,
)
from import_data import import_data  # noqa: E402


class _IsolatedCheckpointerManager:
    def __init__(self, key_b64: str) -> None:
        self._saver = InMemorySaver(
            serde=build_checkpoint_serializer(
                Settings(_env_file=None, checkpoint_encryption_key=key_b64),
                require_encryption=True,
            )
        )

    def get_checkpointer(self):
        return self._saver

    def shutdown(self) -> None:
        return None


@pytest.fixture()
def isolated_concurrency_app(tmp_path: Path):
    db_file = tmp_path / "phase2_step2.db"
    db_url = f"sqlite:///{db_file.as_posix()}"
    import_data(raw_dir=DEFAULT_RAW_DIR, database_url=db_url)
    engine = build_engine(database_url=db_url)
    Base.metadata.create_all(bind=engine)
    TestingSession = sessionmaker(bind=engine, autoflush=False, autocommit=False, future=True)

    key_b64 = base64.urlsafe_b64encode(secrets.token_bytes(32)).decode("ascii")
    test_settings = Settings(
        _env_file=None,
        app_env="development",
        database_url="",
        gemini_api_key="",
        auth_secret_key="phase2-step2-test-secret-key",
        checkpoint_encryption_key=key_b64,
        sla_sweep_enabled=False,
        rate_limit_enabled=False,
    )
    local_app = create_application(test_settings, db_engine=engine)
    mgr = _IsolatedCheckpointerManager(key_b64)
    ls_mgr = LangSmithTraceManager(app_settings=test_settings)

    def _override_get_db():
        db = TestingSession()
        try:
            yield db
        finally:
            db.close()

    local_app.dependency_overrides[get_db] = _override_get_db
    local_app.dependency_overrides[get_checkpoint_manager] = lambda: mgr
    local_app.dependency_overrides[get_intake_settings] = lambda: test_settings
    local_app.dependency_overrides[get_langsmith_trace_manager] = lambda: ls_mgr
    local_app.dependency_overrides[get_intake_llm_client] = lambda: None
    local_app.state.settings = test_settings
    local_app.state.checkpoint_manager = mgr

    yield local_app, test_settings, key_b64
    local_app.dependency_overrides.clear()
    engine.dispose()


def test_voice_endpoint_runs_off_event_loop_and_keeps_health_responsive(
    isolated_concurrency_app,
    monkeypatch: pytest.MonkeyPatch,
):
    """Task A: Voice STT & intake workflow run in worker threadpool without blocking health probes."""
    local_app, test_settings, _key_b64 = isolated_concurrency_app
    token = create_access_token(
        actor_type="CITIZEN",
        actor_id="cit-p2s2-voice",
        session_id="sess-p2s2-voice",
        auth_secret=test_settings.auth_secret_key,
    )
    cit_hdr = {"Authorization": f"Bearer {token}"}

    loop_thread_id: int | None = None
    stt_thread_ids: list[int] = []
    workflow_thread_ids: list[int] = []

    class _SlowFakeModels:
        def generate_content(self, **kwargs):
            stt_thread_ids.append(threading.get_ident())
            if isinstance(kwargs.get("contents"), list):
                time.sleep(0.8)
                return SimpleNamespace(
                    parsed=GeminiTranscriptionSchema(
                        transcript="Water pipeline leakage near Vazirabad since yesterday.",
                        detected_language="en",
                        confidence=0.94,
                    )
                )
            schema = kwargs["config"].response_schema
            if schema.__name__ == "LanguageUnderstandingOutput":
                return SimpleNamespace(
                    parsed=schema(
                        detected_language="en",
                        is_code_mixed=False,
                        detected_languages=["en"],
                        normalised_text="Water pipeline leakage near Vazirabad since yesterday.",
                        intent_summary="Report water pipeline leakage",
                        confidence=0.94,
                    )
                )
            raise RuntimeError("fallback to deterministic extraction/classification")

    slow_client = GeminiStructuredClient(
        app_settings=Settings(
            _env_file=None,
            gemini_api_key="fake-voice-test-key",
            checkpoint_encryption_key=test_settings.checkpoint_encryption_key,
        ),
        client_factory=lambda _k, _t: SimpleNamespace(models=_SlowFakeModels()),
    )
    local_app.dependency_overrides[get_intake_llm_client] = lambda: slow_client

    import app.api.intake_routes as intake_routes_mod
    from app.services.rag_service import initialize_rag_store
    from app.services.sla_service import initialize_sla_model

    # Warm RAG & SLA caches (as FastAPI lifespan does on startup) before measuring probe latency
    initialize_rag_store(test_settings)
    initialize_sla_model(test_settings.sla_model_path)

    orig_run_workflow = intake_routes_mod._run_intake_workflow

    def _spy_run_workflow(**kwargs):
        workflow_thread_ids.append(threading.get_ident())
        return orig_run_workflow(**kwargs)

    monkeypatch.setattr(intake_routes_mod, "_run_intake_workflow", _spy_run_workflow)

    async def _run_concurrent_probes():
        nonlocal loop_thread_id
        loop_thread_id = threading.get_ident()
        transport = httpx.ASGITransport(app=local_app)
        async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
            voice_task = asyncio.create_task(
                client.post(
                    "/api/intake/voice",
                    headers=cit_hdr,
                    files={"audio_file": ("voice.webm", b"OggS-test-audio-bytes", "audio/webm")},
                    data={"language_hint": "en", "allow_external_transcription": "true"},
                )
            )
            await asyncio.sleep(0.05)
            t0 = time.perf_counter()
            health_resp = await client.get("/api/health")
            ready_resp = await client.get("/api/health/ready")
            probes_finished_at = time.perf_counter()
            probe_elapsed = probes_finished_at - t0
            voice_resp = await voice_task
            voice_finished_at = time.perf_counter()
            return health_resp, ready_resp, probe_elapsed, probes_finished_at, voice_finished_at, voice_resp

    health_resp, ready_resp, probe_elapsed, probes_finished_at, voice_finished_at, voice_resp = asyncio.run(
        _run_concurrent_probes()
    )

    assert health_resp.status_code == 200
    assert ready_resp.status_code == 200
    assert probes_finished_at < voice_finished_at
    assert probe_elapsed < 0.4, f"Event loop blocked while voice ran ({probe_elapsed:.3f}s)"
    assert voice_resp.status_code == 200
    voice_data = voice_resp.json()
    assert voice_data["requires_confirmation"] is True
    assert "Water pipeline leakage" in voice_data["transcript"]
    assert loop_thread_id is not None
    assert len(workflow_thread_ids) == 1
    assert workflow_thread_ids[0] != loop_thread_id
    assert len(stt_thread_ids) >= 1
    assert set(stt_thread_ids) == {workflow_thread_ids[0]}

    # Validation & privacy guard regression checks remain intact
    with TestClient(local_app) as sync_client:
        bad_mime = sync_client.post(
            "/api/intake/voice",
            headers=cit_hdr,
            files={"audio_file": ("notes.txt", b"hello", "text/plain")},
        )
        assert bad_mime.status_code == 415

        sens_blocked = sync_client.post(
            "/api/intake/voice",
            headers=cit_hdr,
            files={"audio_file": ("voice.wav", b"RIFF-test", "audio/wav")},
            data={"sensitive_hint": "true"},
        )
        assert sens_blocked.status_code == 503


def test_compiled_langgraph_is_cached_thread_safely_and_handles_init_failure(
    isolated_concurrency_app,
    monkeypatch: pytest.MonkeyPatch,
):
    """Task B: Compiled LangGraph is built once per checkpointer across concurrent requests and errors are not cached."""
    local_app, test_settings, key_b64 = isolated_concurrency_app
    import app.api.intake_routes as intake_routes_mod

    compile_calls: list[object] = []
    real_build = intake_routes_mod.build_intake_graph

    def _spy_build(checkpointer):
        compile_calls.append(checkpointer)
        # Small delay makes any concurrent race on cold start visible
        time.sleep(0.02)
        return real_build(checkpointer)

    monkeypatch.setattr(intake_routes_mod, "build_intake_graph", _spy_build)

    token = create_access_token(
        actor_type="CITIZEN",
        actor_id="cit-p2s2-graph",
        session_id="sess-p2s2-graph",
        auth_secret=test_settings.auth_secret_key,
    )
    cit_hdr = {"Authorization": f"Bearer {token}"}

    with TestClient(local_app) as client:
        def _submit_one(idx: int):
            return client.post(
                "/api/intake/text",
                headers=cit_hdr,
                json={"text": f"Streetlight out near Station Road pole {idx}", "language_hint": "en"},
            )

        with ThreadPoolExecutor(max_workers=6) as pool:
            responses = list(pool.map(_submit_one, range(6)))

        assert all(r.status_code == 200 for r in responses)
        assert len(compile_calls) == 1

        # Swapping active checkpointer recompiles cleanly for the new checkpointer once
        alt_mgr = _IsolatedCheckpointerManager(key_b64)
        local_app.dependency_overrides[get_checkpoint_manager] = lambda: alt_mgr
        r_alt = _submit_one(99)
        assert r_alt.status_code == 200
        assert len(compile_calls) == 2

    # Initialization failure must propagate and must NOT cache a broken graph
    local_app.state._cached_intake_graph = None
    failing_mgr = _IsolatedCheckpointerManager(key_b64)
    local_app.dependency_overrides[get_checkpoint_manager] = lambda: failing_mgr

    attempt = 0

    def _flaky_build(checkpointer):
        nonlocal attempt
        attempt += 1
        if attempt == 1:
            raise RuntimeError("simulated graph compile failure")
        return real_build(checkpointer)

    monkeypatch.setattr(intake_routes_mod, "build_intake_graph", _flaky_build)
    with TestClient(local_app, raise_server_exceptions=False) as client:
        first_fail = client.post(
            "/api/intake/text",
            headers=cit_hdr,
            json={"text": "Water supply interrupted since yesterday.", "language_hint": "en"},
        )
        assert first_fail.status_code == 500
        second_recover = client.post(
            "/api/intake/text",
            headers=cit_hdr,
            json={"text": "Water supply interrupted since yesterday.", "language_hint": "en"},
        )
        assert second_recover.status_code == 200
        assert attempt == 2


def test_gemini_client_reused_concurrently_and_handles_missing_or_failing_init(
    monkeypatch: pytest.MonkeyPatch,
):
    """Task C: genai.Client is constructed once per (key, timeout), reused across threads, and errors stay safe."""
    clear_gemini_client_cache()
    created_clients: list[dict[str, object]] = []

    class _MockGenAiClient:
        def __init__(self, *, api_key: str, http_options):
            time.sleep(0.02)
            created_clients.append({"api_key": api_key, "http_options": http_options})
            self.models = SimpleNamespace(
                generate_content=lambda **_kw: SimpleNamespace(
                    parsed=GeminiTranscriptionSchema(
                        transcript="Road repair required",
                        detected_language="en",
                        confidence=0.9,
                    )
                )
            )

    monkeypatch.setattr("app.services.llm_client.genai.Client", _MockGenAiClient)

    secret_key = "AIzaTestNeverExposeKey12345"
    cfg = Settings(_env_file=None, gemini_api_key=secret_key, gemini_timeout_seconds=12.0)

    def _call_from_new_wrapper(_idx: int):
        wrapper = GeminiStructuredClient(app_settings=cfg)
        return wrapper.generate_structured(
            system_instruction="Return JSON",
            prompt="Drainage overflow",
            response_schema=GeminiTranscriptionSchema,
        )

    with ThreadPoolExecutor(max_workers=6) as pool:
        results = list(pool.map(_call_from_new_wrapper, range(6)))

    assert all(r.transcript == "Road repair required" for r in results)
    assert len(created_clients) == 1

    # Also reused for audio transcription on another wrapper instance
    audio_out = GeminiStructuredClient(app_settings=cfg).transcribe_audio(
        audio_bytes=b"RIFF-audio",
        mime_type="audio/wav",
        language_hint="en",
    )
    assert audio_out.transcript == "Road repair required"
    assert len(created_clients) == 1

    # Missing API key raises GeminiUnavailableError cleanly
    no_key_cfg = Settings(_env_file=None, gemini_api_key="")
    with pytest.raises(GeminiUnavailableError):
        GeminiStructuredClient(app_settings=no_key_cfg).generate_structured(
            system_instruction="Return JSON",
            prompt="test",
            response_schema=GeminiTranscriptionSchema,
        )

    # Client construction failure raises GeminiInvocationError without leaking key or caching failure
    clear_gemini_client_cache()

    def _boom_client(*_args, **_kwargs):
        raise RuntimeError(f"Connection failed for {secret_key}")

    monkeypatch.setattr("app.services.llm_client.genai.Client", _boom_client)
    with pytest.raises(GeminiInvocationError) as init_exc:
        GeminiStructuredClient(app_settings=cfg).generate_structured(
            system_instruction="Return JSON",
            prompt="test",
            response_schema=GeminiTranscriptionSchema,
        )
    assert secret_key not in str(init_exc.value)
    clear_gemini_client_cache()


def test_chromadb_persistent_client_reused_concurrently_without_altering_rag(
    monkeypatch: pytest.MonkeyPatch,
):
    """Task D: ChromaDB PersistentClient is constructed once per store and reused across readiness & concurrent queries."""
    clear_rag_cache()
    real_chroma_dir = PROJECT_ROOT / "data" / "chroma"
    assert (real_chroma_dir / "chroma.sqlite3").exists()

    import app.services.rag_service as rag_mod

    client_inits: list[str] = []
    real_persistent_client = rag_mod.chromadb.PersistentClient

    def _spy_persistent_client(path: str, *args, **kwargs):
        client_inits.append(str(path))
        return real_persistent_client(path=path, *args, **kwargs)

    monkeypatch.setattr(rag_mod.chromadb, "PersistentClient", _spy_persistent_client)

    diag = check_rag_store_readiness(real_chroma_dir)
    assert diag["status"] == "ready"
    assert diag["indexed_vectors"] == 800
    assert len(client_inits) == 1

    def _query_one(_idx: int):
        return retrieve_historical_precedents(
            query_text="Water pipeline leakage disrupting ward supply",
            top_k=3,
            redact_for_citizen=True,
            persist_directory=real_chroma_dir,
        )

    with ThreadPoolExecutor(max_workers=6) as pool:
        batches = list(pool.map(_query_one, range(8)))

    assert all(len(hits) == 3 for hits in batches)
    assert all(h.advisory_only and 0.0 <= h.similarity_score <= 1.0 for hits in batches for h in hits)
    assert len(client_inits) == 1

    # Missing directory still degrades safely without poisoning cache
    missing_diag = check_rag_store_readiness(real_chroma_dir.parent / "nonexistent_chroma_dir")
    assert missing_diag["status"] == "degraded"
    assert missing_diag["reason"] == "missing_chroma_directory"
    clear_rag_cache()
