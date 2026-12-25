import base64
from pathlib import Path
import secrets
import sys
from types import SimpleNamespace

from fastapi.testclient import TestClient
import pytest
from sqlalchemy.orm import sessionmaker

PROJECT_ROOT = Path(__file__).resolve().parents[1]
BACKEND_DIR = PROJECT_ROOT / "backend"
SCRIPTS_DIR = PROJECT_ROOT / "scripts"
for p in (str(BACKEND_DIR), str(SCRIPTS_DIR)):
    if p not in sys.path:
        sys.path.insert(0, p)

from app.core.config import DEFAULT_RAW_DIR, Settings  # noqa: E402
from app.core.security import ActorContext, create_access_token  # noqa: E402
from app.db.base import Base  # noqa: E402
from app.db.models import AuditEvent, HumanReview  # noqa: E402
from app.db.session import build_engine, get_db  # noqa: E402
from app.main import create_application  # noqa: E402
from app.services.audit_service import write_audit_event  # noqa: E402
from app.services.grievance_service import (  # noqa: E402
    create_confirmed_grievance,
    link_grievances_to_incident,
)
from import_data import import_data  # noqa: E402


@pytest.fixture()
def m1_security_client(tmp_path: Path):
    db_file = tmp_path / "m1_security.db"
    db_url = f"sqlite:///{db_file.as_posix()}"
    import_data(raw_dir=DEFAULT_RAW_DIR, database_url=db_url)
    engine = build_engine(database_url=db_url)
    Base.metadata.create_all(bind=engine)
    TestingSession = sessionmaker(bind=engine, autoflush=False, autocommit=False, future=True)

    auth_secret = "m1-test-signing-secret-" + secrets.token_hex(16)
    test_settings = Settings(
        app_env="development",
        database_url="",
        auth_secret_key=auth_secret,
        checkpoint_encryption_key=base64.urlsafe_b64encode(secrets.token_bytes(32)).decode("ascii"),
        confidence_threshold=0.75,
        rate_limit_enabled=False,
        sla_sweep_enabled=False,
    )
    app = create_application(test_settings)

    def override_get_db():
        db = TestingSession()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as client:
        yield client, TestingSession, app, test_settings
    app.dependency_overrides.clear()
    engine.dispose()


def _hdr(
    role: str,
    actor_id: str,
    *,
    auth_secret: str,
    department_id: str | None = None,
    session_id: str | None = None,
) -> dict[str, str]:
    tok = create_access_token(
        actor_type=role,  # type: ignore[arg-type]
        actor_id=actor_id,
        department_id=department_id,
        session_id=session_id,
        auth_secret=auth_secret,
    )
    return {"Authorization": f"Bearer {tok}"}


def test_m1_sensitive_text_masking_across_endpoints(m1_security_client):
    client, TestingSession, _app, test_settings = m1_security_client
    secret = test_settings.resolved_auth_secret()

    cit_hdr = _hdr("CITIZEN", "cit-1", session_id="sess-m1-sens", auth_secret=secret)
    off_d017_hdr = _hdr("OFFICER", "off-d017", department_id="D017", auth_secret=secret)
    rev_hdr = _hdr("HUMAN_REVIEWER", "rev-m1", auth_secret=secret)
    sup_hdr = _hdr("SUPERVISOR", "sup-m1", auth_secret=secret)

    raw_secret_phrase = "Secret Street House 99 complainant Jane Doe 9911223344"
    normalised_secret_phrase = "Normalised secret statement Jane Doe at Secret Street House 99"
    ai_summary_secret = "AI summary noting Jane Doe at Secret Street House 99"

    with TestingSession() as db:
        g_sens = create_confirmed_grievance(
            db,
            actor=ActorContext(actor_type="CITIZEN", actor_id="cit-1", session_id="sess-m1-sens"),
            citizen_session_id="sess-m1-sens",
            original_text=raw_secret_phrase,
            normalised_text=normalised_secret_phrase,
            language="en",
            category_id="C017",
            broad_location_taluka="SecretTalukaHidden",
            broad_location_locality="SecretLocalityHidden",
            urgency="high",
            confidence=0.94,
            citizen_confirmed=True,
            ai_summary=ai_summary_secret,
        )
        g_sens2 = create_confirmed_grievance(
            db,
            actor=ActorContext(actor_type="CITIZEN", actor_id="cit-2", session_id="sess-m1-sens-2"),
            citizen_session_id="sess-m1-sens-2",
            original_text="Second confidential harassment statement hidden.",
            normalised_text="Second confidential harassment summary hidden.",
            language="en",
            category_id="C017",
            broad_location_taluka="SecretTalukaHidden",
            broad_location_locality="SecretLocalityHidden",
            urgency="high",
            confidence=0.93,
            citizen_confirmed=True,
            ai_summary="Hidden second summary.",
        )
        inc = link_grievances_to_incident(
            db,
            primary_id_or_ref=g_sens.public_reference,
            duplicate_id_or_ref=g_sens2.public_reference,
            similarity_score=0.9,
            explanation="Clustered confidential reports",
            actor=ActorContext(actor_type="SUPERVISOR", actor_id="sup-m1"),
        )
        sens_ref = g_sens.public_reference
        inc_id = inc.incident_id

    # Authorized D017 officer sees masked text, masked summary, and masked location on both list & detail
    off_detail = client.get(f"/api/grievances/{sens_ref}", headers=off_d017_hdr)
    assert off_detail.status_code == 200
    d_json = off_detail.json()
    assert d_json["original_text"] == "Protected (Identity Masked)"
    assert d_json["normalised_text"] == "Protected (Identity Masked)"
    assert d_json["ai_summary"] == "Protected (Identity Masked)"
    assert d_json["broad_location_taluka"] == "Protected (Identity Masked)"
    assert d_json["broad_location_locality"] == "Protected (Identity Masked)"
    assert "Secret Street House 99" not in str(d_json)
    assert "Jane Doe" not in str(d_json)
    assert "SecretLocalityHidden" not in str(d_json)

    off_list = client.get("/api/grievances", headers=off_d017_hdr)
    assert off_list.status_code == 200
    for row in off_list.json():
        assert row["original_text"] == "Protected (Identity Masked)"
        assert row["normalised_text"] == "Protected (Identity Masked)"
        assert row["ai_summary"] == "Protected (Identity Masked)"

    # Owning citizen cannot retrieve unmasked sensitive text through /grievances/{ref} either
    cit_detail = client.get(f"/api/grievances/{sens_ref}", headers=cit_hdr)
    assert cit_detail.status_code == 200
    assert cit_detail.json()["original_text"] == "Protected (Identity Masked)"
    assert cit_detail.json()["normalised_text"] == "Protected (Identity Masked)"
    assert cit_detail.json()["ai_summary"] == "Protected (Identity Masked)"

    # Alternative endpoints: history, incidents, supervisor dashboard do NOT leak sensitive details to OFFICER
    hist_resp = client.get("/api/grievances/history?limit=100", headers=off_d017_hdr)
    assert hist_resp.status_code == 200
    for h in hist_resp.json():
        if h["sensitive"] or h["identity_hiding"]:
            assert h["complaint_text"] == "Protected (Identity Masked)"
            assert h["broad_location_locality"] == "Protected (Identity Masked)"

    inc_off = client.get(f"/api/incidents/{inc_id}", headers=off_d017_hdr)
    assert inc_off.status_code == 200
    assert inc_off.json()["broad_location_locality"] == "Protected (Identity Masked)"
    assert "SecretLocalityHidden" not in str(inc_off.json())

    # HUMAN_REVIEWER and SUPERVISOR retain full access for authorized investigation
    for priv_hdr in (rev_hdr, sup_hdr):
        priv_detail = client.get(f"/api/grievances/{sens_ref}", headers=priv_hdr)
        assert priv_detail.status_code == 200
        pj = priv_detail.json()
        assert pj["original_text"] == raw_secret_phrase
        assert pj["normalised_text"] == normalised_secret_phrase
        assert pj["ai_summary"] == ai_summary_secret
        assert pj["broad_location_locality"] == "SecretLocalityHidden"


def test_m1_officer_and_ai_resolution_restrictions_and_human_review(m1_security_client):
    client, TestingSession, _app, test_settings = m1_security_client
    secret = test_settings.resolved_auth_secret()

    off_d017_hdr = _hdr("OFFICER", "off-d017", department_id="D017", auth_secret=secret)
    off_d002_hdr = _hdr("OFFICER", "off-d002", department_id="D002", auth_secret=secret)
    ai_hdr = _hdr("AI_SYSTEM", "workflow_engine", auth_secret=secret)
    rev_hdr = _hdr("HUMAN_REVIEWER", "rev-m1", auth_secret=secret)
    sup_hdr = _hdr("SUPERVISOR", "sup-m1", auth_secret=secret)

    with TestingSession() as db:
        g_sens = create_confirmed_grievance(
            db,
            actor=ActorContext(actor_type="CITIZEN", actor_id="cit-s", session_id="sess-s"),
            citizen_session_id="sess-s",
            original_text="Confidential harassment case awaiting human review.",
            normalised_text="Confidential harassment complaint.",
            language="en",
            category_id="C017",
            broad_location_taluka="Nanded",
            broad_location_locality="Zone 1",
            urgency="high",
            confidence=0.92,
            citizen_confirmed=True,
        )
        # Routine category routed to HUMAN_REVIEW due to low confidence (< 0.75)
        g_low_conf = create_confirmed_grievance(
            db,
            actor=ActorContext(actor_type="CITIZEN", actor_id="cit-lc", session_id="sess-lc"),
            citizen_session_id="sess-lc",
            original_text="Ambiguous water pipe issue near market.",
            normalised_text="Water pipe issue near market.",
            language="en",
            category_id="C003",
            broad_location_taluka="Mudkhed",
            broad_location_locality="Market",
            urgency="medium",
            confidence=0.45,
            citizen_confirmed=True,
        )
        sens_ref = g_sens.public_reference
        sens_id = g_sens.grievance_id
        lc_ref = g_low_conf.public_reference
        lc_id = g_low_conf.grievance_id

    # Neither OFFICER nor AI_SYSTEM may resolve/close sensitive or awaiting HUMAN_REVIEW grievances
    for hdr in (off_d017_hdr, ai_hdr):
        for target_status in ("RESOLVED", "CLOSED"):
            resp = client.patch(
                f"/api/grievances/{sens_ref}/status",
                headers=hdr,
                json={"status": target_status, "reason": "Unauthorized closure attempt."},
            )
            assert resp.status_code == 403

    # Even low-confidence non-sensitive HUMAN_REVIEW case cannot be closed by OFFICER before review approval
    assert (
        client.patch(
            f"/api/grievances/{lc_ref}/status",
            headers=off_d002_hdr,
            json={"status": "RESOLVED", "reason": "Skip review"},
        ).status_code
        == 403
    )

    # Even SUPERVISOR cannot resolve HUMAN_REVIEW without an APPROVED HumanReview decision first
    sup_direct_resolve = client.patch(
        f"/api/grievances/{lc_ref}/status",
        headers=sup_hdr,
        json={"status": "RESOLVED", "reason": "Skip mandatory review"},
    )
    assert sup_direct_resolve.status_code == 403
    assert "HUMAN_REVIEW_APPROVAL_REQUIRED" in sup_direct_resolve.json()["detail"]
    # Move low-conf case to IN_PROGRESS directly without review decision -> resolution STILL blocked by policy
    assert (
        client.patch(
            f"/api/grievances/{lc_ref}/status",
            headers=sup_hdr,
            json={"status": "IN_PROGRESS", "reason": "Inspecting"},
        ).status_code
        == 200
    )
    no_rev_resolve = client.patch(
        f"/api/grievances/{lc_ref}/status",
        headers=sup_hdr,
        json={"status": "RESOLVED", "reason": "Attempting resolution while review still PENDING"},
    )
    assert no_rev_resolve.status_code == 403
    assert "HUMAN_REVIEW_APPROVAL_REQUIRED" in no_rev_resolve.json()["detail"]

    # Authorized HUMAN_REVIEWER approves both tasks; decision audited cleanly
    reviews = client.get("/api/reviews", headers=rev_hdr).json()
    rev_sens = next(r for r in reviews if r["grievance_id"] == sens_id)
    rev_lc = next(r for r in reviews if r["grievance_id"] == lc_id)

    assert client.post(
        f"/api/reviews/{rev_sens['review_id']}/decision",
        headers=off_d017_hdr,
        json={"decision": "APPROVED", "reason": "Officer cannot approve own review"},
    ).status_code == 403

    assert (
        client.post(
            f"/api/reviews/{rev_sens['review_id']}/decision",
            headers=rev_hdr,
            json={"decision": "APPROVED", "reason": "Authorized reviewer verified sensitive complaint."},
        ).status_code
        == 200
    )
    assert (
        client.post(
            f"/api/reviews/{rev_lc['review_id']}/decision",
            headers=rev_hdr,
            json={"decision": "APPROVED", "reason": "Confirmed C003 water supply classification."},
        ).status_code
        == 200
    )

    # Even AFTER review approval, ordinary OFFICER and AI_SYSTEM are STILL barred from closing sensitive grievance
    assert (
        client.patch(
            f"/api/grievances/{sens_ref}/status",
            headers=off_d017_hdr,
            json={"status": "RESOLVED", "reason": "Officer closure attempt on sensitive case"},
        ).status_code
        == 403
    )
    assert (
        client.patch(
            f"/api/grievances/{sens_ref}/status",
            headers=ai_hdr,
            json={"status": "CLOSED", "reason": "AI closure attempt on sensitive case"},
        ).status_code
        == 403
    )

    # Authorized HUMAN_REVIEWER or SUPERVISOR may resolve after approval; low-conf routine case works
    assert (
        client.patch(
            f"/api/grievances/{lc_ref}/status",
            headers=off_d002_hdr,
            json={"status": "RESOLVED", "reason": "Pipeline leak fixed after human review confirmation."},
        ).status_code
        == 200
    )
    assert (
        client.patch(
            f"/api/grievances/{sens_ref}/status",
            headers=rev_hdr,
            json={"status": "RESOLVED", "reason": "Authorized Human Reviewer resolved confidential case."},
        ).status_code
        == 200
    )

    # Verify blocked attempts & review decisions are recorded in AuditEvent
    sup_audits = client.get(f"/api/audit-logs?entity_id={sens_id}", headers=sup_hdr).json()
    assert any(a["action"] == "ATTEMPT_UNAUTHORIZED_CLOSE_PROTECTED" and a["result"] == "BLOCKED" for a in sup_audits)
    assert any(a["action"] == "ATTEMPT_AUTO_CLOSE_SENSITIVE" and a["result"] == "BLOCKED" for a in sup_audits)


def test_m1_cross_department_and_audit_log_authorization(m1_security_client):
    client, TestingSession, app, test_settings = m1_security_client
    secret = test_settings.resolved_auth_secret()

    off_d001 = _hdr("OFFICER", "off-d001", department_id="D001", auth_secret=secret)
    off_d002 = _hdr("OFFICER", "off-d002", department_id="D002", auth_secret=secret)
    off_unscoped = _hdr("OFFICER", "off-unscoped", auth_secret=secret)
    sup_hdr = _hdr("SUPERVISOR", "sup-m1", auth_secret=secret)
    rev_hdr = _hdr("HUMAN_REVIEWER", "rev-m1", auth_secret=secret)

    with TestingSession() as db:
        g_d001 = create_confirmed_grievance(
            db,
            actor=ActorContext(actor_type="CITIZEN", actor_id="cit-1", session_id="sess-d1"),
            citizen_session_id="sess-d1",
            original_text="Road pothole in Ward 1.",
            normalised_text="Road pothole repair needed in Ward 1.",
            language="en",
            category_id="C001",  # D001
            broad_location_taluka="Nanded",
            broad_location_locality="Ward 1",
            urgency="high",
            confidence=0.92,
            citizen_confirmed=True,
        )
        g_d002 = create_confirmed_grievance(
            db,
            actor=ActorContext(actor_type="CITIZEN", actor_id="cit-2", session_id="sess-d2"),
            citizen_session_id="sess-d2",
            original_text="Water pipe burst in Ward 2.",
            normalised_text="Water pipeline burst in Ward 2.",
            language="en",
            category_id="C003",  # D002
            broad_location_taluka="Mudkhed",
            broad_location_locality="Ward 2",
            urgency="high",
            confidence=0.93,
            citizen_confirmed=True,
        )
        g_d002_b = create_confirmed_grievance(
            db,
            actor=ActorContext(actor_type="CITIZEN", actor_id="cit-3", session_id="sess-d2b"),
            citizen_session_id="sess-d2b",
            original_text="Water pressure lost near Ward 2 bus stop.",
            normalised_text="Water pressure outage near Ward 2.",
            language="en",
            category_id="C003",  # D002
            broad_location_taluka="Mudkhed",
            broad_location_locality="Ward 2",
            urgency="high",
            confidence=0.91,
            citizen_confirmed=True,
        )
        inc_d002 = link_grievances_to_incident(
            db,
            primary_id_or_ref=g_d002.public_reference,
            duplicate_id_or_ref=g_d002_b.public_reference,
            similarity_score=0.92,
            explanation="D002 cluster",
            actor=ActorContext(actor_type="SUPERVISOR", actor_id="sup-m1"),
        )
        # System-level / non-grievance audit event that officers must NOT see
        write_audit_event(
            db,
            actor_type="AI_SYSTEM",
            actor_id="intake_graph",
            action="INTAKE_WORKFLOW_STARTED",
            entity_type="intake_session",
            entity_id="req-internal-session-99",
            reasoning_summary="Internal intake trace",
            result="SUCCESS",
        )
        db.commit()
        ref_d1, id_d1 = g_d001.public_reference, g_d001.grievance_id
        ref_d2, id_d2 = g_d002.public_reference, g_d002.grievance_id
        inc_d2_id = inc_d002.incident_id

    # D001 officer only lists D001; rejected on D002 filter, detail, status, assign, incident, notifications
    list_d1 = client.get("/api/grievances", headers=off_d001)
    assert list_d1.status_code == 200
    assert [row["department_id"] for row in list_d1.json()] == ["D001"]
    assert client.get("/api/grievances?department_id=D002", headers=off_d001).status_code == 403
    assert client.get(f"/api/grievances/{ref_d2}", headers=off_d001).status_code == 403
    assert (
        client.patch(
            f"/api/grievances/{ref_d2}/status",
            headers=off_d001,
            json={"status": "IN_PROGRESS", "reason": "Unauthorized dept action"},
        ).status_code
        == 403
    )
    assert (
        client.patch(
            f"/api/grievances/{ref_d1}/assign",
            headers=off_d001,
            json={"department_id": "D002", "reason": "Unauthorized transfer"},
        ).status_code
        == 403
    )
    assert client.get(f"/api/incidents/{inc_d2_id}", headers=off_d001).status_code == 403

    # Authorized same-department workflow succeeds cleanly
    assert (
        client.patch(
            f"/api/grievances/{ref_d2}/status",
            headers=off_d002,
            json={"status": "IN_PROGRESS", "reason": "Authorized D002 dispatch."},
        ).status_code
        == 200
    )

    # Audit log authorization: ordinary officer is scoped cleanly, never unrestricted system-wide
    off_audits = client.get("/api/audit-logs", headers=off_d001).json()
    assert len(off_audits) >= 1
    assert all(evt["entity_type"] == "grievance" and evt["entity_id"] == id_d1 for evt in off_audits)
    assert client.get(f"/api/audit-logs?entity_id={id_d2}", headers=off_d001).status_code == 403
    assert (
        client.get("/api/audit-logs?entity_id=req-internal-session-99", headers=off_d001).status_code
        == 403
    )

    # Supervisor and Human Reviewer retain unrestricted audit visibility
    sup_audits = client.get("/api/audit-logs", headers=sup_hdr).json()
    rev_audits = client.get("/api/audit", headers=rev_hdr).json()
    assert any(evt["entity_type"] == "intake_session" for evt in sup_audits)
    assert any(evt["entity_id"] == id_d2 for evt in rev_audits)

    # In APP_ENV=production, an OFFICER token without department_id fails closed
    app.state.settings = Settings(
        app_env="production",
        database_url="",
        auth_secret_key=secret,
        checkpoint_encryption_key=test_settings.checkpoint_encryption_key,
    )
    assert client.get("/api/grievances", headers=off_unscoped).status_code == 403
    assert client.get("/api/audit-logs", headers=off_unscoped).status_code == 403
    assert client.get("/api/grievances", headers=sup_hdr).status_code == 200


def test_m1_database_unavailable_health_and_settings_isolation(tmp_path: Path):
    # 1. Local SQLite Settings(database_url="") must stay isolated from live .env DATABASE_URL
    isolated_cfg = Settings(app_env="development", database_url="")
    assert isolated_cfg.is_postgres_configured() is False
    assert isolated_cfg.resolved_database_url().startswith("sqlite:///")

    # 2. Simulate DB connection outage on /api/health and /api/health/ready
    secret_val = "m1-health-secret-never-expose"
    app_settings = Settings(
        app_env="development",
        database_url="",
        auth_secret_key=secret_val,
        chroma_persist_directory=str(tmp_path / "missing_chroma"),
        sla_model_path=str(tmp_path / "missing_model.joblib"),
    )
    app = create_application(app_settings)

    class _DownDb:
        bind = SimpleNamespace(dialect=SimpleNamespace(name="postgresql"))

        def execute(self, *_args, **_kwargs):
            raise RuntimeError("FATAL: postgresql://admin:SuperSecretPass@db.host/postgres down")

    app.dependency_overrides[get_db] = lambda: _DownDb()
    with TestClient(app, raise_server_exceptions=False) as client:
        liveness = client.get("/api/health")
        assert liveness.status_code == 503
        assert liveness.json()["status"] == "unavailable"
        assert liveness.json()["database"] == "unavailable"
        assert "SuperSecretPass" not in liveness.text
        assert "Traceback" not in liveness.text

        readiness = client.get("/api/health/ready")
        assert readiness.status_code == 503
        assert readiness.json()["status"] == "not_ready"
        assert readiness.json()["checks"]["database"]["status"] == "unavailable"
        assert "SuperSecretPass" not in readiness.text

    app.dependency_overrides.clear()
