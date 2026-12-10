import base64
import secrets
import sys
from pathlib import Path
from types import SimpleNamespace

import pytest
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph import END, START, StateGraph

PROJECT_ROOT = Path(__file__).resolve().parents[1]
BACKEND_DIR = PROJECT_ROOT / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.agents.intake_state import (  # noqa: E402
    IntakeState,
    build_initial_intake_state,
    sanitize_state_for_trace,
)
from app.agents.language_agent import (  # noqa: E402
    GeminiLanguageSchema,
    language_understanding_node,
    understand_complaint_language,
)
from app.core.config import Settings  # noqa: E402
from app.db.checkpointer import build_checkpoint_serializer  # noqa: E402
from app.services.llm_client import GeminiStructuredClient  # noqa: E402


class _FakeModels:
    def __init__(self, handler):
        self._handler = handler

    def generate_content(self, *, model, contents, config):
        return self._handler(model=model, contents=contents, config=config)


class _FakeGenAiClient:
    def __init__(self, handler):
        self.models = _FakeModels(handler)


def _mock_gemini_client(handler, *, api_key: str = "test-gemini-key") -> tuple[GeminiStructuredClient, Settings]:
    cfg = Settings(
        database_url="",
        gemini_api_key=api_key,
        gemini_model="gemini-2.5-flash",
        gemini_timeout_seconds=10.0,
    )
    client = GeminiStructuredClient(
        app_settings=cfg,
        client_factory=lambda _key, _timeout: _FakeGenAiClient(handler),
    )
    return client, cfg


def test_marathi_devanagari_meaning_and_original_preservation():
    captured = {}

    def _handler(*, model, contents, config):
        captured["contents"] = contents
        return SimpleNamespace(
            parsed=GeminiLanguageSchema(
                primary_language="mr",
                is_code_mixed=False,
                detected_languages=["mr"],
                normalised_english_text="Water supply has stopped for three days in our ward and urgent restoration is needed.",
                intent_summary="Report prolonged water supply disruption.",
                confidence=0.92,
            )
        )

    client, cfg = _mock_gemini_client(_handler)
    original = "आमच्या प्रभागात तीन दिवसांपासून पाणीपुरवठा बंद आहे, कृपया तातडीने दुरुस्ती करा."
    res = understand_complaint_language(
        original_text=original,
        language_hint="mr",
        app_settings=cfg,
        llm_client=client,
    )

    assert res.original_text == original
    assert res.detected_language == "mr"
    assert res.is_code_mixed is False
    assert res.detected_languages == ["mr"]
    assert res.language_fallback_used is False
    assert res.language_confidence == 0.92
    assert "Water supply has stopped" in res.normalised_text
    assert original in captured["contents"]


def test_hindi_devanagari_understanding_and_preservation():
    def _handler(*, model, contents, config):
        return SimpleNamespace(
            parsed=GeminiLanguageSchema(
                primary_language="hi",
                is_code_mixed=False,
                detected_languages=["hi"],
                normalised_english_text="Garbage has not been collected from the street for five days, creating sanitation risk.",
                intent_summary="Report uncollected municipal garbage.",
                confidence=0.91,
            )
        )

    client, cfg = _mock_gemini_client(_handler)
    original = "हमारे मुहल्ले में पांच दिनों से कूड़ा नहीं उठाया गया है जिससे बदबू फैल रही है।"
    res = understand_complaint_language(
        original_text=original,
        language_hint="hi",
        app_settings=cfg,
        llm_client=client,
    )

    assert res.original_text == original
    assert res.detected_language == "hi"
    assert res.is_code_mixed is False
    assert res.detected_languages == ["hi"]
    assert res.language_fallback_used is False
    assert "Garbage" in res.normalised_text


def test_english_input_understanding_and_missing_key_safe_handling():
    original = "I am facing severe drainage overflow near Station Road since yesterday morning."
    cfg = Settings(database_url="", gemini_api_key="")
    res = understand_complaint_language(
        original_text=original,
        language_hint="en",
        app_settings=cfg,
    )

    assert res.original_text == original
    assert res.detected_language == "en"
    assert res.is_code_mixed is False
    assert res.detected_languages == ["en"]
    assert res.normalised_text == original
    assert res.language_fallback_used is True
    assert res.error_code == "GEMINI_KEY_MISSING_FALLBACK"
    assert res.language_confidence >= 0.80


def test_marathi_english_and_hindi_english_code_mixed_handling():
    cfg = Settings(database_url="", gemini_api_key="")

    mr_en = "आमच्या area मध्ये water supply 3 days पासून बंद आहे."
    res_mr = understand_complaint_language(original_text=mr_en, language_hint="mr", app_settings=cfg)
    assert res_mr.original_text == mr_en
    assert res_mr.detected_language == "mr"
    assert res_mr.is_code_mixed is True
    assert res_mr.detected_languages == ["mr", "en"]
    assert res_mr.language_fallback_used is True
    assert res_mr.normalization_complete is False
    assert res_mr.language_confidence < 0.75

    hi_en = "हमारे sector में street light 2 days से खराब है."
    res_hi = understand_complaint_language(original_text=hi_en, language_hint="hi", app_settings=cfg)
    assert res_hi.original_text == hi_en
    assert res_hi.detected_language == "hi"
    assert res_hi.is_code_mixed is True
    assert res_hi.detected_languages == ["hi", "en"]
    assert res_hi.language_fallback_used is True
    assert res_hi.normalization_complete is False
    assert res_hi.language_confidence < 0.75


def test_romanized_marathi_and_romanized_hindi_understanding():
    cfg = Settings(database_url="", gemini_api_key="")

    rom_mr = "Amchya prabhag gallit rasta khadde aahe ani paani nahi."
    res_mr = understand_complaint_language(original_text=rom_mr, language_hint="en", app_settings=cfg)
    assert res_mr.original_text == rom_mr
    assert res_mr.detected_language == "mr"
    assert "road" in res_mr.normalised_text
    assert "potholes" in res_mr.normalised_text
    assert res_mr.language_confidence < 0.75

    rom_hi = "Hamare mohalle me sadak gaddhe hai aur bijli nahi."
    res_hi = understand_complaint_language(original_text=rom_hi, language_hint="en", app_settings=cfg)
    assert res_hi.original_text == rom_hi
    assert res_hi.detected_language == "hi"
    assert "road" in res_hi.normalised_text
    assert "electricity" in res_hi.normalised_text
    assert res_hi.language_confidence < 0.75


def test_empty_input_raises_validation_error():
    cfg = Settings(database_url="", gemini_api_key="")
    with pytest.raises(ValueError, match="cannot be empty"):
        understand_complaint_language(original_text="   \n\t ", language_hint="en", app_settings=cfg)


def test_gemini_timeout_api_failure_and_malformed_response_fallback():
    def _timeout_handler(*, model, contents, config):
        raise TimeoutError("Gemini request timed out")

    client_timeout, cfg = _mock_gemini_client(_timeout_handler)
    mr_text = "आमच्या प्रभाग भागात रस्ता खराब आहे."
    res_timeout = understand_complaint_language(
        original_text=mr_text, language_hint="mr", app_settings=cfg, llm_client=client_timeout
    )
    assert res_timeout.original_text == mr_text
    assert res_timeout.language_fallback_used is True
    assert res_timeout.error_code == "GEMINI_INVOCATION_FALLBACK"
    assert res_timeout.language_confidence < 0.75
    assert res_timeout.normalization_complete is False

    def _malformed_handler(*, model, contents, config):
        return SimpleNamespace(parsed=None, text="{invalid-json")

    client_bad, cfg2 = _mock_gemini_client(_malformed_handler)
    hi_text = "हमारे मोहल्ले में सीवर बंद है।"
    res_bad = understand_complaint_language(
        original_text=hi_text, language_hint="hi", app_settings=cfg2, llm_client=client_bad
    )
    assert res_bad.original_text == hi_text
    assert res_bad.language_fallback_used is True
    assert res_bad.error_code == "GEMINI_MALFORMED_FALLBACK"
    assert res_bad.language_confidence < 0.75
    assert res_bad.normalization_complete is False


def test_fallback_never_fabricates_locations_dates_or_unknown_phrases():
    cfg = Settings(database_url="", gemini_api_key="")
    minimal_mr = "येथे झिरोझोन ट्रान्सफॉर्मर जुना झाला आहे."
    res = understand_complaint_language(original_text=minimal_mr, language_hint="mr", app_settings=cfg)

    # Unknown words preserved honestly; no fabricated dates/talukas invented
    assert res.original_text == minimal_mr
    assert "झिरोझोन" in res.normalised_text
    assert "Partial normalization" in res.normalised_text
    assert "Pune" not in res.normalised_text
    assert "Haveli" not in res.normalised_text
    assert "2026" not in res.normalised_text
    assert res.language_confidence <= 0.55


def test_pii_masked_before_sending_to_gemini():
    sent_prompts = []

    def _handler(*, model, contents, config):
        sent_prompts.append(contents)
        return SimpleNamespace(
            parsed=GeminiLanguageSchema(
                primary_language="hi",
                is_code_mixed=False,
                detected_languages=["hi"],
                normalised_english_text="Water pipe leakage reported at [REDACTED_PHONE].",
                intent_summary="Report water pipe leakage.",
                confidence=0.89,
            )
        )

    client, cfg = _mock_gemini_client(_handler)
    raw = "मेरा नाम रमेश शर्मा, फोन 9876543210, email ramesh@example.com, आधार 1234 5678 9012 पानी की सप्लाई बंद है।"
    res = understand_complaint_language(
        original_text=raw,
        language_hint="hi",
        app_settings=cfg,
        llm_client=client,
    )

    assert len(sent_prompts) == 1
    prompt_sent = sent_prompts[0]
    assert "9876543210" not in prompt_sent
    assert "ramesh@example.com" not in prompt_sent
    assert "1234 5678 9012" not in prompt_sent
    assert "रमेश शर्मा" not in prompt_sent
    assert "[REDACTED_PHONE]" in prompt_sent
    assert "[REDACTED_EMAIL]" in prompt_sent
    assert "[REDACTED_ID]" in prompt_sent
    assert "[REDACTED_NAME]" in prompt_sent
    # Local original complaint must stay untouched
    assert res.original_text == raw


def test_sensitive_and_identity_hiding_cases_never_call_gemini():
    called = False

    def _handler(*, model, contents, config):
        nonlocal called
        called = True
        raise AssertionError("Gemini must never be invoked for sensitive/identity-hiding cases.")

    client, cfg = _mock_gemini_client(_handler)
    protected_complaint = "अधिकारी लाच मागत आहेत, कृपया माझे नाव गुप्त ठेवा (9876543210)."

    res = understand_complaint_language(
        original_text=protected_complaint,
        language_hint="mr",
        app_settings=cfg,
        llm_client=client,
    )

    assert called is False
    assert res.protected_local_only is True
    assert res.sensitive is True
    assert res.identity_hiding is True
    assert res.language_fallback_used is True
    assert res.error_code == "PROTECTED_LOCAL_FALLBACK"
    assert res.original_text == protected_complaint
    assert res.redacted_preview == "[REDACTED_PROTECTED_CASE]"


def test_langgraph_intakestate_and_encrypted_checkpointer_compatibility():
    key_b64 = base64.urlsafe_b64encode(secrets.token_bytes(32)).decode("ascii")
    saver = InMemorySaver(
        serde=build_checkpoint_serializer(Settings(checkpoint_encryption_key=key_b64), require_encryption=True)
    )

    builder = StateGraph(IntakeState)
    builder.add_node("language_understanding", language_understanding_node)
    builder.add_edge(START, "language_understanding")
    builder.add_edge("language_understanding", END)
    graph = builder.compile(checkpointer=saver)

    initial_state = build_initial_intake_state(
        request_id="req-33-test",
        citizen_session_id="sess-33",
        owner_actor_id="cit-33",
        intake_mode="text",
        language_hint="mr",
        original_text="आमच्या area मध्ये water supply बंद आहे.",
        external_tracing_enabled=False,
    )

    def _handler(*, model, contents, config):
        return SimpleNamespace(
            parsed=GeminiLanguageSchema(
                primary_language="mr",
                is_code_mixed=True,
                detected_languages=["mr", "en"],
                normalised_english_text="Water supply in our area has stopped.",
                intent_summary="Report water supply outage in residential area.",
                confidence=0.90,
            )
        )

    client, cfg = _mock_gemini_client(_handler)
    thread_cfg = {
        "configurable": {
            "thread_id": "req-33-test",
            "llm_client": client,
            "app_settings": cfg,
        }
    }
    out = graph.invoke(initial_state, thread_cfg)

    assert out["original_text"] == "आमच्या area मध्ये water supply बंद आहे."
    assert out["detected_language"] == "mr"
    assert out["is_code_mixed"] is True
    assert out["detected_languages"] == ["mr", "en"]
    assert out["language_confidence"] == 0.90
    assert out["language_fallback_used"] is False
    assert out["status"] == "LANGUAGE_UNDERSTOOD"
    assert len(out["workflow_trace"]) == 1
    assert out["workflow_trace"][0]["node_name"] == "intake"

    snapshot = graph.get_state({"configurable": {"thread_id": "req-33-test"}})
    assert snapshot.values["normalised_text"] == "Water supply in our area has stopped."

    sanitized = sanitize_state_for_trace(snapshot.values)
    assert sanitized["is_code_mixed"] is True
    assert sanitized["detected_languages"] == ["mr", "en"]
    assert sanitized["language_confidence"] == 0.90
