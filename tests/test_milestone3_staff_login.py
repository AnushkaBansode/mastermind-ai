import base64
import json
import secrets
import sys
import time
from pathlib import Path

from fastapi import HTTPException
from fastapi.testclient import TestClient
import pytest
from sqlalchemy import select
from sqlalchemy.orm import sessionmaker

PROJECT_ROOT = Path(__file__).resolve().parents[1]
BACKEND_DIR = PROJECT_ROOT / "backend"
SCRIPTS_DIR = PROJECT_ROOT / "scripts"
for p in (str(BACKEND_DIR), str(SCRIPTS_DIR)):
    if p not in sys.path:
        sys.path.insert(0, p)

from app.core.config import DEFAULT_RAW_DIR, Settings  # noqa: E402
from app.core.security import (  # noqa: E402
    _b64url_decode,
    create_access_token,
    hash_password,
    verify_access_token,
)
from app.db.base import Base  # noqa: E402
from app.db.models import AuditEvent, CitizenAccount  # noqa: E402
from app.db.session import build_engine, get_db  # noqa: E402
from app.main import create_application  # noqa: E402
from import_data import import_data  # noqa: E402


def _make_key_b64() -> str:
    return base64.urlsafe_b64encode(secrets.token_bytes(32)).decode("ascii")


def _decode_jwt_claims(token: str) -> dict[str, object]:
    payload_segment = token.split(".")[1]
    return json.loads(_b64url_decode(payload_segment).decode("utf-8"))


def test_milestone3_staff_login_hardening_department_pinning_and_rbac(tmp_path: Path):
    db_file = tmp_path / "milestone3_staff_auth.db"
    db_url = f"sqlite:///{db_file.as_posix()}"
    import_data(raw_dir=DEFAULT_RAW_DIR, database_url=db_url)

    engine = build_engine(database_url=db_url)
    Base.metadata.create_all(bind=engine)
    TestingSession = sessionmaker(bind=engine, autoflush=False, autocommit=False, future=True)

    officer_pw = "Officer-M3!StrongPass"
    dept_sup_pw = "DeptSup-M3!StrongPass"
    reviewer_pw = "Reviewer-M3!StrongPass"
    district_admin_pw = "Collector-M3!StrongPass"
    citizen_pw = "Citizen-M3!StrongPass"

    with TestingSession() as db:
        db.add(
            CitizenAccount(
                account_id="acct-m3-cit-1",
                actor_id="cit-reg-m3test1",
                citizen_session_id="sess-reg-m3test1",
                full_name="M3 Citizen",
                email="citizen.m3@nanded.example.in",
                password_hash=hash_password(citizen_pw, iterations=50_000),
                preferred_language="en",
                is_active=True,
                is_verified=True,
            )
        )
        db.commit()

    staff_json = json.dumps(
        {
            "officer_water": {
                "username": "officer_water",
                "role": "OFFICER",
                "department_id": "D002",
                "password_hash": hash_password(officer_pw, iterations=50_000),
            },
            "sup_water": {
                "username": "sup_water",
                "role": "SUPERVISOR",
                "department_id": "D002",
                "password_hash": hash_password(dept_sup_pw, iterations=50_000),
            },
            "reviewer_nanded": {
                "username": "reviewer_nanded",
                "role": "HUMAN_REVIEWER",
                "password_hash": hash_password(reviewer_pw, iterations=50_000),
            },
            "collector_nanded": {
                "username": "collector_nanded",
                "role": "SUPERVISOR",
                "password_hash": hash_password(district_admin_pw, iterations=50_000),
            },
            "officer_missing_dept": {
                "username": "officer_missing_dept",
                "role": "OFFICER",
                "password_hash": hash_password(officer_pw, iterations=50_000),
            },
        }
    )

    prod_settings = Settings(
        app_env="production",
        database_url="",
        auth_secret_key="m3-staff-signing-secret-32bytes-key!",
        checkpoint_encryption_key=_make_key_b64(),
        staff_auth_credentials_json=staff_json,
        supervisor_login_password=hash_password("SharedSup-M3!Pass", iterations=50_000),
        rate_limit_enabled=True,
        auth_rate_limit_requests=60,
        auth_rate_limit_window_seconds=60,
        sla_sweep_enabled=False,
    )
    app = create_application(
        Settings(
            app_env="development",
            database_url=db_url,
            auth_secret_key=prod_settings.auth_secret_key,
            rate_limit_enabled=True,
            auth_rate_limit_requests=60,
            auth_rate_limit_window_seconds=60,
            sla_sweep_enabled=False,
        )
    )

    def override_db():
        with TestingSession() as db:
            yield db

    app.dependency_overrides[get_db] = override_db

    try:
        with TestClient(app) as client:
            app.state.settings = prod_settings

            # 0. Departments list endpoint works for landing dropdown
            depts = client.get("/api/departments")
            assert depts.status_code == 200
            assert len(depts.json()) == 20

            # 1. Department Officer login succeeds with server-pinned D002 and JWT claims
            off_resp = client.post(
                "/api/auth/login",
                json={"username": "officer_water", "password": officer_pw, "role": "OFFICER", "department_id": "D002"},
            )
            assert off_resp.status_code == 200
            assert off_resp.headers.get("Cache-Control") == "no-store"
            off_data = off_resp.json()
            assert off_data["actor_type"] == "OFFICER"
            assert off_data["actor_id"] == "officer_water"
            assert off_data["department_id"] == "D002"
            assert off_data["session_id"].startswith("staff-")
            assert off_data["auth_kind"] == "staff"

            off_claims = _decode_jwt_claims(off_data["access_token"])
            assert off_claims["sub"] == "officer_water"
            assert off_claims["role"] == "OFFICER"
            assert off_claims["dept"] == "D002"
            assert off_claims["sid"] == off_data["session_id"]
            assert int(off_claims["exp"]) > int(time.time())  # type: ignore[arg-type]

            off_hdr = {"Authorization": f"Bearer {off_data['access_token']}"}
            me_off = client.get("/api/auth/me", headers=off_hdr)
            assert me_off.status_code == 200
            assert me_off.json()["department_id"] == "D002"
            assert client.get("/api/grievances", headers=off_hdr).status_code == 200
            assert client.get("/api/grievances?department_id=D001", headers=off_hdr).status_code == 403
            assert client.get("/api/reviews", headers=off_hdr).status_code == 403
            assert client.post("/api/dashboard/sla-risk/sweep", headers=off_hdr).status_code == 403

            # 2. Department Supervisor login returns SUPERVISOR scoped to D002
            dsup_resp = client.post(
                "/api/auth/login",
                json={"username": "sup_water", "password": dept_sup_pw, "role": "SUPERVISOR"},
            )
            assert dsup_resp.status_code == 200
            assert dsup_resp.json()["actor_type"] == "SUPERVISOR"
            assert dsup_resp.json()["department_id"] == "D002"

            # 3. Human Reviewer login succeeds with HUMAN_REVIEWER role and reaches /api/reviews
            rev_resp = client.post(
                "/api/auth/login",
                json={"username": "reviewer_nanded", "password": reviewer_pw, "role": "HUMAN_REVIEWER"},
            )
            assert rev_resp.status_code == 200
            assert rev_resp.json()["actor_type"] == "HUMAN_REVIEWER"
            assert rev_resp.json()["department_id"] is None
            rev_hdr = {"Authorization": f"Bearer {rev_resp.json()['access_token']}"}
            assert client.get("/api/reviews", headers=rev_hdr).status_code == 200
            assert client.post("/api/dashboard/sla-risk/sweep", headers=rev_hdr).status_code == 403

            # 4. District Admin login succeeds as SUPERVISOR (department_id=None) and reaches SLA risk + audit logs
            adm_resp = client.post(
                "/api/auth/login",
                json={"username": "collector_nanded", "password": district_admin_pw, "role": "SUPERVISOR"},
            )
            assert adm_resp.status_code == 200
            assert adm_resp.json()["actor_type"] == "SUPERVISOR"
            assert adm_resp.json()["department_id"] is None
            adm_hdr = {"Authorization": f"Bearer {adm_resp.json()['access_token']}"}
            assert client.get("/api/dashboard/sla-risk", headers=adm_hdr).status_code == 200
            assert client.get("/api/audit-logs", headers=adm_hdr).status_code == 200
            assert client.post("/api/dashboard/sla-risk/sweep", headers=adm_hdr).status_code == 200

            # 5. Attempted department impersonation rejected (D001 vs pinned D002)
            dept_impersonate = client.post(
                "/api/auth/login",
                json={"username": "officer_water", "password": officer_pw, "role": "OFFICER", "department_id": "D001"},
            )
            assert dept_impersonate.status_code == 401
            assert dept_impersonate.json()["detail"] == "Invalid staff credentials."

            # Production shared supervisor fallback also rejects client-supplied department claims
            sup_client_dept = client.post(
                "/api/auth/login",
                json={"username": "arbitrary_sup", "password": "SharedSup-M3!Pass", "role": "SUPERVISOR", "department_id": "D001"},
            )
            assert sup_client_dept.status_code == 401

            # 6. Attempted role impersonation rejected
            role_impersonate = client.post(
                "/api/auth/login",
                json={"username": "officer_water", "password": officer_pw, "role": "SUPERVISOR"},
            )
            assert role_impersonate.status_code == 401

            # 7. Incorrect credentials, missing credentials, and invalid role selection rejected
            assert (
                client.post(
                    "/api/auth/login",
                    json={"username": "officer_water", "password": "wrong", "role": "OFFICER"},
                ).status_code
                == 401
            )
            assert client.post("/api/auth/login", json={"username": "", "password": "", "role": "OFFICER"}).status_code == 422
            for invalid_role in ("CITIZEN", "AI_SYSTEM", "COLLECTOR"):
                assert (
                    client.post(
                        "/api/auth/login",
                        json={"username": "someone", "password": officer_pw, "role": invalid_role},
                    ).status_code
                    == 422
                )

            # 8. Production OFFICER without server-pinned department_id fails safely with 503
            missing_dept_cfg = client.post(
                "/api/auth/login",
                json={"username": "officer_missing_dept", "password": officer_pw, "role": "OFFICER"},
            )
            assert missing_dept_cfg.status_code == 503

            # 9. Production shared-password OFFICER fallback without STAFF_AUTH_CREDENTIALS_JSON fails closed (503)
            shared_officer_only = Settings(
                app_env="production",
                auth_secret_key=prod_settings.auth_secret_key,
                officer_login_password=hash_password("UnsafeSharedOfficer!"),
            )
            app.state.settings = shared_officer_only
            shared_off_attempt = client.post(
                "/api/auth/login",
                json={"username": "random_person", "password": "UnsafeSharedOfficer!", "role": "OFFICER", "department_id": "D017"},
            )
            assert shared_off_attempt.status_code == 503
            app.state.settings = prod_settings

            # 10. Expired JWT rejected cleanly on /api/auth/me and protected routes
            expired_token = create_access_token(
                actor_type="OFFICER",
                actor_id="officer_water",
                department_id="D002",
                ttl_seconds=-10,
                auth_secret=prod_settings.resolved_auth_secret(),
            )
            assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {expired_token}"}).status_code == 401
            assert client.get("/api/grievances", headers={"Authorization": f"Bearer {expired_token}"}).status_code == 401

            # 11. Registered citizen login & anonymous citizen session remain unaffected
            cit_login = client.post(
                "/api/auth/citizen-login",
                json={"email": "citizen.m3@nanded.example.in", "password": citizen_pw},
            )
            assert cit_login.status_code == 200
            assert cit_login.json()["actor_type"] == "CITIZEN"
            assert cit_login.json()["auth_kind"] == "registered"

            anon_cit = client.post("/api/auth/citizen-session", json={"language_hint": "en"})
            assert anon_cit.status_code == 200
            assert anon_cit.json()["auth_kind"] == "anonymous"
    finally:
        engine.dispose()

    # 12. Verify audit events recorded without exposing passwords or tokens
    with TestingSession() as db:
        events = db.scalars(select(AuditEvent).where(AuditEvent.entity_type == "staff_auth")).all()
        actions = {e.action for e in events}
        assert "STAFF_LOGIN_SUCCESS" in actions
        assert "STAFF_LOGIN_FAILED" in actions
        for ev in events:
            assert officer_pw not in ev.reasoning_summary
            assert dept_sup_pw not in ev.reasoning_summary
            assert reviewer_pw not in ev.reasoning_summary
            assert district_admin_pw not in ev.reasoning_summary
