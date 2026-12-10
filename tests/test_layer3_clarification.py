import base64
import secrets
import sys
from pathlib import Path
from types import SimpleNamespace

from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph import END, START, StateGraph

PROJECT_ROOT = Path(__file__).resolve().parents[1]
BACKEND_DIR = PROJECT_ROOT / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.agents.clarification_agent import (  # noqa: E402
    GeminiClarificationMergeSchema,
    GeminiClarificationQuestionsSchema,
    assess_clarification_need,
    clarification_node,
    process_clarification_response,
)
from app.agents.extraction_agent import information_extraction_node  # noqa: E402
from app.agents.intake_state import (  # noqa: E402
    IntakeState,
    build_initial_intake_state,
    sanitize_state_for_trace,
)
from app.agents.language_agent import language_understanding_node  # noqa: E402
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


def test_missing_essential_information_triggers_concise_questions():
    cfg = Settings(database_url="", gemini_api_key="")
    state = build_initial_intake_state(
        request_id="req-35-ess",
        citizen_session_id="sess-35",
        owner_actor_id="cit-35",
        intake_mode="text",
        language_hint="en",
        original_text="Water pipe is broken.",
    )
    state["grievance_description"] = "Water pipe is broken."
    state["issue_type"] = "water_supply_or_leakage"
    state["department_hint"] = "Water Supply"
    state["location"] = None
    state["incident_date"] = None
    state["incident_time"] = None
    state["people_affected"] = None
    state["available_evidence"] = []

    res, update = assess_clarification_need(state, app_settings=cfg)
    assert res.clarification_required is True
    assert res.clarification_complete is False
    assert res.essential_missing_fields == ["location", "incident_date"]
    assert len(res.clarification_questions) == 2
    assert update["follow_up_questions"] == res.clarification_questions
    assert update["status"] == "CLARIFICATION_REQUIRED"


def test_optional_missing_information_does_not_trigger_clarification():
    cfg = Settings(database_url="", gemini_api_key="")
    state = build_initial_intake_state(
        request_id="req-35-opt",
        citizen_session_id="sess-35",
        owner_actor_id="cit-35",
        intake_mode="text",
        language_hint="en",
        original_text="Water pipe burst at MG Road since yesterday.",
    )
    state["grievance_description"] = "Water pipe burst at MG Road since yesterday."
    state["issue_type"] = "water_supply_or_leakage"
    state["department_hint"] = "Water Supply"
    state["location"] = "MG Road"
    state["incident_date"] = "since yesterday"
    # Optional fields left empty/null
    state["incident_time"] = None
    state["people_affected"] = None
    state["available_evidence"] = []

    res, update = assess_clarification_need(state, app_settings=cfg)
    assert res.clarification_required is False
    assert res.clarification_complete is True
    assert res.clarification_questions == []
    assert update["status"] == "CLARIFICATION_COMPLETE"


def test_multilingual_clarification_english_marathi_hindi_and_code_mixed():
    cfg = Settings(database_url="", gemini_api_key="")

    # Marathi
    mr_state = build_initial_intake_state(
        request_id="req-35-mr",
        citizen_session_id="sess",
        owner_actor_id="cit",
        intake_mode="text",
        language_hint="mr",
        original_text="पाणीपुरवठा बंद आहे.",
    )
    mr_state["detected_language"] = "mr"
    mr_state["grievance_description"] = "Water supply is stopped."
    mr_state["issue_type"] = "water_supply_or_leakage"
    res_mr, _ = assess_clarification_need(mr_state, app_settings=cfg)
    assert res_mr.clarification_required is True
    assert any("प्रभाग" in q or "कधीपासून" in q for q in res_mr.clarification_questions)

    # Hindi
    hi_state = build_initial_intake_state(
        request_id="req-35-hi",
        citizen_session_id="sess",
        owner_actor_id="cit",
        intake_mode="text",
        language_hint="hi",
        original_text="सड़क पर गड्ढे हैं।",
    )
    hi_state["detected_language"] = "hi"
    hi_state["grievance_description"] = "Road has potholes."
    hi_state["issue_type"] = "road_damage_potholes"
    res_hi, _ = assess_clarification_need(hi_state, app_settings=cfg)
    assert res_hi.clarification_required is True
    assert any("वार्ड" in q or "कब से" in q for q in res_hi.clarification_questions)

    # Code-mixed Marathi + English
    cm_state = build_initial_intake_state(
        request_id="req-35-cm",
        citizen_session_id="sess",
        owner_actor_id="cit",
        intake_mode="text",
        language_hint="mr",
        original_text="Street light band aahe.",
    )
    cm_state["detected_language"] = "mr"
    cm_state["is_code_mixed"] = True
    cm_state["grievance_description"] = "Street light is not working."
    cm_state["issue_type"] = "electricity_or_streetlight"
    res_cm, _ = assess_clarification_need(cm_state, app_settings=cfg)
    assert res_cm.clarification_required is True
    assert any("location" in q or "date" in q for q in res_cm.clarification_questions)


def test_citizen_response_updates_state_and_does_not_repeat_answered_questions():
    cfg = Settings(database_url="", gemini_api_key="")
    original = "Streetlight is not working."
    state = build_initial_intake_state(
        request_id="req-35-turn",
        citizen_session_id="sess-35",
        owner_actor_id="cit-35",
        intake_mode="text",
        language_hint="en",
        original_text=original,
    )
    state["grievance_description"] = "Streetlight is not working."
    state["issue_type"] = "electricity_or_streetlight"
    state["department_hint"] = "Electricity / Street Lighting"

    # Turn 0: ask missing location + incident_date
    res0, upd0 = assess_clarification_need(state, app_settings=cfg)
    assert res0.clarification_required is True
    state.update(upd0)  # type: ignore[typeddict-item]

    # Turn 1: citizen answers ONLY location ("Sector 9, MG Road")
    res1, upd1 = process_clarification_response(state, "Sector 9, MG Road", app_settings=cfg)
    state.update(upd1)  # type: ignore[typeddict-item]

    assert state["original_text"] == original
    assert state["location"] == "Sector 9, MG Road"
    assert state["issue_type"] == "electricity_or_streetlight"
    assert res1.clarification_turn_count == 1
    assert res1.clarification_required is True
    assert res1.essential_missing_fields == ["incident_date"]
    # Previously answered location must NOT be repeated
    assert len(res1.clarification_questions) == 1
    q_lower = res1.clarification_questions[0].lower()
    assert "date" in q_lower or "timeframe" in q_lower or "when" in q_lower
    assert "where" not in q_lower and "located" not in q_lower

    # Turn 2: citizen answers incident_date + corrects location
    res2, upd2 = process_clarification_response(
        state,
        "Actually it is Sector 10, Station Road, and the problem started since 2026-12-08.",
        app_settings=cfg,
    )
    state.update(upd2)  # type: ignore[typeddict-item]

    assert state["original_text"] == original
    assert state["incident_date"] == "2026-12-08"
    assert "Sector 10" in str(state["location"])
    assert res2.clarification_required is False
    assert res2.clarification_complete is True
    assert res2.clarification_turn_count == 2
    assert len(res2.clarification_history) >= 3


def test_ambiguous_answer_triggers_targeted_followup_without_fabricating():
    cfg = Settings(database_url="", gemini_api_key="")
    state = build_initial_intake_state(
        request_id="req-35-ambig",
        citizen_session_id="sess-35",
        owner_actor_id="cit-35",
        intake_mode="text",
        language_hint="en",
        original_text="Garbage pile is creating foul smell.",
    )
    state["grievance_description"] = "Garbage pile is creating foul smell."
    state["issue_type"] = "sanitation_garbage"

    _, upd0 = assess_clarification_need(state, app_settings=cfg)
    state.update(upd0)  # type: ignore[typeddict-item]

    res1, upd1 = process_clarification_response(state, "somewhere nearby", app_settings=cfg)
    assert upd1.get("location") is None
    assert res1.clarification_required is True
    assert res1.clarification_complete is False
    assert any("too general" in q.lower() or "specific" in q.lower() for q in res1.clarification_questions)
    assert res1.clarification_history[-1]["targeted_for_ambiguity"] is True


def test_sensitive_complaint_never_calls_gemini_and_protects_identity():
    called = False

    def _fail_handler(*, model, contents, config):
        nonlocal called
        called = True
        raise AssertionError("Gemini must never be called for sensitive complaints during clarification.")

    client, cfg = _mock_gemini_client(_fail_handler)
    state = build_initial_intake_state(
        request_id="req-35-sens",
        citizen_session_id="sess-35",
        owner_actor_id="cit-35",
        intake_mode="text",
        language_hint="en",
        original_text="Official asked for bribe. Please keep my identity anonymous.",
    )
    state["sensitive"] = True
    state["identity_hiding"] = True
    state["grievance_description"] = "Official asked for bribe."
    state["issue_type"] = "protected_sensitive_complaint"

    res0, upd0 = assess_clarification_need(state, app_settings=cfg, llm_client=client)
    state.update(upd0)  # type: ignore[typeddict-item]
    assert called is False
    assert res0.protected_local_only is True
    assert state["external_tracing_enabled"] is False
    assert state["redacted_preview"] == "[REDACTED_PROTECTED_CASE]"
    # Identity-hiding location question avoids asking for personal address
    assert any("without sharing personal address" in q.lower() for q in res0.clarification_questions)

    res1, upd1 = process_clarification_response(
        state,
        "It happened near Ward 5 office yesterday.",
        app_settings=cfg,
        llm_client=client,
    )
    assert called is False
    assert res1.clarification_complete is True
    assert upd1["location"] is not None
    assert upd1["redacted_preview"] == "[REDACTED_PROTECTED_CASE]"


def test_max_clarification_rounds_stops_loop_and_routes_to_human_assistance():
    cfg = Settings(database_url="", gemini_api_key="")
    state = build_initial_intake_state(
        request_id="req-35-max",
        citizen_session_id="sess-35",
        owner_actor_id="cit-35",
        intake_mode="text",
        language_hint="en",
        original_text="Problem in area.",
        max_clarification_rounds=3,
    )
    state["grievance_description"] = "General problem reported."

    _, upd0 = assess_clarification_need(state, app_settings=cfg)
    state.update(upd0)  # type: ignore[typeddict-item]

    for turn in range(1, 4):
        res, upd = process_clarification_response(state, "don't know", app_settings=cfg)
        state.update(upd)  # type: ignore[typeddict-item]
        if turn < 3:
            assert res.clarification_required is True
            assert res.needs_human_assistance is False
        else:
            assert res.clarification_turn_count == 3
            assert res.clarification_required is False
            assert res.clarification_complete is True
            assert res.needs_human_assistance is True
            assert res.clarification_questions == []
            assert state["status"] == "HUMAN_ASSISTANCE_REQUIRED"
            assert "MAX_CLARIFICATION_ROUNDS_REACHED" in state["policy_reason_codes"]


def test_langgraph_checkpoint_compatibility_across_clarification_turns():
    def _llm_handler(*, model, contents, config):
        if "target_fields" in contents:
            return SimpleNamespace(
                parsed=GeminiClarificationQuestionsSchema(
                    questions=["Which specific ward or road is affected, and when did this start?"]
                )
            )
        if "citizen_clarification_masked" in contents:
            return SimpleNamespace(
                parsed=GeminiClarificationMergeSchema(
                    location="Prabhag 8, Karve Nagar",
                    incident_date="2026-12-09",
                    confidence=0.91,
                )
            )
        raise AssertionError(f"Unexpected prompt in clarification test: {contents}")

    client, cfg = _mock_gemini_client(_llm_handler)
    key_b64 = base64.urlsafe_b64encode(secrets.token_bytes(32)).decode("ascii")
    saver = InMemorySaver(
        serde=build_checkpoint_serializer(Settings(checkpoint_encryption_key=key_b64), require_encryption=True)
    )

    builder = StateGraph(IntakeState)
    builder.add_node("language_understanding", language_understanding_node)
    builder.add_node("information_extraction", information_extraction_node)
    builder.add_node("clarification", clarification_node)
    builder.add_edge(START, "language_understanding")
    builder.add_edge("language_understanding", "information_extraction")
    builder.add_edge("information_extraction", "clarification")
    builder.add_edge("clarification", END)
    graph = builder.compile(checkpointer=saver)

    # Turn 1: initial vague English input -> language & extraction via deterministic fallback,
    # clarification questions via Gemini client -> test single graph with offline settings for language/extraction first,
    # then Gemini-enabled clarification turn.
    initial_state = build_initial_intake_state(
        request_id="req-35-graph",
        citizen_session_id="sess-35",
        owner_actor_id="cit-35",
        intake_mode="text",
        language_hint="en",
        original_text="Water supply has completely stopped and urgent repair is needed.",
    )

    out1 = graph.invoke(
        initial_state,
        {
            "configurable": {
                "thread_id": "req-35-graph",
                "app_settings": Settings(database_url="", gemini_api_key=""),
            }
        },
    )
    assert out1["clarification_required"] is True
    assert out1["status"] == "CLARIFICATION_REQUIRED"

    # Resume checkpoint by running clarification_node with citizen_response via separate single-node graph
    clarify_only = StateGraph(IntakeState)
    clarify_only.add_node("clarification", clarification_node)
    clarify_only.add_edge(START, "clarification")
    clarify_only.add_edge("clarification", END)
    clarify_graph = clarify_only.compile(checkpointer=saver)

    snapshot_before = clarify_graph.get_state({"configurable": {"thread_id": "req-35-graph"}})
    out2 = clarify_graph.invoke(
        snapshot_before.values,
        {
            "configurable": {
                "thread_id": "req-35-graph",
                "citizen_response": "It is at Prabhag 8, Karve Nagar since 2026-12-09.",
                "llm_client": client,
                "app_settings": cfg,
            }
        },
    )
    assert out2["original_text"] == "Water supply has completely stopped and urgent repair is needed."
    assert out2["location"] == "Prabhag 8, Karve Nagar"
    assert out2["incident_date"] == "2026-12-09"
    assert out2["clarification_required"] is False
    assert out2["clarification_complete"] is True
    assert out2["status"] == "CLARIFICATION_COMPLETE"

    sanitized = sanitize_state_for_trace(out2)
    assert sanitized["clarification_complete"] is True
    assert sanitized["clarification_turn_count"] == 1
