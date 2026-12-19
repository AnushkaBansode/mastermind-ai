import base64
from datetime import datetime, timedelta, timezone
import secrets
import sys
from pathlib import Path
from uuid import uuid4

from fastapi.testclient import TestClient
from langgraph.checkpoint.memory import InMemorySaver
import pytest
from sqlalchemy import select
from sqlalchemy.orm import sessionmaker

PROJECT_ROOT = Path(__file__).resolve().parents[1]
BACKEND_DIR = PROJECT_ROOT / "backend"
SCRIPTS_DIR = PROJECT_ROOT / "scripts"
for p in (str(BACKEND_DIR), str(SCRIPTS_DIR)):
    if p not in sys.path:
        sys.path.insert(0, p)

from app.api.intake_routes import (  # noqa: E402
    get_checkpoint_manager,
    get_intake_llm_client,
    get_intake_settings,
    get_langsmith_trace_manager,
)
from app.core.config import DEFAULT_RAW_DIR, Settings  # noqa: E402
from app.core.security import ActorContext, create_access_token  # noqa: E402
from app.db.base import Base  # noqa: E402
from app.db.checkpointer import build_checkpoint_serializer  # noqa: E402
from app.db.models import AuditEvent, CaseLink, Grievance, Incident, StatusHistory  # noqa: E402
from app.db.session import build_engine, get_db  # noqa: E402
from app.main import app  # noqa: E402
from app.services.duplicate_service import (  # noqa: E402
    DuplicateScoringConfig,
    compute_geographical_similarity,
    compute_semantic_similarity,
    compute_temporal_similarity,
    detect_and_group_duplicates,
)
from app.services.grievance_service import (  # noqa: E402
    create_confirmed_grievance,
    link_grievances_to_incident,
    update_grievance_status,
)
from app.services.langsmith_service import LangSmithTraceManager  # noqa: E402
from import_data import import_data  # noqa: E402


class _TestEncryptedCheckpointerManager:
    def __init__(self, key_b64: str) -> None:
        self._saver = InMemorySaver(
            serde=build_checkpoint_serializer(
                Settings(checkpoint_encryption_key=key_b64),
                require_encryption=True,
            )
        )

    def get_checkpointer(self):
        return self._saver

    def shutdown(self) -> None:
        return None


@pytest.fixture()
def dup_env(tmp_path: Path):
    db_file = tmp_path / "layer4_dup.db"
    db_url = f"sqlite:///{db_file.as_posix()}"
    chroma_dir = tmp_path / "empty_chroma"

    import_data(raw_dir=DEFAULT_RAW_DIR, database_url=db_url)
    engine = build_engine(database_url=db_url)
    Base.metadata.create_all(bind=engine)
    TestingSession = sessionmaker(bind=engine, autoflush=False, autocommit=False, future=True)

    key_b64 = base64.urlsafe_b64encode(secrets.token_bytes(32)).decode("ascii")
    test_settings = Settings(
        database_url="",
        chroma_persist_directory=str(chroma_dir),
        gemini_api_key="",
        checkpoint_encryption_key=key_b64,
        langchain_tracing_v2=False,
        confidence_threshold=0.75,
    )
    mgr = _TestEncryptedCheckpointerManager(key_b64)
    ls_mgr = LangSmithTraceManager(app_settings=test_settings)

    def override_get_db():
        db = TestingSession()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_checkpoint_manager] = lambda: mgr
    app.dependency_overrides[get_intake_settings] = lambda: test_settings
    app.dependency_overrides[get_intake_llm_client] = lambda: None
    app.dependency_overrides[get_langsmith_trace_manager] = lambda: ls_mgr

    with TestClient(app) as client:
        yield client, TestingSession
    app.dependency_overrides.clear()


def _seed_grievance(
    db,
    *,
    session_id: str,
    text: str,
    category_id: str,
    taluka: str,
    locality: str,
    created_offset_days: float = 0.0,
) -> Grievance:
    actor = ActorContext(actor_type="AI_SYSTEM", actor_id="test_seeder")
    g = create_confirmed_grievance(
        db,
        actor=actor,
        citizen_session_id=session_id,
        original_text=text,
        normalised_text=text,
        language="en",
        category_id=category_id,
        broad_location_taluka=taluka,
        broad_location_locality=locality,
        urgency="high",
        confidence=0.92,
        citizen_confirmed=True,
        idempotency_key=f"idem-{uuid4()}",
    )
    if created_offset_days:
        g.created_at = datetime.now(timezone.utc) + timedelta(days=created_offset_days)
    db.commit()
    db.refresh(g)
    return g


def test_duplicate_detection_positive_and_negative_controls_and_record_preservation(dup_env):
    _client, TestingSession = dup_env

    with TestingSession() as db:
        g_primary = _seed_grievance(
            db,
            session_id="sess-d1",
            text="Water pipeline burst flooding Station Road since morning",
            category_id="C003",
            taluka="Mudkhed",
            locality="Station Road",
            created_offset_days=-1.0,
        )

        # Negative 1: Same category + same taluka, DIFFERENT locality -> must NOT false-duplicate
        g_diff_loc = _seed_grievance(
            db,
            session_id="sess-d2",
            text="Water pipeline burst flooding Railway Colony since morning",
            category_id="C003",
            taluka="Mudkhed",
            locality="Railway Colony",
            created_offset_days=-0.5,
        )
        res_diff_loc = detect_and_group_duplicates(db, grievance=g_diff_loc, commit_audit=True)
        assert res_diff_loc == []
        assert g_diff_loc.root_incident_id is None

        # Negative 2: Same locality & date, UNRELATED issue -> must NOT false-duplicate
        g_unrelated = _seed_grievance(
            db,
            session_id="sess-d3",
            text="Pack of stray dogs barking and chasing commuters near Station Road",
            category_id="C001",
            taluka="Mudkhed",
            locality="Station Road",
            created_offset_days=-0.2,
        )
        res_unrelated = detect_and_group_duplicates(db, grievance=g_unrelated, commit_audit=True)
        assert res_unrelated == []
        assert g_unrelated.root_incident_id is None

        # Negative 3: Same issue & locality, OUTSIDE temporal window (30 days old) -> must NOT link
        g_old = _seed_grievance(
            db,
            session_id="sess-d4",
            text="Water pipeline burst flooding Station Road since morning",
            category_id="C003",
            taluka="Mudkhed",
            locality="Station Road",
            created_offset_days=-30.0,
        )
        res_old = detect_and_group_duplicates(db, grievance=g_old, commit_audit=True)
        assert res_old == []
        assert g_old.root_incident_id is None

        # Positive: Same issue + same locality + close date -> grouped under shared Incident
        g_dup = _seed_grievance(
            db,
            session_id="sess-d5",
            text="Burst water pipeline leaking flood water on Station Road",
            category_id="C003",
            taluka="Mudkhed",
            locality="Station Road",
            created_offset_days=0.0,
        )
        res_dup = detect_and_group_duplicates(db, grievance=g_dup, commit_audit=True)
        db.refresh(g_primary)
        db.refresh(g_dup)

        assert len(res_dup) >= 1
        assert res_dup[0].public_reference == g_primary.public_reference
        assert res_dup[0].locality_match is True
        assert res_dup[0].time_window_match is True
        assert g_dup.root_incident_id is not None
        assert g_primary.root_incident_id == g_dup.root_incident_id

        # Both individual records & references are preserved cleanly
        assert g_primary.grievance_id != g_dup.grievance_id
        assert g_primary.public_reference != g_dup.public_reference

        # Repeat execution must NOT create duplicate CaseLink rows
        links_before = len(list(db.scalars(select(CaseLink)).all()))
        detect_and_group_duplicates(db, grievance=g_dup, commit_audit=True)
        links_after = len(list(db.scalars(select(CaseLink)).all()))
        assert links_after == links_before == 1

        # Independent status update affects only g_dup, preserving g_primary timeline
        officer = ActorContext(actor_type="OFFICER", actor_id="off-dup-1")
        update_grievance_status(
            db,
            id_or_ref=g_dup.public_reference,
            new_status="IN_PROGRESS",
            reason="Field inspection started for Station Road ticket.",
            actor=officer,
        )
        db.refresh(g_primary)
        db.refresh(g_dup)
        assert g_dup.status == "IN_PROGRESS"
        assert g_primary.status == "ASSIGNED"

        hist_primary = list(
            db.scalars(
                select(StatusHistory).where(StatusHistory.grievance_id == g_primary.grievance_id)
            ).all()
        )
        hist_dup = list(
            db.scalars(select(StatusHistory).where(StatusHistory.grievance_id == g_dup.grievance_id)).all()
        )
        assert len(hist_dup) > len(hist_primary)


def test_sensitive_grievances_never_group_or_expose_duplicates(dup_env):
    _client, TestingSession = dup_env

    with TestingSession() as db:
        s1 = _seed_grievance(
            db,
            session_id="sess-s1",
            text="Workplace harassment intimidation incident at office",
            category_id="C017",
            taluka="Protected (Identity Masked)",
            locality="Protected (Identity Masked)",
        )
        s2 = _seed_grievance(
            db,
            session_id="sess-s2",
            text="Workplace harassment intimidation incident at office",
            category_id="C017",
            taluka="Protected (Identity Masked)",
            locality="Protected (Identity Masked)",
        )
        assert s1.sensitive is True and s2.sensitive is True

        res = detect_and_group_duplicates(db, grievance=s2, commit_audit=True)
        assert res == []
        assert s1.root_incident_id is None
        assert s2.root_incident_id is None
        assert len(list(db.scalars(select(CaseLink)).all())) == 0
        assert len(list(db.scalars(select(Incident)).all())) == 0


def test_end_to_end_langgraph_duplicate_grouping_and_api_responses(dup_env):
    client, TestingSession = dup_env

    tok1 = client.post(
        "/api/auth/token",
        json={"actor_type": "CITIZEN", "actor_id": "cit-a", "session_id": "sess-a"},
    ).json()["access_token"]
    tok2 = client.post(
        "/api/auth/token",
        json={"actor_type": "CITIZEN", "actor_id": "cit-b", "session_id": "sess-b"},
    ).json()["access_token"]
    hdr1 = {"Authorization": f"Bearer {tok1}"}
    hdr2 = {"Authorization": f"Bearer {tok2}"}

    sup_hdr = {"Authorization": f"Bearer {create_access_token(actor_type='SUPERVISOR', actor_id='sup-1')}"}
    off_hdr = {"Authorization": f"Bearer {create_access_token(actor_type='OFFICER', actor_id='off-1')}"}

    # Citizen 1 submits drainage grievance on MG Road
    s1 = client.post(
        "/api/intake/text",
        headers=hdr1,
        json={
            "text": "Blocked main drainage overflow causing stagnant sewage on MG Road since 2026-12-09.",
            "language_hint": "en",
        },
    ).json()
    d1 = dict(s1["draft"])
    d1["category_id"] = "C008"
    d1["broad_location_taluka"] = "Nanded"
    d1["broad_location_locality"] = "MG Road"

    c1 = client.post(
        f"/api/intake/{s1['request_id']}/confirm",
        headers={**hdr1, "Idempotency-Key": s1["request_id"]},
        json={"confirmed": True, "language": "en", "draft": d1},
    )
    assert c1.status_code == 200
    receipt1 = c1.json()

    # Citizen 2 submits similar drainage grievance on MG Road
    s2 = client.post(
        "/api/intake/text",
        headers=hdr2,
        json={
            "text": "Main drainage blocked and sewage overflowing on MG Road since 2026-12-10.",
            "language_hint": "en",
        },
    ).json()
    d2 = dict(s2["draft"])
    d2["category_id"] = "C008"
    d2["broad_location_taluka"] = "Nanded"
    d2["broad_location_locality"] = "MG Road"

    c2 = client.post(
        f"/api/intake/{s2['request_id']}/confirm",
        headers={**hdr2, "Idempotency-Key": s2["request_id"]},
        json={"confirmed": True, "language": "en", "draft": d2},
    )
    assert c2.status_code == 200
    receipt2 = c2.json()

    assert receipt2["root_incident_id"] is not None
    assert len(receipt2["duplicate_candidates"]) == 1
    assert receipt2["duplicate_candidates"][0]["public_reference"] == receipt1["public_reference"]
    assert any(step["node_name"] == "duplicate_detection" for step in receipt2["workflow_trace"])

    # Both Citizen 1 tracking and Officer queue show the cluster cleanly without exposing citizen session IDs in candidates
    t1 = client.get(f"/api/grievances/{receipt1['public_reference']}", headers=hdr1).json()
    assert t1["root_incident_id"] == receipt2["root_incident_id"]
    assert t1["duplicate_candidates"][0]["public_reference"] == receipt2["public_reference"]

    off_list = client.get("/api/grievances", headers=off_hdr).json()
    assert len(off_list) == 2
    assert all(item["root_incident_id"] == receipt2["root_incident_id"] for item in off_list)

    # Supervisor dashboard exposes the persisted Incident cluster
    sup_dash = client.get("/api/dashboard/sla-risk", headers=sup_hdr).json()
    assert len(sup_dash["incidents"]) == 1
    assert set(sup_dash["incidents"][0]["linked_references"]) == {
        receipt1["public_reference"],
        receipt2["public_reference"],
    }

    with TestingSession() as db:
        audits = list(
            db.scalars(
                select(AuditEvent).where(AuditEvent.agent_name == "duplicate_detection_agent")
            ).all()
        )
        assert len(audits) >= 2


def test_duplicate_scoring_config_validation_and_signal_edge_cases():
    with pytest.raises(ValueError, match="non-negative"):
        DuplicateScoringConfig(semantic_weight=-0.1, geo_weight=0.6, temporal_weight=0.5)
    with pytest.raises(ValueError, match="sum to 1.0"):
        DuplicateScoringConfig(semantic_weight=0.5, geo_weight=0.5, temporal_weight=0.5)
    with pytest.raises(ValueError, match="candidate_display_threshold"):
        DuplicateScoringConfig(candidate_display_threshold=0.8, duplicate_link_threshold=0.7)
    with pytest.raises(ValueError, match="temporal_window_days"):
        DuplicateScoringConfig(temporal_window_days=0.0)
    with pytest.raises(ValueError, match="max_candidates_scan"):
        DuplicateScoringConfig(max_candidates_scan=0)

    # Empty, whitespace, and very short text
    assert compute_semantic_similarity("", "water leak") == 0.0
    assert compute_semantic_similarity("   ", "   ") == 0.0
    assert 0.0 <= compute_semantic_similarity("ok", "ok") <= 1.0

    # Geographic aliases (Vazirabad <-> Wazirabad), punctuation, missing/masked, taluka mismatch
    geo_alias, match_alias = compute_geographical_similarity("Nanded", "Vazirabad", "Nanded", "Wazirabad Chowk")
    assert match_alias is True and geo_alias >= 0.70

    geo_punct, match_punct = compute_geographical_similarity("Nanded", "  Station Road!! ", "nanded", "station road")
    assert match_punct is True and geo_punct == 1.0

    assert compute_geographical_similarity("Nanded", None, "Nanded", "Station Road") == (0.0, False)
    assert compute_geographical_similarity("Nanded", "Protected (Identity Masked)", "Nanded", "Station Road") == (0.0, False)
    assert compute_geographical_similarity("Mudkhed", "Station Road", "Nanded", "Station Road") == (0.0, False)

    # Temporal boundaries & naive vs aware UTC handling
    now_utc = datetime.now(timezone.utc)
    now_naive = now_utc.replace(tzinfo=None)
    assert compute_temporal_similarity(now_utc, now_naive) == (1.0, True, 0.0)
    score_7d, in_7d, _ = compute_temporal_similarity(now_utc, now_utc - timedelta(days=7), window_days=14.0)
    assert in_7d is True and 0.49 <= score_7d <= 0.51
    score_14d, in_14d, _ = compute_temporal_similarity(now_utc, now_utc - timedelta(days=14), window_days=14.0)
    assert in_14d is True and score_14d == 0.0
    assert compute_temporal_similarity(now_utc, now_utc - timedelta(days=14, minutes=1), window_days=14.0)[1] is False
    assert compute_temporal_similarity(None, now_utc) == (0.0, False, 0.0)


def test_incident_reconciliation_and_bidirectional_idempotency(dup_env):
    _client, TestingSession = dup_env
    actor = ActorContext(actor_type="AI_SYSTEM", actor_id="duplicate_detection_agent")

    with TestingSession() as db:
        a1 = _seed_grievance(db, session_id="s-a1", text="Broken water pipe in Vazirabad", category_id="C003", taluka="Nanded", locality="Vazirabad")
        a2 = _seed_grievance(db, session_id="s-a2", text="Water pipe broken in Wazirabad", category_id="C003", taluka="Nanded", locality="Wazirabad")
        b1 = _seed_grievance(db, session_id="s-b1", text="Main pipe leak at Vazirabad area", category_id="C003", taluka="Nanded", locality="Vazirabad")
        b2 = _seed_grievance(db, session_id="s-b2", text="Pipe leaking near Vazirabad", category_id="C003", taluka="Nanded", locality="Vazirabad")

        inc_a = link_grievances_to_incident(
            db,
            primary_id_or_ref=a1.public_reference,
            duplicate_id_or_ref=a2.public_reference,
            similarity_score=0.85,
            explanation="Cluster A",
            actor=actor,
        )
        inc_b = link_grievances_to_incident(
            db,
            primary_id_or_ref=b1.public_reference,
            duplicate_id_or_ref=b2.public_reference,
            similarity_score=0.84,
            explanation="Cluster B",
            actor=actor,
        )
        assert inc_a.incident_id != inc_b.incident_id

        # Link A1 and B1 -> must reconcile Incident A and Incident B with zero orphaned tickets
        merged_inc = link_grievances_to_incident(
            db,
            primary_id_or_ref=a1.public_reference,
            duplicate_id_or_ref=b1.public_reference,
            similarity_score=0.82,
            explanation="Cross-cluster link",
            actor=actor,
        )

        # Idempotent reverse link B1 -> A1 must NOT create duplicate CaseLink
        link_grievances_to_incident(
            db,
            primary_id_or_ref=b1.public_reference,
            duplicate_id_or_ref=a1.public_reference,
            similarity_score=0.82,
            explanation="Reverse duplicate link",
            actor=actor,
        )

        for g in (a1, a2, b1, b2):
            db.refresh(g)
            assert g.root_incident_id == merged_inc.incident_id

        db.refresh(inc_b)
        assert inc_b.status == "MERGED"

        all_links = list(db.scalars(select(CaseLink)).all())
        assert len(all_links) == 3
        assert all(link.root_incident_id == merged_inc.incident_id for link in all_links)

        reconcile_audits = list(
            db.scalars(select(AuditEvent).where(AuditEvent.action == "RECONCILE_INCIDENTS")).all()
        )
        assert len(reconcile_audits) == 1
