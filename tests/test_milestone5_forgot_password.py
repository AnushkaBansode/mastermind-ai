import base64
from datetime import datetime, timedelta, timezone
import secrets
import sys
from pathlib import Path
from unittest.mock import patch
from urllib.parse import parse_qs, urlparse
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
from app.core.security import hash_password, hash_reset_token, verify_access_token, verify_password  # noqa: E402
from app.db.base import Base  # noqa: E402
from app.db.models import AuditEvent, CitizenAccount, CitizenPasswordResetToken  # noqa: E402
from app.db.session import build_engine, get_db  # noqa: E402
from app.main import create_application  # noqa: E402
from app.services.email_delivery_service import SmtpPasswordResetProvider  # noqa: E402
from import_data import import_data  # noqa: E402


def _make_key_b64() -> str:
    return base64.urlsafe_b64encode(secrets.token_bytes(32)).decode("ascii")


def test_alembic_0006_password_reset_tokens_upgrade_and_downgrade(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    mig_db_path = tmp_path / "alembic_m5.db"
    mig_db_url = f"sqlite:///{mig_db_path.as_posix()}"

    alembic_cfg = AlembicConfig(str(BACKEND_DIR / "alembic.ini"))
    alembic_cfg.set_main_option("script_location", str(BACKEND_DIR / "alembic"))
    alembic_cfg.set_main_option("sqlalchemy.url", mig_db_url)
    monkeypatch.setenv("DATABASE_URL", mig_db_url)
    monkeypatch.setattr(settings, "database_url", mig_db_url)
    monkeypatch.setattr(settings, "migration_database_url", "")

    alembic_command.upgrade(alembic_cfg, "0005_citizen_registration_fields")
    engine = build_engine(database_url=mig_db_url)
    TestingSession = sessionmaker(bind=engine, autoflush=False, autocommit=False, future=True)
    with TestingSession() as db:
        db.add(
            CitizenAccount(
                account_id="acct-keep-m5",
                actor_id="cit-reg-keepm5",
                citizen_session_id="sess-reg-keepm5",
                full_name="Preserved Citizen",
                email="preserve.m5@nanded.example.in",
                password_hash=hash_password("KeepPass#2026"),
                preferred_language="en",
                is_active=True,
                is_verified=True,
                verification_status="VERIFIED",
            )
        )
        db.commit()

    alembic_command.upgrade(alembic_cfg, "head")
    inspector = inspect(engine)
    assert "citizen_password_reset_tokens" in inspector.get_table_names()
    cols = {c["name"] for c in inspector.get_columns("citizen_password_reset_tokens")}
    assert {"id", "citizen_account_id", "token_hash", "created_at", "expires_at", "used_at"}.issubset(cols)
    idx_names = {idx["name"] for idx in inspector.get_indexes("citizen_password_reset_tokens")}
    assert {
        "ix_citizen_password_reset_tokens_citizen_account_id",
        "ix_citizen_password_reset_tokens_token_hash",
        "ix_citizen_password_reset_tokens_expires_at",
    }.issubset(idx_names)

    with TestingSession() as db:
        kept = db.scalar(select(CitizenAccount).where(CitizenAccount.email == "preserve.m5@nanded.example.in"))
        assert kept is not None

    alembic_command.downgrade(alembic_cfg, "0005_citizen_registration_fields")
    assert "citizen_password_reset_tokens" not in inspect(engine).get_table_names()

    alembic_command.upgrade(alembic_cfg, "head")
    assert "citizen_password_reset_tokens" in inspect(engine).get_table_names()
    engine.dispose()


def test_milestone5_forgot_password_delivery_token_security_and_reset_login_flow(tmp_path: Path):
    db_file = tmp_path / "milestone5_reset.db"
    db_url = f"sqlite:///{db_file.as_posix()}"
    import_data(raw_dir=DEFAULT_RAW_DIR, database_url=db_url)

    engine = build_engine(database_url=db_url)
    Base.metadata.create_all(bind=engine)
    TestingSession = sessionmaker(bind=engine, autoflush=False, autocommit=False, future=True)

    old_pw = "OldCitizen#2026"
    new_pw = "NewCitizen#2026"
    unver_new_pw = "UnverCitizen#2026"

    with TestingSession() as db:
        db.add_all(
            [
                CitizenAccount(
                    account_id="acct-m5-verified",
                    actor_id="cit-reg-m5ver1",
                    citizen_session_id="sess-reg-m5ver1",
                    full_name="Meera Kulkarni",
                    email="meera.m5@nanded.example.in",
                    mobile_number="9876543210",
                    password_hash=hash_password(old_pw),
                    preferred_language="mr",
                    is_active=True,
                    is_verified=True,
                    verification_status="VERIFIED",
                ),
                CitizenAccount(
                    account_id="acct-m5-unverified",
                    actor_id="cit-reg-m5unv1",
                    citizen_session_id="sess-reg-m5unv1",
                    full_name="Unverified Citizen",
                    email="unver.m5@nanded.example.in",
                    password_hash=hash_password(old_pw),
                    preferred_language="en",
                    is_active=True,
                    is_verified=False,
                    verification_status="PENDING_VERIFICATION",
                ),
            ]
        )
        db.commit()

    base_settings = Settings(
        app_env="production",
        database_url="",
        auth_secret_key="m5-auth-secret-32bytes-minimum-key!",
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
            auth_secret_key=base_settings.auth_secret_key,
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
            app.state.settings = base_settings

            # 1-2. Without SMTP env config, known and unknown emails return IDENTICAL truthful pending response (no enumeration / no leaked token)
            known_pending = client.post(
                "/api/auth/forgot-password",
                json={"email": "  MEERA.M5@nanded.example.in ", "role_hint": "CITIZEN"},
            )
            unknown_pending = client.post(
                "/api/auth/forgot-password",
                json={"email": "nobody@nanded.example.in", "role_hint": "CITIZEN"},
            )
            assert known_pending.status_code == 200
            assert unknown_pending.status_code == 200
            assert known_pending.headers.get("Cache-Control") == "no-store"
            assert known_pending.json() == unknown_pending.json()
            assert known_pending.json()["delivery_configured"] is False
            assert known_pending.json()["delivery_status"] == "pending_external_provider"
            assert known_pending.json()["provider"] == "none"

            # 13. Staff credential resets are strictly rejected (403)
            for staff_role in ("DEPARTMENT_OFFICER", "DEPARTMENT_SUPERVISOR", "HUMAN_REVIEWER", "DISTRICT_ADMIN"):
                staff_resp = client.post(
                    "/api/auth/forgot-password",
                    json={"email": "officer_water", "role_hint": staff_role},
                )
                assert staff_resp.status_code == 403

            # 3-4. With SMTP env configured, SmtpPasswordResetProvider dispatches email link cleanly while API returns generic response
            smtp_settings = Settings(
                app_env="production",
                database_url="",
                auth_secret_key=base_settings.auth_secret_key,
                checkpoint_encryption_key=base_settings.checkpoint_encryption_key,
                officer_login_password="officer-secret-pass",
                supervisor_login_password="supervisor-secret-pass",
                human_reviewer_login_password="reviewer-secret-pass",
                smtp_host="smtp.nanded.example.in",
                smtp_port=587,
                smtp_username="mailer",
                smtp_password="smtp-secret-value",
                smtp_from_email="no-reply@nanded.example.in",
                password_reset_base_url="https://portal.nanded.example.in/forgot-password",
                password_reset_token_ttl_seconds=1800,
                rate_limit_enabled=True,
                auth_rate_limit_requests=60,
                auth_rate_limit_window_seconds=60,
                sla_sweep_enabled=False,
            )
            app.state.settings = smtp_settings
            sent_messages: list[object] = []

            class _FakeSMTP:
                def __init__(self, host: str, port: int, timeout: int = 10) -> None:
                    self.host = host
                    self.port = port

                def __enter__(self):
                    return self

                def __exit__(self, exc_type, exc, tb):
                    return False

                def starttls(self) -> None:
                    return None

                def login(self, user: str, pwd: str) -> None:
                    return None

                def send_message(self, msg) -> None:
                    sent_messages.append(msg)

            assert SmtpPasswordResetProvider(smtp_settings).is_configured is True
            with patch("smtplib.SMTP", _FakeSMTP):
                smtp_ok = client.post(
                    "/api/auth/forgot-password",
                    json={"email": "meera.m5@nanded.example.in", "role_hint": "CITIZEN"},
                )
                smtp_unknown = client.post(
                    "/api/auth/forgot-password",
                    json={"email": "unknown.person@nanded.example.in", "role_hint": "CITIZEN"},
                )

            assert smtp_ok.status_code == 200
            assert smtp_ok.json() == smtp_unknown.json()
            assert smtp_ok.json()["delivery_configured"] is True
            assert smtp_ok.json()["delivery_status"] == "sent"
            assert smtp_ok.json()["provider"] == "smtp"
            assert len(sent_messages) == 1
            email_msg = sent_messages[0]
            body_text = email_msg.get_content()  # type: ignore[attr-defined]
            reset_url_line = [ln for ln in body_text.splitlines() if ln.startswith("https://portal.nanded.example.in/forgot-password")][0]
            raw_token = parse_qs(urlparse(reset_url_line).query)["token"][0]
            assert len(raw_token) >= 32
            assert raw_token not in smtp_ok.text

            # Token hash stored (never plaintext token); earlier unused token for same citizen invalidated
            with TestingSession() as db:
                tokens = db.scalars(
                    select(CitizenPasswordResetToken)
                    .where(CitizenPasswordResetToken.citizen_account_id == "acct-m5-verified")
                    .order_by(CitizenPasswordResetToken.created_at.asc())
                ).all()
                assert len(tokens) == 2
                assert tokens[0].used_at is not None
                assert tokens[1].used_at is None
                assert tokens[1].token_hash == hash_reset_token(raw_token)
                assert tokens[1].token_hash != raw_token

            # 7-9. Reject invalid token & weak password & confirmation mismatch
            assert (
                client.post(
                    "/api/auth/reset-password",
                    json={"token": "invalid-token-value-123456", "new_password": new_pw, "confirm_password": new_pw},
                ).status_code
                == 400
            )
            assert (
                client.post(
                    "/api/auth/reset-password",
                    json={"token": raw_token, "new_password": "weak", "confirm_password": "weak"},
                ).status_code
                == 422
            )
            assert (
                client.post(
                    "/api/auth/reset-password",
                    json={"token": raw_token, "new_password": new_pw, "confirm_password": "OtherPass#2026"},
                ).status_code
                == 422
            )

            # 5, 8. Reject expired reset token
            expired_raw = secrets.token_urlsafe(32)
            with TestingSession() as db:
                db.add(
                    CitizenPasswordResetToken(
                        id=str(uuid4()),
                        citizen_account_id="acct-m5-unverified",
                        token_hash=hash_reset_token(expired_raw),
                        created_at=datetime.now(timezone.utc) - timedelta(hours=2),
                        expires_at=datetime.now(timezone.utc) - timedelta(minutes=5),
                        used_at=None,
                    )
                )
                db.commit()
            expired_resp = client.post(
                "/api/auth/reset-password",
                json={"token": expired_raw, "new_password": unver_new_pw, "confirm_password": unver_new_pw},
            )
            assert expired_resp.status_code == 400
            assert "expired" in expired_resp.json()["detail"].lower()

            # 10-12. Successful password reset updates hash, rotates session ID, rejects old pw, logs in with new pw
            reset_resp = client.post(
                "/api/auth/reset-password",
                json={"token": raw_token, "new_password": new_pw, "confirm_password": new_pw},
            )
            assert reset_resp.status_code == 200
            assert reset_resp.headers.get("Cache-Control") == "no-store"
            assert reset_resp.json()["reset_completed"] is True
            assert reset_resp.json()["verification_required"] is False

            # 6. Single-use enforcement: replay of same token fails with 400
            replay_resp = client.post(
                "/api/auth/reset-password",
                json={"token": raw_token, "new_password": "AnotherPass#2026", "confirm_password": "AnotherPass#2026"},
            )
            assert replay_resp.status_code == 400

            with TestingSession() as db:
                updated_acct = db.scalar(select(CitizenAccount).where(CitizenAccount.account_id == "acct-m5-verified"))
                assert updated_acct is not None
                assert verify_password(new_pw, updated_acct.password_hash) is True
                assert verify_password(old_pw, updated_acct.password_hash) is False
                assert updated_acct.citizen_session_id != "sess-reg-m5ver1"
                assert updated_acct.is_verified is True

            # Old password rejected
            assert (
                client.post(
                    "/api/auth/citizen-login",
                    json={"email": "meera.m5@nanded.example.in", "password": old_pw},
                ).status_code
                == 401
            )
            # New password succeeds cleanly through Milestone 2 citizen login
            new_login = client.post(
                "/api/auth/citizen-login",
                json={"email": "meera.m5@nanded.example.in", "password": new_pw},
            )
            assert new_login.status_code == 200
            login_data = new_login.json()
            assert login_data["actor_type"] == "CITIZEN"
            assert login_data["auth_kind"] == "registered"
            claims = verify_access_token(login_data["access_token"], auth_secret=smtp_settings.resolved_auth_secret())
            assert claims.actor_id == "cit-reg-m5ver1"

            # Unverified citizen account password reset preserves is_verified=False (no weakening!)
            with patch("smtplib.SMTP", _FakeSMTP):
                unv_req = client.post(
                    "/api/auth/forgot-password",
                    json={"email": "unver.m5@nanded.example.in", "role_hint": "CITIZEN"},
                )
            assert unv_req.status_code == 200
            unv_url = [ln for ln in sent_messages[-1].get_content().splitlines() if ln.startswith("https://")][0]  # type: ignore[attr-defined]
            unv_token = parse_qs(urlparse(unv_url).query)["token"][0]
            unv_reset = client.post(
                "/api/auth/reset-password",
                json={"token": unv_token, "new_password": unver_new_pw, "confirm_password": unver_new_pw},
            )
            assert unv_reset.status_code == 200
            assert unv_reset.json()["verification_required"] is True
            assert (
                client.post(
                    "/api/auth/citizen-login",
                    json={"email": "unver.m5@nanded.example.in", "password": unver_new_pw},
                ).status_code
                == 401
            )

            # 15. Audit logs contain zero secrets, raw tokens, passwords, or email PII
            with TestingSession() as db:
                events = db.scalars(
                    select(AuditEvent).where(
                        AuditEvent.action.in_(
                            [
                                "CITIZEN_PASSWORD_RESET_REQUESTED",
                                "CITIZEN_PASSWORD_RESET_COMPLETED",
                                "CITIZEN_PASSWORD_RESET_FAILED",
                                "STAFF_PASSWORD_RESET_BLOCKED",
                            ]
                        )
                    )
                ).all()
                assert len(events) >= 6
                for ev in events:
                    blob = f"{ev.actor_id} {ev.entity_id} {ev.reasoning_summary}"
                    for sensitive in (raw_token, expired_raw, old_pw, new_pw, "meera.m5@nanded.example.in", "smtp-secret-value"):
                        assert sensitive not in blob

            # 17-18. Anonymous citizen session & existing staff login continue working cleanly
            assert client.post("/api/auth/citizen-session", json={"language_hint": "en"}).status_code == 200
            staff_ok = client.post(
                "/api/auth/login",
                json={"username": "sup_district", "password": "supervisor-secret-pass", "role": "SUPERVISOR"},
            )
            assert staff_ok.status_code == 200

            # 14. Auth rate limiter enforces 429 on /api/auth/forgot-password
            app.state.rate_limiter._settings = Settings(
                app_env="production",
                database_url="",
                auth_secret_key=base_settings.auth_secret_key,
                checkpoint_encryption_key=base_settings.checkpoint_encryption_key,
                rate_limit_enabled=True,
                auth_rate_limit_requests=2,
                auth_rate_limit_window_seconds=60,
                sla_sweep_enabled=False,
            )
            app.state.rate_limiter.reset()
            assert client.post("/api/auth/forgot-password", json={"email": "a@example.in"}).status_code == 200
            assert client.post("/api/auth/forgot-password", json={"email": "b@example.in"}).status_code == 200
            assert client.post("/api/auth/forgot-password", json={"email": "c@example.in"}).status_code == 429
    finally:
        app.dependency_overrides.clear()
        engine.dispose()
