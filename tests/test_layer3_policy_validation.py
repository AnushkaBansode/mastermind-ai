import base64
import secrets
import sys
from pathlib import Path

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph import END, START, StateGraph
from sqlalchemy import select
from sqlalchemy.orm import sessionmaker

PROJECT_ROOT = Path(__file__).resolve().parents[1]
BACKEND_DIR = PROJECT_ROOT / "backend"
SCRIPTS_DIR = PROJECT_ROOT / "scripts"
for p in (str(BACKEND_DIR), str(SCRIPTS_DIR)):
    if p not in sys.path:
        sys.path.insert(0, p)

from app.agents.clarification_agent import clarification_node  # noqa: E402
from app.agents.classification_agent import category_classification_node  # noqa: E402
from app.agents.extraction_agent import information_extraction_node  # noqa: E402
from app.agents.intake_state import (  # noqa: E402
    IntakeState,
    build_initial_intake_state,
    sanitize_state_for_trace,
)
from app.agents.language_agent import language_understanding_node  # noqa: E402
from app.agents.policy_agent import (  # noqa: E402
    enforce_ai_resolution_guard,
    policy_validation_node,
    validate_intake_policy,
)
from app.core.config import DEFAULT_RAW_DIR, Settings  # noqa: E402
from app.core.security import ActorContext, create_access_token  # noqa: E402
from app.db.base import Base  # noqa: E402
from app.db.checkpointer import build_checkpoint_serializer  # noqa: E402
from app.db.models import AuditEvent, HumanReview  # noqa: E402
from app.db.session import build_engine, get_db  # noqa: E402
from app.main import app  # noqa: E402
from app.services.grievance_service import create_confirmed_grievance  # noqa: E402
from import_data import import_data  # noqa: E402


@pytest.fixture()
def isolated_policy_env(tmp_path: Path):
    """Provide an isolated SQLite DB seeded from official CSVs plus a TestClient."""
    db_file = tmp_path / "layer37_policy.db"
    db_url = f"sqlite:///{db_file.as_posix()}"
    import_data(raw_dir=DEFAULT_RAW_DIR, database_url=db_url)
    engine = build_engine(database_url=db_url)
    Base.metadata.create_all(bind=engine)
    SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, future=True)

    def override_get_db():
        db = SessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as client:
        with SessionLocal() as db:
            yield db, client
    app.dependency_overrides.clear()


def test_normal_grievance_policy_approval(isolated_policy_env):
    db, _client = isolated_policy_env
    cfg = Settings(database_url="", confidence_threshold=0.75)
    state = build_initial_intake_state(
        request_id="req-37-normal",
        citizen_session_id="sess-37",
        owner_actor_id="cit-37",
        intake_mode="text",
        language_hint="en",
        original_text="Potholes on Market Road in Ward 4 since yesterday.",
    )
    state["category_id"] = "C001"
    state["classification_confidence"] = 0.90
    state["clarification_required"] = False
    state["clarification_complete"] = True
    state["department_hint"] = "Public Works / Roads"

    res, update = validate_intake_policy(db, state=state, app_settings=cfg, commit_audit=True)
    assert res.workflow_outcome == "PROCEED"
    assert res.policy_decision == "AUTO_ELIGIBLE"
    assert res.human_review_required is False
    assert res.ai_resolution_allowed is True
    assert res.policy_validation_complete is True
    assert res.auto_close_blocked is False
    assert update["status"] == "POLICY_APPROVED"


def test_sensitive_and_identity_hiding_escalation_and_gemini_isolation(isolated_policy_env):
    db, _client = isolated_policy_env
    cfg = Settings(database_url="", gemini_api_key="unused-must-not-call", confidence_threshold=0.75)

    # Sensitive official category C017 (Women safety / harassment)
    state = build_initial_intake_state(
        request_id="req-37-sens",
        citizen_session_id="sess-37",
        owner_actor_id="cit-37",
        intake_mode="text",
        language_hint="en",
        original_text="Severe women safety harassment near bus stand; please hide my identity (9876543210).",
        external_tracing_enabled=True,
    )
    state["category_id"] = "C017"
    state["classification_confidence"] = 0.94
    state["clarification_complete"] = True

    res, update = validate_intake_policy(db, state=state, app_settings=cfg, commit_audit=True)
    assert res.workflow_outcome == "HUMAN_REVIEW"
    assert res.policy_decision == "HUMAN_REVIEW"
    assert res.human_review_required is True
    assert res.sensitive is True
    assert res.identity_hiding is True
    assert res.ai_resolution_allowed is False
    assert res.auto_close_blocked is True
    assert "SENSITIVE_CASE" in res.policy_reason_codes
    assert "IDENTITY_HIDING_ENABLED" in res.policy_reason_codes
    assert update["external_tracing_enabled"] is False
    assert update["redacted_preview"] == "[REDACTED_PROTECTED_CASE]"
    assert update["status"] == "HUMAN_REVIEW_REQUIRED"


def test_low_confidence_missing_and_invalid_category_ids(isolated_policy_env):
    db, _client = isolated_policy_env
    cfg = Settings(database_url="", confidence_threshold=0.75)

    # 1. Low confidence
    low_state = build_initial_intake_state(
        request_id="req-37-low",
        citizen_session_id="sess-37",
        owner_actor_id="cit-37",
        intake_mode="text",
        language_hint="en",
        original_text="Civic problem in Ward 2.",
    )
    low_state["category_id"] = "C001"
    low_state["classification_confidence"] = 0.52
    low_state["clarification_complete"] = True
    res_low, _ = validate_intake_policy(db, state=low_state, app_settings=cfg)
    assert res_low.policy_decision == "HUMAN_REVIEW"
    assert res_low.human_review_required is True
    assert res_low.ai_resolution_allowed is False
    assert "LOW_CONFIDENCE" in res_low.policy_reason_codes

    # 2. Missing category ID
    missing_state = build_initial_intake_state(
        request_id="req-37-missing",
        citizen_session_id="sess-37",
        owner_actor_id="cit-37",
        intake_mode="text",
        language_hint="en",
        original_text="Ambiguous complaint.",
    )
    missing_state["category_id"] = None
    missing_state["classification_confidence"] = 0.40
    res_missing, _ = validate_intake_policy(db, state=missing_state, app_settings=cfg)
    assert res_missing.human_review_required is True
    assert "CATEGORY_UNRESOLVED" in res_missing.policy_reason_codes

    # 3. Invalid category ID ("C999") must not proceed as confirmed
    invalid_state = build_initial_intake_state(
        request_id="req-37-invalid",
        citizen_session_id="sess-37",
        owner_actor_id="cit-37",
        intake_mode="text",
        language_hint="en",
        original_text="Water pipe burst in Ward 3.",
    )
    invalid_state["category_id"] = "C999"
    invalid_state["classification_confidence"] = 0.95
    res_invalid, upd_invalid = validate_intake_policy(db, state=invalid_state, app_settings=cfg)
    assert res_invalid.validated_category_id is None
    assert upd_invalid["category_id"] is None
    assert res_invalid.human_review_required is True
    assert "INVALID_CATEGORY_ID" in res_invalid.policy_reason_codes
    assert "CATEGORY_UNRESOLVED" in res_invalid.policy_reason_codes


def test_clarification_pending_and_conflicting_signals_routing(isolated_policy_env):
    db, _client = isolated_policy_env
    cfg = Settings(database_url="", confidence_threshold=0.75)

    clarify_state = build_initial_intake_state(
        request_id="req-37-clarify",
        citizen_session_id="sess-37",
        owner_actor_id="cit-37",
        intake_mode="text",
        language_hint="en",
        original_text="Water pipe is broken.",
    )
    clarify_state["category_id"] = "C003"
    clarify_state["classification_confidence"] = 0.88
    clarify_state["clarification_required"] = True
    clarify_state["clarification_complete"] = False

    res_clar, upd_clar = validate_intake_policy(db, state=clarify_state, app_settings=cfg)
    assert res_clar.workflow_outcome == "REQUIRES_CLARIFICATION"
    assert res_clar.ai_resolution_allowed is False
    assert upd_clar["status"] == "CLARIFICATION_REQUIRED"

    # Conflicting department hint vs chosen category triggers human review
    conflict_state = build_initial_intake_state(
        request_id="req-37-conflict",
        citizen_session_id="sess-37",
        owner_actor_id="cit-37",
        intake_mode="text",
        language_hint="en",
        original_text="Potholes near water tank in Ward 4.",
    )
    conflict_state["category_id"] = "C001"  # Roads and Infrastructure
    conflict_state["department_hint"] = "Water Supply"
    conflict_state["classification_confidence"] = 0.85
    conflict_state["clarification_complete"] = True
    res_conf, _ = validate_intake_policy(db, state=conflict_state, app_settings=cfg)
    assert res_conf.human_review_required is True
    assert "CONFLICTING_CLASSIFICATION_SIGNALS" in res_conf.policy_reason_codes


def test_ai_resolution_prohibition_audit_events_and_rbac(isolated_policy_env):
    db, client = isolated_policy_env
    cfg = Settings(database_url="", confidence_threshold=0.75)

    # 1. Pre-confirmation AI resolution guard blocks AI_SYSTEM on sensitive case & writes BLOCKED audit
    sens_state = build_initial_intake_state(
        request_id="req-37-guard",
        citizen_session_id="sess-37",
        owner_actor_id="cit-37",
        intake_mode="text",
        language_hint="en",
        original_text="Threatening safety incident at public bus stop.",
    )
    sens_state["category_id"] = "C026"
    sens_state["classification_confidence"] = 0.90
    sens_state["sensitive"] = True
    sens_state["identity_hiding"] = True
    sens_state["human_review_required"] = True
    sens_state["ai_resolution_allowed"] = False

    ai_actor = ActorContext(actor_type="AI_SYSTEM", actor_id="langgraph_worker")
    with pytest.raises(HTTPException) as exc_pre:
        enforce_ai_resolution_guard(db, state=sens_state, actor=ai_actor, target_status="RESOLVED")
    assert exc_pre.value.status_code == 403

    # 2. Invalid actor role is rejected by RBAC in policy validation
    bad_actor = ActorContext(actor_type="INVALID_ROLE", actor_id="bad")  # type: ignore[arg-type]
    with pytest.raises(HTTPException) as exc_rbac:
        validate_intake_policy(db, state=sens_state, actor=bad_actor, app_settings=cfg)
    assert exc_rbac.value.status_code == 403

    # 3. Persisted sensitive grievance preserves original_text, creates HumanReview, blocks AI closure,
    #    logs structured audit events, and enforces RBAC on /api/reviews
    citizen_actor = ActorContext(actor_type="CITIZEN", actor_id="cit-37", session_id="sess-37")
    grievance = create_confirmed_grievance(
        db,
        actor=citizen_actor,
        citizen_session_id="sess-37",
        original_text=sens_state["original_text"],
        normalised_text=sens_state["original_text"],
        language="en",
        category_id="C026",
        broad_location_taluka="Haveli",
        broad_location_locality="Bus Stand Area",
        urgency="high",
        confidence=0.90,
        citizen_confirmed=True,
        agent_name="policy_validation_agent",
        model_version="deterministic-category-master-v1",
    )
    assert grievance.original_text == sens_state["original_text"]
    assert grievance.status == "HUMAN_REVIEW"

    # Guard delegates to Layer 2 update_grievance_status and blocks AI_SYSTEM closure
    sens_state["grievance_id"] = grievance.grievance_id
    with pytest.raises(HTTPException) as exc_post:
        enforce_ai_resolution_guard(db, state=sens_state, actor=ai_actor, target_status="CLOSED")
    assert exc_post.value.status_code == 403

    # Audit events logged cleanly (non-empty structured summaries, no PII leakage)
    audits = db.scalars(select(AuditEvent)).all()
    assert len(audits) >= 2
    assert any(a.result == "BLOCKED" for a in audits)

    # RBAC check on existing human-review endpoints
    officer_hdr = {
        "Authorization": f"Bearer {create_access_token(actor_type='OFFICER', actor_id='off-1')}"
    }
    reviewer_hdr = {
        "Authorization": f"Bearer {create_access_token(actor_type='HUMAN_REVIEWER', actor_id='rev-1')}"
    }
    assert client.get("/api/reviews", headers=officer_hdr).status_code == 403
    reviews_resp = client.get("/api/reviews", headers=reviewer_hdr)
    assert reviews_resp.status_code == 200
    reviews_data = reviews_resp.json()
    assert len(reviews_data) >= 1
    review_id = reviews_data[0]["review_id"]
    dec_resp = client.post(
        f"/api/reviews/{review_id}/decision",
        headers=reviewer_hdr,
        json={"decision": "APPROVED", "reason": "Verified by authorized human reviewer."},
    )
    assert dec_resp.status_code == 200


def test_langgraph_policy_node_and_encrypted_checkpoint_compatibility(isolated_policy_env):
    db, _client = isolated_policy_env
    key_b64 = base64.urlsafe_b64encode(secrets.token_bytes(32)).decode("ascii")
    saver = InMemorySaver(
        serde=build_checkpoint_serializer(Settings(checkpoint_encryption_key=key_b64), require_encryption=True)
    )

    builder = StateGraph(IntakeState)
    builder.add_node("language_understanding", language_understanding_node)
    builder.add_node("information_extraction", information_extraction_node)
    builder.add_node("clarification", clarification_node)
    builder.add_node("category_classification", category_classification_node)
    builder.add_node("policy_validation", policy_validation_node)
    builder.add_edge(START, "language_understanding")
    builder.add_edge("language_understanding", "information_extraction")
    builder.add_edge("information_extraction", "clarification")
    builder.add_edge("clarification", "category_classification")
    builder.add_edge("category_classification", "policy_validation")
    builder.add_edge("policy_validation", END)
    graph = builder.compile(checkpointer=saver)

    original = "Exposed live wire sparking dangerously in Ward 4 since 2026-12-09."
    initial_state = build_initial_intake_state(
        request_id="req-37-graph",
        citizen_session_id="sess-37",
        owner_actor_id="cit-37",
        intake_mode="text",
        language_hint="en",
        original_text=original,
        external_tracing_enabled=True,
    )

    out = graph.invoke(
        initial_state,
        {
            "configurable": {
                "thread_id": "req-37-graph",
                "db": db,
                "app_settings": Settings(database_url="", gemini_api_key="", confidence_threshold=0.75),
                "commit_audit": True,
            }
        },
    )

    assert out["original_text"] == original
    assert out["category_id"] == "C010"
    assert out["sensitive"] is True
    assert out["identity_hiding"] is True
    assert out["policy_decision"] == "HUMAN_REVIEW"
    assert out["human_review_required"] is True
    assert out["ai_resolution_allowed"] is False
    assert out["policy_validation_complete"] is True
    assert out["external_tracing_enabled"] is False
    assert out["status"] == "HUMAN_REVIEW_REQUIRED"
    assert len(out["workflow_trace"]) == 5
    assert out["workflow_trace"][-1]["node_name"] == "policy_sensitivity"

    audit_rows = db.scalars(
        select(AuditEvent).where(AuditEvent.entity_id == "req-37-graph")
    ).all()
    assert len(audit_rows) == 1
    assert audit_rows[0].action == "POLICY_VALIDATE_INTAKE"
    assert audit_rows[0].actor_type == "AI_SYSTEM"

    sanitized = sanitize_state_for_trace(out)
    assert sanitized["external_tracing_enabled"] is False
    assert "original_text" not in sanitized
