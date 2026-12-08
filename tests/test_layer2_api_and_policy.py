import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

PROJECT_ROOT = Path(__file__).resolve().parents[1]
BACKEND_DIR = PROJECT_ROOT / "backend"
SCRIPTS_DIR = PROJECT_ROOT / "scripts"
for p in (str(BACKEND_DIR), str(SCRIPTS_DIR)):
    if p not in sys.path:
        sys.path.insert(0, p)

from app.core.config import DEFAULT_RAW_DIR, DEFAULT_SQLITE_PATH, Settings, normalize_database_url  # noqa: E402
from app.core.security import create_access_token  # noqa: E402
from app.db.base import Base  # noqa: E402
from app.db.session import build_engine, get_db  # noqa: E402
from app.main import app  # noqa: E402
from import_data import import_data  # noqa: E402
from migrate_to_postgres import verify_against_sqlite_readonly  # noqa: E402
from sqlalchemy.orm import sessionmaker  # noqa: E402


@pytest.fixture()
def isolated_client(tmp_path: Path):
    """Provide a TestClient backed by an isolated temp DB (never touching mastermind_dev.db)."""
    db_file = tmp_path / "layer2_test.db"
    db_url = f"sqlite:///{db_file.as_posix()}"

    import_data(raw_dir=DEFAULT_RAW_DIR, database_url=db_url)
    engine = build_engine(database_url=db_url)
    Base.metadata.create_all(bind=engine)
    TestingSession = sessionmaker(bind=engine, autoflush=False, autocommit=False, future=True)

    def override_get_db():
        db = TestingSession()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as client:
        yield client, db_url
    app.dependency_overrides.clear()


def _auth_header(role: str, actor_id: str, session_id: str | None = None) -> dict[str, str]:
    token = create_access_token(actor_type=role, actor_id=actor_id, session_id=session_id)  # type: ignore[arg-type]
    return {"Authorization": f"Bearer {token}"}


def test_supabase_url_normalization_and_migration_url_separation():
    norm = normalize_database_url("postgresql://postgres:secret@db.abcxyz.supabase.co:5432/postgres")
    assert norm.startswith("postgresql+psycopg://")
    assert "sslmode=require" in norm

    cfg = Settings(
        database_url="postgresql://user:pass@aws-0-ap-south-1.pooler.supabase.com:6543/postgres",
        migration_database_url="postgresql://user:pass@aws-0-ap-south-1.pooler.supabase.com:5432/postgres",
        db_connection_mode="transaction",
    )
    assert ":6543/" in cfg.resolved_database_url(require_postgres=True)
    assert ":5432/" in cfg.resolved_migration_database_url(require_postgres=True)


def test_sqlite_preservation_and_parity_verification(isolated_client):
    _client, db_url = isolated_client
    before_mtime = DEFAULT_SQLITE_PATH.stat().st_mtime
    verified = verify_against_sqlite_readonly(target_db_url=db_url, sqlite_path=DEFAULT_SQLITE_PATH)
    assert verified == {"departments": 20, "categories": 30, "historical_grievances": 800}
    assert DEFAULT_SQLITE_PATH.stat().st_mtime == before_mtime


def test_rbac_blocks_unauthenticated_and_unauthorised_roles(isolated_client):
    client, _ = isolated_client

    # Unauthenticated requests must fail with 401
    assert client.get("/api/grievances").status_code == 401
    assert client.get("/api/reviews").status_code == 401
    assert client.get("/api/audit-logs").status_code == 401

    # Tampered token must fail with 401
    assert (
        client.get("/api/grievances", headers={"Authorization": "Bearer bad.token.sig"}).status_code
        == 401
    )

    citizen_hdr = _auth_header("CITIZEN", "citizen_1", session_id="sess-1")
    officer_hdr = _auth_header("OFFICER", "officer_1")
    ai_hdr = _auth_header("AI_SYSTEM", "langgraph_intake")

    # Citizen cannot view officer queues, review queues, or audit logs
    assert client.get("/api/grievances", headers=citizen_hdr).status_code == 403
    assert client.get("/api/reviews", headers=citizen_hdr).status_code == 403
    assert client.get("/api/audit-logs", headers=citizen_hdr).status_code == 403

    # Officer and AI_SYSTEM cannot access Human Reviewer queue
    assert client.get("/api/reviews", headers=officer_hdr).status_code == 403
    assert client.get("/api/reviews", headers=ai_hdr).status_code == 403


def test_routine_creation_requires_confirmation_and_logs_ai_audit(isolated_client):
    client, _ = isolated_client
    ai_hdr = _auth_header("AI_SYSTEM", "action_agent")
    officer_hdr = _auth_header("OFFICER", "officer_pwd")

    unconfirmed = client.post(
        "/api/grievances",
        headers=ai_hdr,
        json={
            "citizen_session_id": "sess-100",
            "original_text": "Pipeline leaking near Narsi.",
            "normalised_text": "Water pipeline leakage near Narsi.",
            "language": "en",
            "category_id": "C003",
            "broad_location_taluka": "Naigaon",
            "broad_location_locality": "Narsi",
            "urgency": "high",
            "confidence": 0.92,
            "citizen_confirmed": False,
        },
    )
    assert unconfirmed.status_code == 400

    created = client.post(
        "/api/grievances",
        headers={**ai_hdr, "Idempotency-Key": "idem-routine-1"},
        json={
            "citizen_session_id": "sess-100",
            "original_text": "Pipeline leaking near Narsi.",
            "normalised_text": "Water pipeline leakage near Narsi.",
            "language": "en",
            "category_id": "C003",
            "broad_location_taluka": "Naigaon",
            "broad_location_locality": "Narsi",
            "urgency": "high",
            "confidence": 0.92,
            "citizen_confirmed": True,
            "agent_name": "action_agent",
            "model_version": "gemini-2.5-flash",
        },
    )
    assert created.status_code == 201
    body = created.json()
    assert body["department_id"] == "D002"
    assert body["status"] == "ASSIGNED"
    assert body["policy_decision"] == "AUTO_ELIGIBLE"
    assert body["sensitive"] is False
    assert body["due_at"] is not None

    # Idempotency retry returns same grievance
    retry = client.post(
        "/api/grievances",
        headers={**ai_hdr, "Idempotency-Key": "idem-routine-1"},
        json={
            "citizen_session_id": "sess-100",
            "original_text": "Pipeline leaking near Narsi.",
            "normalised_text": "Water pipeline leakage near Narsi.",
            "language": "en",
            "category_id": "C003",
            "broad_location_taluka": "Naigaon",
            "broad_location_locality": "Narsi",
            "urgency": "high",
            "confidence": 0.92,
            "citizen_confirmed": True,
        },
    )
    assert retry.json()["public_reference"] == body["public_reference"]

    audits = client.get(f"/api/audit-logs?entity_id={body['grievance_id']}", headers=officer_hdr).json()
    assert len(audits) >= 1
    assert audits[0]["actor_type"] == "AI_SYSTEM"
    assert audits[0]["agent_name"] == "action_agent"
    assert audits[0]["model_version"] == "gemini-2.5-flash"
    assert audits[0]["confidence"] == 0.92


def test_sensitive_case_masking_and_ai_auto_close_hard_block(isolated_client):
    client, _ = isolated_client
    citizen_hdr = _auth_header("CITIZEN", "citizen_2", session_id="sess-sens-1")
    other_citizen_hdr = _auth_header("CITIZEN", "citizen_3", session_id="sess-other")
    ai_hdr = _auth_header("AI_SYSTEM", "action_agent")
    reviewer_hdr = _auth_header("HUMAN_REVIEWER", "reviewer_wcd")

    created = client.post(
        "/api/grievances",
        headers=citizen_hdr,
        json={
            "citizen_session_id": "sess-sens-1",
            "original_text": "Confidential women safety concern near Vazirabad.",
            "normalised_text": "Confidential women safety concern near Vazirabad.",
            "language": "en",
            "category_id": "C017",
            "broad_location_taluka": "Nanded",
            "broad_location_locality": "Vazirabad",
            "urgency": "high",
            "confidence": 0.95,
            "citizen_confirmed": True,
        },
    )
    assert created.status_code == 201
    case = created.json()
    assert case["sensitive"] is True
    assert case["identity_hiding"] is True
    assert case["auto_close_blocked"] is True
    assert case["status"] == "HUMAN_REVIEW"
    assert case["broad_location_locality"] == "Protected (Identity Masked)"
    assert case["citizen_session_display"] == "Identity Masked (Policy Protected)"
    assert "Vazirabad" not in case["notifications"][0]["payload_redacted"]

    # Another citizen cannot read this case
    assert client.get(f"/api/grievances/{case['public_reference']}", headers=other_citizen_hdr).status_code == 403

    # AI_SYSTEM must be hard-blocked from resolving or closing a sensitive case
    for forbidden_status in ("RESOLVED", "CLOSED"):
        blocked = client.patch(
            f"/api/grievances/{case['public_reference']}/status",
            headers=ai_hdr,
            json={
                "status": forbidden_status,
                "reason": "Automated closure attempt",
                "agent_name": "action_agent",
                "model_version": "gemini-2.5-flash",
                "confidence": 0.99,
            },
        )
        assert blocked.status_code == 403
        assert "SENSITIVE_CASE_CANNOT_BE_AUTO_CLOSED" in blocked.json()["detail"]

    # Reviewer sees task and records decision
    reviews = client.get("/api/reviews", headers=reviewer_hdr).json()
    assert len(reviews) == 1
    assert reviews[0]["auto_close_blocked"] is True
    decision = client.post(
        f"/api/reviews/{reviews[0]['review_id']}/decision",
        headers=reviewer_hdr,
        json={"decision": "APPROVED", "reason": "Verified confidential intake; routed to protected cell."},
    )
    assert decision.status_code == 200
    assert decision.json()["decision"] == "APPROVED"

    # Confirm blocked AI attempt was audited
    audits = client.get(f"/api/audit-logs?entity_id={case['grievance_id']}", headers=reviewer_hdr).json()
    assert any(a["action"] == "ATTEMPT_AUTO_CLOSE_SENSITIVE" and a["result"] == "BLOCKED" for a in audits)


def test_duplicate_incident_linking_preserves_individual_tickets_and_timelines(isolated_client):
    client, _ = isolated_client
    ai_hdr = _auth_header("AI_SYSTEM", "duplicate_agent")
    officer_hdr = _auth_header("OFFICER", "officer_1")

    g1 = client.post(
        "/api/grievances",
        headers=ai_hdr,
        json={
            "citizen_session_id": "sess-dup-1",
            "original_text": "Drain blocked near Lahan.",
            "normalised_text": "Drain blocked near Lahan.",
            "language": "en",
            "category_id": "C008",
            "broad_location_taluka": "Ardhapur",
            "broad_location_locality": "Lahan",
            "urgency": "high",
            "confidence": 0.90,
            "citizen_confirmed": True,
        },
    ).json()

    g2 = client.post(
        "/api/grievances",
        headers=ai_hdr,
        json={
            "citizen_session_id": "sess-dup-2",
            "original_text": "Overflowing drain in Lahan.",
            "normalised_text": "Overflowing drain in Lahan.",
            "language": "en",
            "category_id": "C008",
            "broad_location_taluka": "Ardhapur",
            "broad_location_locality": "Lahan",
            "urgency": "high",
            "confidence": 0.88,
            "citizen_confirmed": True,
        },
    ).json()

    linked = client.post(
        "/api/incidents/link",
        headers=ai_hdr,
        json={
            "primary_id_or_ref": g1["public_reference"],
            "duplicate_id_or_ref": g2["public_reference"],
            "similarity_score": 0.91,
            "explanation": "Same drainage issue in Lahan within active window.",
        },
    )
    assert linked.status_code == 200
    inc = linked.json()
    assert set(inc["linked_references"]) == {g1["public_reference"], g2["public_reference"]}

    # Transition g1 only; g2 keeps its independent status & history
    client.patch(
        f"/api/grievances/{g1['public_reference']}/status",
        headers=officer_hdr,
        json={"status": "IN_PROGRESS", "reason": "Crew dispatched to Lahan."},
    )
    g1_after = client.get(f"/api/grievances/{g1['public_reference']}", headers=officer_hdr).json()
    g2_after = client.get(f"/api/grievances/{g2['public_reference']}", headers=officer_hdr).json()
    assert g1_after["status"] == "IN_PROGRESS"
    assert g2_after["status"] == "ASSIGNED"
    assert len(g1_after["status_history"]) > len(g2_after["status_history"])


def test_low_confidence_and_unresolved_category_route_to_human_review(isolated_client):
    client, _ = isolated_client
    ai_hdr = _auth_header("AI_SYSTEM", "intake_agent")

    low_conf = client.post(
        "/api/grievances",
        headers=ai_hdr,
        json={
            "citizen_session_id": "sess-low-1",
            "original_text": "Unclear complaint wording.",
            "normalised_text": "Unclear complaint wording.",
            "language": "en",
            "category_id": "C001",
            "broad_location_taluka": "Nanded",
            "broad_location_locality": "Taroda",
            "urgency": "medium",
            "confidence": 0.50,
            "citizen_confirmed": True,
        },
    ).json()
    assert low_conf["status"] == "HUMAN_REVIEW"
    assert "LOW_CONFIDENCE" in low_conf["policy_reason_codes"]

    unresolved = client.post(
        "/api/grievances",
        headers=ai_hdr,
        json={
            "citizen_session_id": "sess-unres-1",
            "original_text": "Unmapped category request.",
            "normalised_text": "Unmapped category request.",
            "language": "en",
            "category_id": "C999",
            "broad_location_taluka": "Nanded",
            "broad_location_locality": "Taroda",
            "urgency": "low",
            "confidence": 0.90,
            "citizen_confirmed": True,
        },
    ).json()
    assert unresolved["status"] == "HUMAN_REVIEW"
    assert "CATEGORY_UNRESOLVED" in unresolved["policy_reason_codes"]
