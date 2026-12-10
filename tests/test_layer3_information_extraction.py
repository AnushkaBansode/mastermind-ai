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

from app.agents.extraction_agent import (  # noqa: E402
    GeminiExtractionSchema,
    extract_grievance_information,
    information_extraction_node,
)
from app.agents.intake_state import (  # noqa: E402
    IntakeState,
    build_initial_intake_state,
    sanitize_state_for_trace,
)
from app.agents.language_agent import (  # noqa: E402
    GeminiLanguageSchema,
    language_understanding_node,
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


def test_english_complaint_extraction_with_structured_llm():
    def _handler(*, model, contents, config):
        return SimpleNamespace(
            parsed=GeminiExtractionSchema(
                grievance_description="Main water pipeline burst on Station Road affecting 50 households.",
                issue_type="water_pipe_burst",
                location="Station Road",
                affected_area="Station Road residential lane",
                incident_date="2026-12-09",
                incident_time="8:30 AM",
                department_hint="Water Supply",
                urgency="high",
                people_affected="50 households",
                available_evidence=["photograph attached"],
                missing_information=[],
                extraction_confidence=0.93,
            )
        )

    client, cfg = _mock_gemini_client(_handler)
    original = (
        "Main water pipeline burst near Station Road on 2026-12-09 at 8:30 AM, "
        "affecting 50 households. Photo attached."
    )
    res = extract_grievance_information(
        original_text=original,
        normalised_text=original,
        detected_language="en",
        language_hint="en",
        app_settings=cfg,
        llm_client=client,
    )

    assert res.original_text == original
    assert res.grievance_description == "Main water pipeline burst on Station Road affecting 50 households."
    assert res.issue_type == "water_pipe_burst"
    assert res.location == "Station Road"
    assert res.affected_area == "Station Road residential lane"
    assert res.incident_date == "2026-12-09"
    assert res.incident_time == "8:30 AM"
    assert res.department_hint == "Water Supply"
    assert res.urgency == "high"
    assert res.people_affected == "50 households"
    assert res.available_evidence == ["photograph attached"]
    assert res.missing_information == []
    assert res.extraction_confidence == 0.93
    assert res.extraction_fallback_used is False


def test_marathi_complaint_extraction():
    def _handler(*, model, contents, config):
        return SimpleNamespace(
            parsed=GeminiExtractionSchema(
                grievance_description="Water supply has been stopped in Ward 4 since yesterday morning.",
                issue_type="water_supply_disruption",
                location="Ward 4",
                affected_area="Ward 4",
                incident_date="since yesterday",
                incident_time="morning",
                department_hint="Water Supply",
                urgency="high",
                people_affected=None,
                available_evidence=[],
                missing_information=["people_affected", "available_evidence"],
                extraction_confidence=0.89,
            )
        )

    client, cfg = _mock_gemini_client(_handler)
    original = "प्रभाग 4 मध्ये काल सकाळी पासून पाणीपुरवठा बंद आहे, कृपया तातडीने दुरुस्ती करा."
    res = extract_grievance_information(
        original_text=original,
        normalised_text="Water supply in Ward 4 has been stopped since yesterday morning; urgent repair requested.",
        detected_language="mr",
        language_hint="mr",
        app_settings=cfg,
        llm_client=client,
    )

    assert res.original_text == original
    assert res.issue_type == "water_supply_disruption"
    assert res.location == "Ward 4"
    assert res.incident_date == "since yesterday"
    assert res.incident_time == "morning"
    assert res.department_hint == "Water Supply"
    assert res.urgency == "high"
    assert res.people_affected is None
    assert "people_affected" in res.missing_information
    assert "available_evidence" in res.missing_information


def test_hindi_complaint_extraction():
    cfg = Settings(database_url="", gemini_api_key="")
    original = "हमारे सेक्टर 7 में पांच दिनों से कूड़ा नहीं उठाया गया है और पूरा मोहल्ला परेशान है।"
    res = extract_grievance_information(
        original_text=original,
        normalised_text="",
        detected_language="hi",
        language_hint="hi",
        app_settings=cfg,
    )

    assert res.original_text == original
    assert res.extraction_fallback_used is True
    assert res.issue_type == "sanitation_garbage"
    assert res.department_hint == "Sanitation & Solid Waste"
    assert res.incident_date is not None
    assert res.people_affected is not None
    assert res.incident_time is None
    assert "incident_time" in res.missing_information


def test_code_mixed_and_romanized_complaint_extraction():
    cfg = Settings(database_url="", gemini_api_key="")

    code_mixed = "Amchya Sector 12 madhe street light 2 days pasun band aahe ani night la khup andhar aahe."
    res_cm = extract_grievance_information(
        original_text=code_mixed,
        normalised_text="Street lights in Sector 12 have been non-functional for 2 days causing darkness at night.",
        detected_language="mr",
        language_hint="mr",
        app_settings=cfg,
    )

    assert res_cm.original_text == code_mixed
    assert res_cm.issue_type == "electricity_or_streetlight"
    assert res_cm.location is not None and "Sector 12" in res_cm.location
    assert res_cm.incident_date is not None
    assert res_cm.incident_time is not None
    assert res_cm.department_hint == "Electricity / Street Lighting"
    assert res_cm.people_affected is None


def test_missing_information_returns_null_and_never_invents_fields():
    cfg = Settings(database_url="", gemini_api_key="")
    vague = "Road has huge potholes."
    res = extract_grievance_information(
        original_text=vague,
        normalised_text=vague,
        detected_language="en",
        language_hint="en",
        app_settings=cfg,
    )

    assert res.original_text == vague
    assert res.issue_type == "road_damage_potholes"
    assert res.location is None
    assert res.affected_area is None
    assert res.incident_date is None
    assert res.incident_time is None
    assert res.people_affected is None
    assert res.available_evidence == []
    assert set(
        ["location", "affected_area", "incident_date", "incident_time", "people_affected", "available_evidence"]
    ).issubset(set(res.missing_information))
    assert res.broad_location_taluka == ""
    assert res.broad_location_locality == ""


def test_invalid_structured_output_and_placeholder_normalization():
    # Case 1: Placeholder strings ("N/A", "unknown") become None cleanly
    validated = GeminiExtractionSchema(
        grievance_description="Drainage blocked on MG Road",
        issue_type="drainage_blocked",
        location="MG Road",
        affected_area="N/A",
        incident_date="unknown",
        incident_time="not specified",
        department_hint="Drainage",
        urgency="medium",
        people_affected=25,  # type: ignore[arg-type]
        available_evidence=["", "null", "photo"],
        missing_information=[],
        extraction_confidence=0.84,
    )
    assert validated.affected_area is None
    assert validated.incident_date is None
    assert validated.incident_time is None
    assert validated.people_affected == "25"
    assert validated.available_evidence == ["photo"]

    # Case 2: Malformed JSON / wrong field types from Gemini triggers safe fallback
    def _malformed_handler(*, model, contents, config):
        return SimpleNamespace(parsed=None, text='{"grievance_description": "", "extraction_confidence": "bad"}')

    client_bad, cfg = _mock_gemini_client(_malformed_handler)
    original = "Garbage is piling up near Market Road since yesterday."
    res = extract_grievance_information(
        original_text=original,
        normalised_text=original,
        detected_language="en",
        language_hint="en",
        app_settings=cfg,
        llm_client=client_bad,
    )
    assert res.original_text == original
    assert res.extraction_fallback_used is True
    assert res.error_code == "EXTRACTION_MALFORMED_FALLBACK"
    assert res.issue_type == "sanitation_garbage"
    assert res.location is not None and "Market Road" in res.location

    # Case 3: Empty grievance_description in parsed schema triggers invalid output fallback
    def _empty_desc_handler(*, model, contents, config):
        return SimpleNamespace(
            parsed=GeminiExtractionSchema(
                grievance_description="   ",
                extraction_confidence=0.90,
            )
        )

    client_empty, cfg2 = _mock_gemini_client(_empty_desc_handler)
    res2 = extract_grievance_information(
        original_text=original,
        normalised_text=original,
        detected_language="en",
        language_hint="en",
        app_settings=cfg2,
        llm_client=client_empty,
    )
    assert res2.extraction_fallback_used is True
    assert res2.error_code == "EXTRACTION_INVALID_OUTPUT_FALLBACK"
    assert res2.grievance_description is not None


def test_sensitive_complaint_privacy_and_pii_masking_before_gemini():
    # 1. Sensitive/identity-hiding case must never call Gemini
    called = False

    def _fail_if_called(*, model, contents, config):
        nonlocal called
        called = True
        raise AssertionError("Gemini must never be invoked for sensitive complaints.")

    client_sensitive, cfg_sensitive = _mock_gemini_client(_fail_if_called)
    sensitive_text = (
        "Inspector asked for bribe in Ward 2 yesterday. "
        "Please hide my identity; phone 9876543210, email whistleblower@example.com."
    )
    res_sens = extract_grievance_information(
        original_text=sensitive_text,
        normalised_text=sensitive_text,
        detected_language="en",
        language_hint="en",
        app_settings=cfg_sensitive,
        llm_client=client_sensitive,
    )
    assert called is False
    assert res_sens.protected_local_only is True
    assert res_sens.sensitive is True
    assert res_sens.identity_hiding is True
    assert res_sens.error_code == "PROTECTED_LOCAL_EXTRACTION"
    assert res_sens.redacted_preview == "[REDACTED_PROTECTED_CASE]"
    assert res_sens.broad_location_locality == "Protected (Identity Masked)"
    assert res_sens.original_text == sensitive_text

    # 2. Non-sensitive complaint with PII masks direct identifiers before sending to Gemini
    sent_prompts = []

    def _capture_handler(*, model, contents, config):
        sent_prompts.append(contents)
        return SimpleNamespace(
            parsed=GeminiExtractionSchema(
                grievance_description="Streetlight is broken near Market Road since yesterday.",
                issue_type="electricity_or_streetlight",
                location="Market Road",
                affected_area="Market Road",
                incident_date="since yesterday",
                incident_time=None,
                department_hint="Electricity / Street Lighting",
                urgency="medium",
                people_affected=None,
                available_evidence=[],
                missing_information=["incident_time", "people_affected", "available_evidence"],
                extraction_confidence=0.88,
            )
        )

    client_pii, cfg_pii = _mock_gemini_client(_capture_handler)
    raw_pii = (
        "My name is Amit Kulkarni, phone 9876543210, email amit@example.com. "
        "Streetlight near Market Road is broken since yesterday."
    )
    res_pii = extract_grievance_information(
        original_text=raw_pii,
        normalised_text=raw_pii,
        detected_language="en",
        language_hint="en",
        app_settings=cfg_pii,
        llm_client=client_pii,
    )
    assert len(sent_prompts) == 1
    assert "9876543210" not in sent_prompts[0]
    assert "amit@example.com" not in sent_prompts[0]
    assert "Amit Kulkarni" not in sent_prompts[0]
    assert "[REDACTED_PHONE]" in sent_prompts[0]
    assert "[REDACTED_EMAIL]" in sent_prompts[0]
    assert res_pii.original_text == raw_pii


def test_gemini_api_failure_fallback_preserves_original_and_workflow_pipeline():
    def _failing_handler(*, model, contents, config):
        if "Masked citizen complaint" in contents:
            return SimpleNamespace(
                parsed=GeminiLanguageSchema(
                    primary_language="mr",
                    is_code_mixed=False,
                    detected_languages=["mr"],
                    normalised_english_text="Sewage drainage is overflowing in Ward 3 since yesterday evening.",
                    intent_summary="Report sewage overflow.",
                    confidence=0.91,
                )
            )
        raise TimeoutError("Simulated Gemini timeout during extraction")

    client, cfg = _mock_gemini_client(_failing_handler)
    key_b64 = base64.urlsafe_b64encode(secrets.token_bytes(32)).decode("ascii")
    saver = InMemorySaver(
        serde=build_checkpoint_serializer(Settings(checkpoint_encryption_key=key_b64), require_encryption=True)
    )

    builder = StateGraph(IntakeState)
    builder.add_node("language_understanding", language_understanding_node)
    builder.add_node("information_extraction", information_extraction_node)
    builder.add_edge(START, "language_understanding")
    builder.add_edge("language_understanding", "information_extraction")
    builder.add_edge("information_extraction", END)
    graph = builder.compile(checkpointer=saver)

    original = "प्रभाग 3 मध्ये काल संध्याकाळपासून सांडपाणी वाहत आहे."
    initial_state = build_initial_intake_state(
        request_id="req-34-test",
        citizen_session_id="sess-34",
        owner_actor_id="cit-34",
        intake_mode="text",
        language_hint="mr",
        original_text=original,
    )
    out = graph.invoke(
        initial_state,
        {
            "configurable": {
                "thread_id": "req-34-test",
                "llm_client": client,
                "app_settings": cfg,
            }
        },
    )

    assert out["original_text"] == original
    assert out["detected_language"] == "mr"
    assert out["extraction_fallback_used"] is True
    assert out["error_code"] == "EXTRACTION_INVOCATION_FALLBACK"
    assert out["issue_type"] == "drainage_sewer_overflow"
    assert out["department_hint"] == "Drainage & Sewerage"
    assert out["location"] is not None
    assert out["status"] == "INFORMATION_EXTRACTED"
    assert out["extraction_confidence"] < 0.75
    assert len(out["workflow_trace"]) == 2

    sanitized = sanitize_state_for_trace(out)
    assert sanitized["issue_type"] == "drainage_sewer_overflow"
    assert sanitized["extraction_fallback_used"] is True
    assert "original_text" not in sanitized
