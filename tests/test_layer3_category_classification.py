import base64
import secrets
import sys
from pathlib import Path
from types import SimpleNamespace

import pytest
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph import END, START, StateGraph
from sqlalchemy.orm import sessionmaker

PROJECT_ROOT = Path(__file__).resolve().parents[1]
BACKEND_DIR = PROJECT_ROOT / "backend"
SCRIPTS_DIR = PROJECT_ROOT / "scripts"
for p in (str(BACKEND_DIR), str(SCRIPTS_DIR)):
    if p not in sys.path:
        sys.path.insert(0, p)

from app.agents.clarification_agent import clarification_node  # noqa: E402
from app.agents.classification_agent import (  # noqa: E402
    GeminiAlternativeCategorySchema,
    GeminiClassificationSchema,
    category_classification_node,
    classify_grievance_category,
    fetch_official_categories,
)
from app.agents.extraction_agent import information_extraction_node  # noqa: E402
from app.agents.intake_state import (  # noqa: E402
    IntakeState,
    build_initial_intake_state,
    sanitize_state_for_trace,
)
from app.agents.language_agent import language_understanding_node  # noqa: E402
from app.core.config import DEFAULT_RAW_DIR, Settings  # noqa: E402
from app.db.base import Base  # noqa: E402
from app.db.checkpointer import build_checkpoint_serializer  # noqa: E402
from app.db.session import build_engine  # noqa: E402
from app.services.llm_client import GeminiStructuredClient  # noqa: E402
from import_data import import_data  # noqa: E402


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
        confidence_threshold=0.75,
    )
    client = GeminiStructuredClient(
        app_settings=cfg,
        client_factory=lambda _key, _timeout: _FakeGenAiClient(handler),
    )
    return client, cfg


@pytest.fixture()
def category_db_session(tmp_path: Path):
    """Isolated SQLite DB seeded verbatim from official grievance_category_master.csv (30 rows)."""
    db_file = tmp_path / "layer36_categories.db"
    db_url = f"sqlite:///{db_file.as_posix()}"
    import_data(raw_dir=DEFAULT_RAW_DIR, database_url=db_url)
    engine = build_engine(database_url=db_url)
    Base.metadata.create_all(bind=engine)
    SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, future=True)
    with SessionLocal() as db:
        yield db


def test_fetch_official_categories_returns_all_30_without_inventing(category_db_session):
    cats = fetch_official_categories(category_db_session)
    assert len(cats) == 30
    assert cats[0].category_id == "C001"
    assert cats[-1].category_id == "C030"


def test_major_civic_issue_types_and_multilingual_classification(category_db_session):
    cfg = Settings(database_url="", gemini_api_key="", confidence_threshold=0.75)

    # Roads / potholes (English)
    res_road = classify_grievance_category(
        db=category_db_session,
        original_text="Huge potholes on damaged road in Ward 4 near Market.",
        grievance_description="Huge potholes on damaged road in Ward 4.",
        issue_type="road_damage_potholes",
        app_settings=cfg,
    )
    assert res_road.category_id == "C001"
    assert res_road.category_name == "Roads and Infrastructure"
    assert res_road.classification_uncertain is False

    # Water leakage (Marathi)
    res_water = classify_grievance_category(
        db=category_db_session,
        original_text="प्रभाग 3 मध्ये मुख्य पाइप गळतीमुळे पाणी वाया जात आहे.",
        normalised_text="Water is leaking from the main pipeline due to pipeline leakage.",
        grievance_description="Main pipeline leakage reported in Ward 3.",
        issue_type="water_supply_or_leakage",
        detected_language="mr",
        app_settings=cfg,
    )
    assert res_water.category_id == "C003"
    assert res_water.category_name == "Water Supply"

    # Sanitation / missed waste (Hindi)
    res_waste = classify_grievance_category(
        db=category_db_session,
        original_text="हमारे मोहल्ले में पांच दिनों से कूड़ा नहीं उठाया गया है।",
        normalised_text="Missed waste collection for five days in our locality.",
        grievance_description="Garbage collection missed for five days.",
        issue_type="sanitation_garbage",
        detected_language="hi",
        app_settings=cfg,
    )
    assert res_waste.category_id == "C006"
    assert res_waste.category_name == "Sanitation and Waste"

    # Blocked drainage (Marathi + normalised)
    res_drain = classify_grievance_category(
        db=category_db_session,
        original_text="गटार तुंबल्यामुळे सांडपाणी रस्त्यावर वाहत आहे.",
        normalised_text="Blocked drainage causing sewage overflow on road.",
        issue_type="drainage_sewer_overflow",
        detected_language="mr",
        app_settings=cfg,
    )
    assert res_drain.category_id == "C008"
    assert res_drain.category_name == "Drainage and Flooding"

    # Streetlight not working (Romanized / code-mixed)
    res_light = classify_grievance_category(
        db=category_db_session,
        original_text="Amchya Sector 12 madhe street light 3 days pasun band aahe.",
        grievance_description="Street light in Sector 12 is not working.",
        issue_type="electricity_or_streetlight",
        detected_language="mr",
        app_settings=cfg,
    )
    assert res_light.category_id == "C009"
    assert res_light.category_name == "Street Lighting and Electricity"


def test_valid_gemini_category_validated_strictly_against_db_without_department_assignment(category_db_session):
    def _handler(*, model, contents, config):
        return SimpleNamespace(
            parsed=GeminiClassificationSchema(
                category_id="C025",
                classification_confidence=0.91,
                alternative_categories=[
                    GeminiAlternativeCategorySchema(category_id="C019", confidence=0.35, reason="Welfare overlap")
                ],
                classification_reason="Grievance describes fair price ration shop delivery refusal.",
                evidence_phrases=["ration shop grievance", "fair price shop"],
            )
        )

    client, cfg = _mock_gemini_client(_handler)
    res = classify_grievance_category(
        db=category_db_session,
        original_text="Ration shop in our village is refusing monthly grain supply.",
        normalised_text="Ration shop in our village is refusing monthly grain supply.",
        app_settings=cfg,
        llm_client=client,
    )

    assert res.category_id == "C025"
    assert res.category_name == "Food and Civil Supplies"
    assert res.subcategory_label == "Ration shop service grievance"
    assert res.classification_confidence == 0.91
    assert res.classification_fallback_used is False
    assert res.classification_uncertain is False
    assert len(res.alternative_categories) == 1
    assert res.alternative_categories[0].category_id == "C019"
    assert res.alternative_categories[0].category_name == "Social Welfare"


def test_invalid_category_id_from_llm_is_rejected_safely(category_db_session):
    def _invented_handler(*, model, contents, config):
        return SimpleNamespace(
            parsed=GeminiClassificationSchema(
                category_id="C999",
                classification_confidence=0.95,
                alternative_categories=[
                    GeminiAlternativeCategorySchema(category_id="FAKE-CAT", confidence=0.40, reason="Invented")
                ],
                classification_reason="Invented category example.",
                evidence_phrases=["water"],
            )
        )

    client, cfg = _mock_gemini_client(_invented_handler)
    res = classify_grievance_category(
        db=category_db_session,
        original_text="General civic inquiry with minimal details.",
        normalised_text="General civic inquiry with minimal details.",
        app_settings=cfg,
        llm_client=client,
    )

    # Invented ID must be rejected; fallback kicks in cleanly and does not return C999
    assert res.category_id != "C999"
    assert res.classification_fallback_used is True
    assert res.error_code == "INVALID_CATEGORY_REJECTED_FALLBACK"
    assert all(alt.category_id != "FAKE-CAT" for alt in res.alternative_categories)


def test_low_confidence_classification_is_marked_uncertain_without_forcing_category(category_db_session):
    def _low_conf_handler(*, model, contents, config):
        return SimpleNamespace(
            parsed=GeminiClassificationSchema(
                category_id="C015",
                classification_confidence=0.58,
                alternative_categories=[
                    GeminiAlternativeCategorySchema(category_id="C016", confidence=0.42, reason="Possible civic park")
                ],
                classification_reason="Complaint description is too ambiguous between rural and municipal services.",
                evidence_phrases=["ambiguous civic description"],
            )
        )

    client, cfg = _mock_gemini_client(_low_conf_handler)
    res = classify_grievance_category(
        db=category_db_session,
        original_text="Facility near public ground needs repair.",
        normalised_text="Facility near public ground needs repair.",
        app_settings=cfg,
        llm_client=client,
    )

    assert res.category_id is None
    assert res.category_name is None
    assert res.classification_uncertain is True
    assert res.classification_confidence == 0.58
    assert "below threshold" in res.classification_reason.lower() or "uncertain" in res.classification_reason.lower()
    # Candidate C015 is preserved in alternatives for human reviewer inspection
    assert any(alt.category_id == "C015" for alt in res.alternative_categories)


def test_sensitive_complaint_never_calls_gemini_and_protects_privacy(category_db_session):
    called = False

    def _fail_if_called(*, model, contents, config):
        nonlocal called
        called = True
        raise AssertionError("Gemini must never be invoked for sensitive/identity-hiding classification.")

    client, cfg = _mock_gemini_client(_fail_if_called)

    # Explicit official sensitive category (C017 Women safety / harassment)
    res_harass = classify_grievance_category(
        db=category_db_session,
        original_text="Facing severe women safety harassment near bus stop; keep my identity anonymous.",
        normalised_text="Women safety harassment near bus stop.",
        existing_sensitive=True,
        existing_identity_hiding=True,
        app_settings=cfg,
        llm_client=client,
    )
    assert called is False
    assert res_harass.protected_local_only is True
    assert res_harass.sensitive is True
    assert res_harass.identity_hiding is True
    assert res_harass.category_id == "C017"
    assert res_harass.classification_fallback_used is True

    # Sensitive whistleblower complaint with no exact C001-C030 fit stays uncertain for human review
    res_bribe = classify_grievance_category(
        db=category_db_session,
        original_text="Official demanded bribe for processing papers; keep my name secret.",
        normalised_text="Official demanded bribe.",
        app_settings=cfg,
        llm_client=client,
    )
    assert called is False
    assert res_bribe.protected_local_only is True
    assert res_bribe.category_id is None
    assert res_bribe.classification_uncertain is True


def test_gemini_failure_falls_back_cleanly_to_db_verified_category(category_db_session):
    def _timeout_handler(*, model, contents, config):
        raise TimeoutError("Simulated Gemini timeout")

    client, cfg = _mock_gemini_client(_timeout_handler)
    res = classify_grievance_category(
        db=category_db_session,
        original_text="Exposed live wire sparking dangerously near the street pole.",
        normalised_text="Exposed live wire hazard on street pole.",
        app_settings=cfg,
        llm_client=client,
    )

    assert res.classification_fallback_used is True
    assert res.category_id == "C010"
    assert res.category_name == "Street Lighting and Electricity"
    assert res.error_code in {"CLASSIFICATION_INVOCATION_FALLBACK", "PROTECTED_LOCAL_CLASSIFICATION"}


def test_langgraph_pipeline_with_encrypted_checkpoint_compatibility(category_db_session):
    def _llm_handler(*, model, contents, config):
        if "Official Category Master" in contents:
            return SimpleNamespace(
                parsed=GeminiClassificationSchema(
                    category_id="C004",
                    classification_confidence=0.90,
                    alternative_categories=[
                        GeminiAlternativeCategorySchema(category_id="C003", confidence=0.45, reason="Water domain")
                    ],
                    classification_reason="Complaint clearly describes irregular water supply stoppage.",
                    evidence_phrases=["water supply stopped", "three days"],
                )
            )
        raise AssertionError(f"Unexpected LLM call: {contents}")

    client, cfg = _mock_gemini_client(_llm_handler)
    key_b64 = base64.urlsafe_b64encode(secrets.token_bytes(32)).decode("ascii")
    saver = InMemorySaver(
        serde=build_checkpoint_serializer(Settings(checkpoint_encryption_key=key_b64), require_encryption=True)
    )

    original = "Irregular water supply in Ward 5 since 2026-12-08."
    initial_state = build_initial_intake_state(
        request_id="req-36-graph",
        citizen_session_id="sess-36",
        owner_actor_id="cit-36",
        intake_mode="text",
        language_hint="en",
        original_text=original,
    )

    # Run first 3 nodes offline cleanly, then classify via node with DB + Gemini client
    pre_builder = StateGraph(IntakeState)
    pre_builder.add_node("language_understanding", language_understanding_node)
    pre_builder.add_node("information_extraction", information_extraction_node)
    pre_builder.add_node("clarification", clarification_node)
    pre_builder.add_edge(START, "language_understanding")
    pre_builder.add_edge("language_understanding", "information_extraction")
    pre_builder.add_edge("information_extraction", "clarification")
    pre_builder.add_edge("clarification", END)
    pre_graph = pre_builder.compile(checkpointer=saver)

    out_pre = pre_graph.invoke(
        initial_state,
        {"configurable": {"thread_id": "req-36-graph", "app_settings": Settings(database_url="", gemini_api_key="")}},
    )

    cls_builder = StateGraph(IntakeState)
    cls_builder.add_node("category_classification", category_classification_node)
    cls_builder.add_edge(START, "category_classification")
    cls_builder.add_edge("category_classification", END)
    cls_graph = cls_builder.compile(checkpointer=saver)

    out_final = cls_graph.invoke(
        out_pre,
        {
            "configurable": {
                "thread_id": "req-36-graph",
                "db": category_db_session,
                "llm_client": client,
                "app_settings": cfg,
            }
        },
    )

    assert out_final["original_text"] == original
    assert out_final["category_id"] == "C004"
    assert out_final["category_name"] == "Water Supply"
    assert out_final["classification_confidence"] == 0.90
    assert out_final["classification_uncertain"] is False
    assert out_final["classification_fallback_used"] is False
    # Verify NO department assignment or policy enforcement was executed in Layer 3.6
    assert out_final["responsible_department_id"] is None
    assert out_final["policy_decision"] is None
    assert out_final["status"] == "CATEGORY_CLASSIFIED"

    sanitized = sanitize_state_for_trace(out_final)
    assert sanitized["category_id"] == "C004"
    assert sanitized["category_name"] == "Water Supply"
    assert sanitized["classification_uncertain"] is False
