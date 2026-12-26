import base64
import secrets
import sys
from pathlib import Path
from unittest.mock import patch
from uuid import uuid4

from alembic import command as alembic_command
from alembic.config import Config as AlembicConfig
from fastapi.testclient import TestClient
import pytest
from sqlalchemy import inspect, select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, sessionmaker

PROJECT_ROOT = Path(__file__).resolve().parents[1]
BACKEND_DIR = PROJECT_ROOT / "backend"
SCRIPTS_DIR = PROJECT_ROOT / "scripts"
for p in (str(BACKEND_DIR), str(SCRIPTS_DIR)):
    if p not in sys.path:
        sys.path.insert(0, p)

from app.core.config import DEFAULT_RAW_DIR, Settings, settings  # noqa: E402
from app.core.security import hash_password, verify_access_token, verify_password  # noqa: E402
from app.db.base import Base  # noqa: E402
from app.db.models import AuditEvent, CitizenAccount  # noqa: E402
from app.db.session import build_engine, get_db  # noqa: E402
from app.main import create_application  # noqa: E402
from import_data import import_data  # noqa: E402


def _make_key_b64() -> str:
    return base64.urlsafe_b64encode(secrets.token_bytes(32)).decode("ascii")


def test_alembic_0005_citizen_registration_upgrade_and_downgrade_preserves_rows(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    mig_db_path = tmp_path / "alembic_m4.db"
    mig_db_url = f"sqlite:///{mig_db_path.as_posix()}"

    alembic_cfg = AlembicConfig(str(BACKEND_DIR / "alembic.ini"))
    alembic_cfg.set_main_option("script_location", str(BACKEND_DIR / "alembic"))
    alembic_cfg.set_main_option("sqlalchemy.url", mig_db_url)
    monkeypatch.setenv("DATABASE_URL", mig_db_url)
    monkeypatch.setattr(settings, "database_url", mig_db_url)
    monkeypatch.setattr(settings, "migration_database_url", "")

    alembic_command.upgrade(alembic_cfg, "0004_citizen_accounts")

    engine = build_engine(database_url=mig_db_url)
    TestingSession = sessionmaker(bind=engine, autoflush=False, autocommit=False, future=True)
    with TestingSession() as db:
        db.execute(
            text(
                """
                INSERT INTO citizen_accounts (
                    account_id, actor_id, citizen_session_id, full_name, email,
                    mobile_number, password_hash, preferred_language, is_active,
                    is_verified, last_login_at, created_at, updated_at
                ) VALUES (
                    :account_id, :actor_id, :citizen_session_id, :full_name, :email,
                    NULL, :password_hash, :preferred_language, :is_active,
                    :is_verified, NULL, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
                )
                """
            ),
            {
                "account_id": "acct-existing-m2",
                "actor_id": "cit-reg-existing1",
                "citizen_session_id": "sess-reg-existing1",
                "full_name": "Existing Citizen",
                "email": "existing.m2@nanded.example.in",
                "password_hash": hash_password("ExistingPass#1"),
                "preferred_language": "mr",
                "is_active": True,
                "is_verified": True,
            },
        )
        db.commit()

    alembic_command.upgrade(alembic_cfg, "head")
    cols = {c["name"] for c in inspect(engine).get_columns("citizen_accounts")}
    assert {"verification_status", "consent_accepted_at"}.issubset(cols)

    with TestingSession() as db:
        preserved = db.scalar(select(CitizenAccount).where(CitizenAccount.email == "existing.m2@nanded.example.in"))
        assert preserved is not None
        assert preserved.verification_status == "VERIFIED"
        assert preserved.is_verified is True

    alembic_command.downgrade(alembic_cfg, "0004_citizen_accounts")
    cols_down = {c["name"] for c in inspect(engine).get_columns("citizen_accounts")}
    assert "verification_status" not in cols_down
    assert "consent_accepted_at" not in cols_down

    alembic_command.upgrade(alembic_cfg, "head")
    assert {"verification_status", "consent_accepted_at"}.issubset(
        {c["name"] for c in inspect(engine).get_columns("citizen_accounts")}
    )
    engine.dispose()


def test_milestone4_citizen_registration_security_verification_and_login_flow(tmp_path: Path):
    db_file = tmp_path / "milestone4_register.db"
    db_url = f"sqlite:///{db_file.as_posix()}"
    import_data(raw_dir=DEFAULT_RAW_DIR, database_url=db_url)

    engine = build_engine(database_url=db_url)
    Base.metadata.create_all(bind=engine)
    TestingSession = sessionmaker(bind=engine, autoflush=False, autocommit=False, future=True)

    prod_settings = Settings(
        app_env="production",
        database_url="",
        auth_secret_key="m4-auth-secret-32bytes-minimum-key!",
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

            # 1-6. Input validation checks (invalid email, missing consent, weak password, mismatch)
            assert (
                client.post(
                    "/api/auth/register",
                    json={
                        "full_name": "Meera Kulkarni",
                        "email": "not-an-email",
                        "mobile_number": "9876543210",
                        "password": "CitizenPass#2026",
                        "confirm_password": "CitizenPass#2026",
                        "preferred_language": "mr",
                        "privacy_consent": True,
                    },
                ).status_code
                == 422
            )
            assert (
                client.post(
                    "/api/auth/register",
                    json={
                        "full_name": "Meera Kulkarni",
                        "email": "meera.m4@nanded.example.in",
                        "mobile_number": "9876543210",
                        "password": "weak",
                        "confirm_password": "weak",
                        "preferred_language": "mr",
                        "privacy_consent": True,
                    },
                ).status_code
                == 422
            )
            assert (
                client.post(
                    "/api/auth/register",
                    json={
                        "full_name": "Meera Kulkarni",
                        "email": "meera.m4@nanded.example.in",
                        "mobile_number": "9876543210",
                        "password": "CitizenPass#2026",
                        "confirm_password": "DifferentPass#2026",
                        "preferred_language": "mr",
                        "privacy_consent": True,
                    },
                ).status_code
                == 422
            )
            assert (
                client.post(
                    "/api/auth/register",
                    json={
                        "full_name": "Meera Kulkarni",
                        "email": "meera.m4@nanded.example.in",
                        "mobile_number": "9876543210",
                        "password": "CitizenPass#2026",
                        "confirm_password": "CitizenPass#2026",
                        "preferred_language": "mr",
                        "privacy_consent": False,
                    },
                ).status_code
                == 422
            )

            # 10-11. Attempted privileged-role / verified injection must be rejected with zero DB account created
            for tampered in (
                {"role": "SUPERVISOR"},
                {"actor_type": "OFFICER"},
                {"department_id": "D001"},
                {"is_verified": True},
            ):
                resp = client.post(
                    "/api/auth/register",
                    json={
                        "full_name": "Privilege Probe",
                        "email": "probe@nanded.example.in",
                        "mobile_number": "9876543210",
                        "password": "CitizenPass#2026",
                        "confirm_password": "CitizenPass#2026",
                        "preferred_language": "en",
                        "privacy_consent": True,
                        **tampered,
                    },
                )
                assert resp.status_code == 422

            with TestingSession() as db:
                assert db.scalar(select(CitizenAccount).where(CitizenAccount.email == "probe@nanded.example.in")) is None

            # 7-9, 14. Successful registration stores hashed password, truthful PENDING_VERIFICATION, consent_accepted_at
            citizen_pw = "CitizenPass#2026"
            reg_resp = client.post(
                "/api/auth/register",
                json={
                    "full_name": "Meera Kulkarni",
                    "email": "  MEERA.M4@nanded.example.in ",
                    "mobile_number": "9876543210",
                    "password": citizen_pw,
                    "confirm_password": citizen_pw,
                    "preferred_language": "mr",
                    "privacy_consent": True,
                },
            )
            assert reg_resp.status_code == 201
            assert reg_resp.headers.get("Cache-Control") == "no-store"
            reg_data = reg_resp.json()
            assert reg_data["actor_type"] == "CITIZEN"
            assert reg_data["actor_id"].startswith("cit-reg-")
            assert reg_data["citizen_session_id"].startswith("sess-reg-")
            assert reg_data["preferred_language"] == "mr"
            assert reg_data["is_active"] is True
            assert reg_data["is_verified"] is False
            assert reg_data["verification_status"] == "PENDING_VERIFICATION"
            assert reg_data["verification_required"] is True
            assert reg_data["verification_provider"] == "none"
            assert "password" not in reg_data
            assert "password_hash" not in reg_data

            # Second registration produces unique actor_id and session_id
            reg2_resp = client.post(
                "/api/auth/register",
                json={
                    "full_name": "Aarav Deshmukh",
                    "email": "aarav.m4@nanded.example.in",
                    "mobile_number": "9811122233",
                    "password": "AnotherPass#2026",
                    "confirm_password": "AnotherPass#2026",
                    "preferred_language": "hi",
                    "privacy_consent": True,
                },
            )
            assert reg2_resp.status_code == 201
            assert reg2_resp.json()["actor_id"] != reg_data["actor_id"]
            assert reg2_resp.json()["citizen_session_id"] != reg_data["citizen_session_id"]

            # 2. Duplicate email rejected cleanly with 409 Conflict
            dup_resp = client.post(
                "/api/auth/register",
                json={
                    "full_name": "Meera Duplicate",
                    "email": "meera.m4@nanded.example.in",
                    "mobile_number": "9876543210",
                    "password": citizen_pw,
                    "confirm_password": citizen_pw,
                    "preferred_language": "en",
                    "privacy_consent": True,
                },
            )
            assert dup_resp.status_code == 409

            # Verify DB persistence & PBKDF2 hashing
            with TestingSession() as db:
                row = db.scalar(select(CitizenAccount).where(CitizenAccount.email == "meera.m4@nanded.example.in"))
                assert row is not None
                assert row.password_hash.startswith("pbkdf2_sha256$")
                assert row.password_hash != citizen_pw
                assert verify_password(citizen_pw, row.password_hash) is True
                assert row.is_verified is False
                assert row.verification_status == "PENDING_VERIFICATION"
                assert row.consent_accepted_at is not None

            # 14. Milestone 2 login still rejects unverified accounts (no weakening!)
            unverified_login = client.post(
                "/api/auth/citizen-login",
                json={"email": "meera.m4@nanded.example.in", "password": citizen_pw},
            )
            assert unverified_login.status_code == 401

            # 15. Once eligible (verified), registered account logs in seamlessly via Milestone 2
            with TestingSession() as db:
                row = db.scalar(select(CitizenAccount).where(CitizenAccount.email == "meera.m4@nanded.example.in"))
                assert row is not None
                row.is_verified = True
                row.verification_status = "VERIFIED"
                db.commit()

            ok_login = client.post(
                "/api/auth/citizen-login",
                json={"email": "meera.m4@nanded.example.in", "password": citizen_pw, "language_hint": "mr"},
            )
            assert ok_login.status_code == 200
            login_data = ok_login.json()
            assert login_data["actor_type"] == "CITIZEN"
            assert login_data["actor_id"] == reg_data["actor_id"]
            assert login_data["session_id"] == reg_data["citizen_session_id"]
            assert login_data["auth_kind"] == "registered"

            claims = verify_access_token(
                login_data["access_token"],
                auth_secret=prod_settings.resolved_auth_secret(),
            )
            assert claims.actor_type == "CITIZEN"
            assert claims.actor_id == reg_data["actor_id"]
            hdr = {"Authorization": f"Bearer {login_data['access_token']}"}
            assert client.get("/api/auth/me", headers=hdr).status_code == 200
            assert client.get("/api/grievances", headers=hdr).status_code == 403

            # 12. IntegrityError race condition on insert flush maps safely to 409 Conflict
            orig_flush = Session.flush
            flush_calls = 0

            def _fail_first_flush(self_session: Session, *args, **kwargs):
                nonlocal flush_calls
                flush_calls += 1
                if flush_calls == 1:
                    raise IntegrityError(
                        "INSERT",
                        {},
                        Exception("UNIQUE constraint failed: citizen_accounts.email"),
                    )
                return orig_flush(self_session, *args, **kwargs)

            with patch.object(Session, "flush", autospec=True, side_effect=_fail_first_flush):
                race_resp = client.post(
                    "/api/auth/register",
                    json={
                        "full_name": "Race Test",
                        "email": "race@nanded.example.in",
                        "mobile_number": "9822233344",
                        "password": citizen_pw,
                        "confirm_password": citizen_pw,
                        "preferred_language": "en",
                        "privacy_consent": True,
                    },
                )
                assert race_resp.status_code == 409

            # 13. Audit events exist with zero passwords, emails, or mobile numbers
            with TestingSession() as db:
                events = db.scalars(
                    select(AuditEvent).where(
                        AuditEvent.action.in_(["CITIZEN_REGISTRATION_CREATED", "CITIZEN_REGISTRATION_REJECTED"])
                    )
                ).all()
                assert len(events) >= 3
                for ev in events:
                    text_blob = f"{ev.actor_id} {ev.entity_id} {ev.reasoning_summary}"
                    assert citizen_pw not in text_blob
                    assert "meera.m4@nanded.example.in" not in text_blob
                    assert "9876543210" not in text_blob

            # 16. Anonymous citizen session still works
            anon_resp = client.post("/api/auth/citizen-session", json={"language_hint": "en"})
            assert anon_resp.status_code == 200
            assert anon_resp.json()["auth_kind"] == "anonymous"

            # 17. Existing staff login still works
            sup_resp = client.post(
                "/api/auth/login",
                json={"username": "sup_district", "password": "supervisor-secret-pass", "role": "SUPERVISOR"},
            )
            assert sup_resp.status_code == 200
            assert sup_resp.json()["actor_type"] == "SUPERVISOR"
            assert sup_resp.json()["auth_kind"] == "staff"
    finally:
        app.dependency_overrides.clear()
        engine.dispose()
