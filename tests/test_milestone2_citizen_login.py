import base64
import secrets
import sys
from pathlib import Path
from uuid import uuid4

from alembic import command as alembic_command
from alembic.config import Config as AlembicConfig
from fastapi.testclient import TestClient
import pytest
from sqlalchemy import inspect, select
from sqlalchemy.orm import sessionmaker

PROJECT_ROOT = Path(__file__).resolve().parents[1]
BACKEND_DIR = PROJECT_ROOT / "backend"
SCRIPTS_DIR = PROJECT_ROOT / "scripts"
for p in (str(BACKEND_DIR), str(SCRIPTS_DIR)):
    if p not in sys.path:
        sys.path.insert(0, p)

from app.core.config import DEFAULT_RAW_DIR, Settings, settings  # noqa: E402
from app.core.security import hash_password, verify_access_token  # noqa: E402
from app.db.base import Base  # noqa: E402
from app.db.models import AuditEvent, CitizenAccount  # noqa: E402
from app.db.session import build_engine, get_db  # noqa: E402
from app.main import create_application  # noqa: E402
from import_data import import_data  # noqa: E402


def _make_key_b64() -> str:
    return base64.urlsafe_b64encode(secrets.token_bytes(32)).decode("ascii")


def test_alembic_0004_citizen_accounts_upgrade_and_downgrade(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    mig_db_path = tmp_path / "alembic_m2.db"
    mig_db_url = f"sqlite:///{mig_db_path.as_posix()}"

    alembic_cfg = AlembicConfig(str(BACKEND_DIR / "alembic.ini"))
    alembic_cfg.set_main_option("script_location", str(BACKEND_DIR / "alembic"))
    alembic_cfg.set_main_option("sqlalchemy.url", mig_db_url)
    monkeypatch.setenv("DATABASE_URL", mig_db_url)
    monkeypatch.setattr(settings, "database_url", mig_db_url)
    monkeypatch.setattr(settings, "migration_database_url", "")

    alembic_command.upgrade(alembic_cfg, "head")

    engine = build_engine(database_url=mig_db_url)
    inspector = inspect(engine)
    assert "citizen_accounts" in inspector.get_table_names()
    cols = {c["name"] for c in inspector.get_columns("citizen_accounts")}
    assert {
        "account_id",
        "actor_id",
        "citizen_session_id",
        "email",
        "password_hash",
        "preferred_language",
        "is_active",
        "is_verified",
        "last_login_at",
    }.issubset(cols)
    idx_names = {idx["name"] for idx in inspector.get_indexes("citizen_accounts")}
    assert "ix_citizen_accounts_email" in idx_names

    alembic_command.downgrade(alembic_cfg, "0003_production_indexes")
    inspector_after = inspect(engine)
    assert "citizen_accounts" not in inspector_after.get_table_names()
    alembic_command.upgrade(alembic_cfg, "head")
    assert "citizen_accounts" in inspect(engine).get_table_names()
    engine.dispose()


def test_registered_citizen_login_security_rbac_and_anonymous_distinction(tmp_path: Path):
    db_file = tmp_path / "milestone2_citizen_login.db"
    db_url = f"sqlite:///{db_file.as_posix()}"
    import_data(raw_dir=DEFAULT_RAW_DIR, database_url=db_url)

    engine = build_engine(database_url=db_url)
    Base.metadata.create_all(bind=engine)
    TestingSession = sessionmaker(bind=engine, autoflush=False, autocommit=False, future=True)

    active_pw = "CitizenPass#2026"
    inactive_pw = "InactivePass#2026"
    unverified_pw = "UnverifiedPass#2026"

    with TestingSession() as db:
        db.add_all(
            [
                CitizenAccount(
                    account_id=str(uuid4()),
                    actor_id="cit-reg-active001",
                    citizen_session_id="sess-reg-active001",
                    full_name="Meera Kulkarni",
                    email="meera@nanded.example.in",
                    mobile_number="9876543210",
                    password_hash=hash_password(active_pw),
                    preferred_language="mr",
                    is_active=True,
                    is_verified=True,
                ),
                CitizenAccount(
                    account_id=str(uuid4()),
                    actor_id="cit-reg-inactive1",
                    citizen_session_id="sess-reg-inactive1",
                    full_name="Inactive Citizen",
                    email="inactive@nanded.example.in",
                    password_hash=hash_password(inactive_pw),
                    preferred_language="en",
                    is_active=False,
                    is_verified=True,
                ),
                CitizenAccount(
                    account_id=str(uuid4()),
                    actor_id="cit-reg-unverif1",
                    citizen_session_id="sess-reg-unverif1",
                    full_name="Unverified Citizen",
                    email="unverified@nanded.example.in",
                    password_hash=hash_password(unverified_pw),
                    preferred_language="hi",
                    is_active=True,
                    is_verified=False,
                ),
            ]
        )
        db.commit()

    prod_settings = Settings(
        app_env="production",
        database_url="",
        auth_secret_key="m2-auth-secret-32bytes-minimum-key!",
        checkpoint_encryption_key=_make_key_b64(),
        officer_login_password="officer-secret-pass",
        supervisor_login_password="supervisor-secret-pass",
        human_reviewer_login_password="reviewer-secret-pass",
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
            # 1. Successful registered citizen login (normalizes uppercase/whitespace email)
            ok_resp = client.post(
                "/api/auth/citizen-login",
                json={"email": "  MEERA@nanded.example.in ", "password": active_pw, "language_hint": "mr"},
            )
            assert ok_resp.status_code == 200
            assert ok_resp.headers.get("Cache-Control") == "no-store"
            ok_data = ok_resp.json()
            assert ok_data["actor_type"] == "CITIZEN"
            assert ok_data["actor_id"] == "cit-reg-active001"
            assert ok_data["session_id"] == "sess-reg-active001"
            assert ok_data["department_id"] is None
            assert ok_data["auth_kind"] == "registered"
            assert ok_data["preferred_language"] == "mr"

            claims = verify_access_token(
                ok_data["access_token"],
                auth_secret=prod_settings.resolved_auth_secret(),
            )
            assert claims.actor_type == "CITIZEN"
            assert claims.actor_id == "cit-reg-active001"
            assert claims.session_id == "sess-reg-active001"

            cit_hdr = {"Authorization": f"Bearer {ok_data['access_token']}"}
            me_resp = client.get("/api/auth/me", headers=cit_hdr)
            assert me_resp.status_code == 200
            assert me_resp.json()["actor_type"] == "CITIZEN"
            assert me_resp.json()["actor_id"] == "cit-reg-active001"

            # 2. Protected citizen route works (create/view grievance scoped to citizen_session_id)
            create_resp = client.post(
                "/api/grievances",
                headers=cit_hdr,
                json={
                    "citizen_session_id": "sess-reg-active001",
                    "original_text": "Streetlight failure near Vazirabad Chowk for three nights.",
                    "normalised_text": "Streetlight failure near Vazirabad Chowk for three nights.",
                    "language": "en",
                    "category_id": "C001",
                    "broad_location_taluka": "Nanded",
                    "broad_location_locality": "Vazirabad",
                    "urgency": "medium",
                    "confidence": 0.92,
                    "citizen_confirmed": True,
                },
            )
            assert create_resp.status_code == 201
            pub_ref = create_resp.json()["public_reference"]
            assert client.get(f"/api/grievances/{pub_ref}", headers=cit_hdr).status_code == 200

            # 3. Registered citizen blocked from all staff/privileged endpoints (RBAC)
            assert client.get("/api/grievances", headers=cit_hdr).status_code == 403
            assert client.get("/api/reviews", headers=cit_hdr).status_code == 403
            assert client.get("/api/dashboard/sla-risk", headers=cit_hdr).status_code == 403
            assert client.get("/api/audit-logs", headers=cit_hdr).status_code == 403

            # Attempted role escalation in payload cannot grant privileged role
            tampered_resp = client.post(
                "/api/auth/citizen-login",
                json={
                    "email": "meera@nanded.example.in",
                    "password": active_pw,
                    "role": "SUPERVISOR",
                    "actor_type": "SUPERVISOR",
                    "department_id": "D001",
                },
            )
            assert tampered_resp.status_code == 200
            assert tampered_resp.json()["actor_type"] == "CITIZEN"
            assert tampered_resp.json()["department_id"] is None

            # 4. Generic 401 across wrong password, unknown email, inactive account, unverified account
            wrong_pw = client.post(
                "/api/auth/citizen-login",
                json={"email": "meera@nanded.example.in", "password": "WrongPassword!"},
            )
            unknown_email = client.post(
                "/api/auth/citizen-login",
                json={"email": "nobody@nanded.example.in", "password": active_pw},
            )
            inactive_resp = client.post(
                "/api/auth/citizen-login",
                json={"email": "inactive@nanded.example.in", "password": inactive_pw},
            )
            unverified_resp = client.post(
                "/api/auth/citizen-login",
                json={"email": "unverified@nanded.example.in", "password": unverified_pw},
            )
            for err_resp in (wrong_pw, unknown_email, inactive_resp, unverified_resp):
                assert err_resp.status_code == 401
                assert err_resp.json()["detail"] == "Invalid citizen credentials or inactive account."

            # 5. Missing credentials or malformed email rejected with 422
            assert client.post("/api/auth/citizen-login", json={"email": "", "password": ""}).status_code == 422
            assert client.post(
                "/api/auth/citizen-login",
                json={"email": "not-an-email", "password": active_pw},
            ).status_code == 422

            # 6. Anonymous citizen session still works and remains distinct from registered citizen
            anon_resp = client.post("/api/auth/citizen-session", json={"language_hint": "hi"})
            assert anon_resp.status_code == 200
            anon_data = anon_resp.json()
            assert anon_data["actor_type"] == "CITIZEN"
            assert anon_data["auth_kind"] == "anonymous"
            assert anon_data["actor_id"].startswith("cit-")
            assert not anon_data["actor_id"].startswith("cit-reg-")
            assert anon_data["session_id"].startswith("sess-")
            assert not anon_data["session_id"].startswith("sess-reg-")
            # Anonymous citizen cannot access registered citizen's grievance
            assert (
                client.get(
                    f"/api/grievances/{pub_ref}",
                    headers={"Authorization": f"Bearer {anon_data['access_token']}"},
                ).status_code
                == 403
            )

            # 7. Existing staff login remains unaffected
            staff_resp = client.post(
                "/api/auth/login",
                json={"username": "sup_nanded", "password": "supervisor-secret-pass", "role": "SUPERVISOR"},
            )
            assert staff_resp.status_code == 200
            assert staff_resp.json()["actor_type"] == "SUPERVISOR"
    finally:
        engine.dispose()

    # 8. Verify audit trail recorded success & failures without exposing password/email PII
    with TestingSession() as db:
        stored_acct = db.scalar(select(CitizenAccount).where(CitizenAccount.email == "meera@nanded.example.in"))
        assert stored_acct is not None
        assert stored_acct.last_login_at is not None
        assert stored_acct.password_hash != active_pw
        assert stored_acct.password_hash.startswith("pbkdf2_sha256$")

        events = db.scalars(
            select(AuditEvent).where(AuditEvent.entity_type == "citizen_account")
        ).all()
        actions = {e.action for e in events}
        assert "CITIZEN_LOGIN_SUCCESS" in actions
        assert "CITIZEN_LOGIN_FAILED" in actions
        for ev in events:
            assert active_pw not in ev.reasoning_summary
            assert "meera@nanded.example.in" not in ev.reasoning_summary
            assert "meera@nanded.example.in" not in ev.entity_id
