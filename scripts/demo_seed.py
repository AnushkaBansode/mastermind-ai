"""Deterministic, non-destructive demo seed & reset script for Hackathon 3-scenario showcases.

Safety guarantees:
- Reads CategoryMaster and Department rows directly from PostgreSQL/SQLite (never invents master data).
- Uses reserved public_reference values (DEMO-2026-S1, DEMO-2026-S2, DEMO-2026-S3A, DEMO-2026-S3B)
  and incident ID (DEMO-INC-2026-001).
- `--seed` is idempotent: running repeatedly skips already-present demo records.
- `--reset` deletes ONLY the reserved DEMO-2026-* records and DEMO-INC-2026-001 before re-seeding,
  preserving all existing production, citizen, and 800 synthetic historical records untouched.
"""

from __future__ import annotations

import argparse
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
import json
from pathlib import Path
import sys
from uuid import NAMESPACE_URL, uuid5

PROJECT_ROOT = Path(__file__).resolve().parents[1]
BACKEND_DIR = PROJECT_ROOT / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from sqlalchemy import delete, or_, select  # noqa: E402
from sqlalchemy.orm import Session  # noqa: E402

from app.core.config import settings  # noqa: E402
from app.db.models import (  # noqa: E402
    AuditEvent,
    CaseLink,
    CategoryMaster,
    Escalation,
    Grievance,
    HistoricalGrievance,
    HumanReview,
    Incident,
    Notification,
    PrecedentLink,
    SlaPrediction,
    StatusHistory,
)
from app.db.session import build_engine  # noqa: E402

DEMO_PUBLIC_REFS = (
    "DEMO-2026-S1",
    "DEMO-2026-S2",
    "DEMO-2026-S3A",
    "DEMO-2026-S3B",
)
DEMO_INCIDENT_ID = "DEMO-INC-2026-001"


def _det_uuid(key: str) -> str:
    return str(uuid5(NAMESPACE_URL, f"mastermind-ai-demo:{key}"))


@dataclass(frozen=True)
class DemoSeedSummary:
    seeded_references: list[str]
    skipped_references: list[str]
    removed_references: list[str]
    incident_id: str


def reset_demo_records(db: Session) -> list[str]:
    """Delete ONLY reserved DEMO-2026-* records while preserving all other DB records."""
    existing_rows = list(
        db.scalars(select(Grievance).where(Grievance.public_reference.in_(DEMO_PUBLIC_REFS))).all()
    )
    demo_grievance_ids = {row.grievance_id for row in existing_rows}
    for ref in DEMO_PUBLIC_REFS:
        demo_grievance_ids.add(_det_uuid(ref))

    removed_refs = [row.public_reference for row in existing_rows]

    # Detach root_incident_id first to respect FK constraints before deleting Incident
    for row in existing_rows:
        if row.root_incident_id == DEMO_INCIDENT_ID:
            row.root_incident_id = None
    db.flush()

    id_list = list(demo_grievance_ids)
    db.execute(
        delete(AuditEvent).where(
            or_(
                AuditEvent.entity_id.in_(id_list),
                AuditEvent.entity_id == DEMO_INCIDENT_ID,
            )
        )
    )
    db.execute(delete(Notification).where(Notification.grievance_id.in_(id_list)))
    db.execute(delete(HumanReview).where(HumanReview.grievance_id.in_(id_list)))
    db.execute(delete(Escalation).where(Escalation.grievance_id.in_(id_list)))
    db.execute(delete(SlaPrediction).where(SlaPrediction.grievance_id.in_(id_list)))
    db.execute(
        delete(CaseLink).where(
            or_(
                CaseLink.grievance_id.in_(id_list),
                CaseLink.related_grievance_id.in_(id_list),
                CaseLink.root_incident_id == DEMO_INCIDENT_ID,
            )
        )
    )
    db.execute(delete(PrecedentLink).where(PrecedentLink.grievance_id.in_(id_list)))
    db.execute(delete(StatusHistory).where(StatusHistory.grievance_id.in_(id_list)))
    db.execute(delete(Grievance).where(Grievance.grievance_id.in_(id_list)))

    # Delete reserved demo incident only if no non-demo grievances reference it
    other_ref = db.scalar(
        select(Grievance.grievance_id).where(Grievance.root_incident_id == DEMO_INCIDENT_ID)
    )
    if other_ref is None:
        db.execute(delete(Incident).where(Incident.incident_id == DEMO_INCIDENT_ID))

    db.commit()
    return removed_refs


def seed_demo_scenarios(db: Session, *, reset_first: bool = False) -> DemoSeedSummary:
    """Populate deterministic synthetic showcase records for Scenarios 1, 2, and 3."""
    removed_refs: list[str] = []
    if reset_first:
        removed_refs = reset_demo_records(db)

    categories = {row.category_id: row for row in db.scalars(select(CategoryMaster)).all()}
    if not categories:
        raise RuntimeError(
            "CategoryMaster table is empty. Run python scripts/migrate_to_postgres.py first."
        )

    water_cat = categories.get("C003") or next(
        (c for c in categories.values() if not c.sensitive and not c.identity_hiding),
        None,
    )
    sensitive_cat = categories.get("C017") or next(
        (c for c in categories.values() if c.sensitive and c.identity_hiding),
        None,
    )
    if water_cat is None or sensitive_cat is None:
        raise RuntimeError(
            "Required standard and sensitive categories missing from CategoryMaster."
        )

    existing_refs = set(
        db.scalars(
            select(Grievance.public_reference).where(
                Grievance.public_reference.in_(DEMO_PUBLIC_REFS)
            )
        ).all()
    )

    now = datetime.now(timezone.utc)
    seeded_refs: list[str] = []
    skipped_refs: list[str] = []

    sample_precedent = db.scalar(
        select(HistoricalGrievance)
        .where(
            HistoricalGrievance.category_id == water_cat.category_id,
            HistoricalGrievance.sensitive.is_(False),
            HistoricalGrievance.identity_hiding.is_(False),
        )
        .order_by(HistoricalGrievance.grievance_id.asc())
        .limit(1)
    )

    # Ensure shared incident exists cleanly when Scenario 3 rows will reference it
    if db.get(Incident, DEMO_INCIDENT_ID) is None:
        db.add(
            Incident(
                incident_id=DEMO_INCIDENT_ID,
                incident_title="Related Incident Cluster (Station Road Water Pipeline Burst)",
                broad_location_taluka="Mudkhed",
                broad_location_locality="Station Road",
                status="ACTIVE",
                first_seen_at=now - timedelta(hours=18),
                last_seen_at=now - timedelta(hours=2),
            )
        )
        db.flush()

    # Scenario 1: Normal Routine Grievance
    if "DEMO-2026-S1" in existing_refs:
        skipped_refs.append("DEMO-2026-S1")
    else:
        g1_id = _det_uuid("DEMO-2026-S1")
        due_s1 = now + timedelta(days=int(water_cat.sla_days))
        db.add(
            Grievance(
                grievance_id=g1_id,
                public_reference="DEMO-2026-S1",
                idempotency_key="demo-seed-s1-v1",
                citizen_session_id="demo-cit-session-s1",
                original_text="Station Road Ward 4 has a drinking water pipeline leak flooding the lane since yesterday.",
                normalised_text="Water supply pipeline leakage flooding lane at Station Road Ward 4.",
                ai_summary="Classified to Water Supply pipeline leakage with 0.92 confidence; assigned normally.",
                language="en",
                category_id=water_cat.category_id,
                department_id=water_cat.responsible_department_id,
                assignee_id=water_cat.default_assignee,
                broad_location_taluka="Mudkhed",
                broad_location_locality="Station Road Ward 4",
                urgency="high",
                status="ASSIGNED",
                confidence=0.92,
                sensitive=False,
                identity_hiding=False,
                policy_decision="AUTO_ROUTE",
                policy_reason_codes_json=json.dumps(["POLICY_STANDARD_ELIGIBLE"]),
                citizen_confirmed_at=now - timedelta(hours=6),
                created_at=now - timedelta(hours=6),
                due_at=due_s1,
            )
        )
        db.flush()
        db.add(
            StatusHistory(
                id=_det_uuid("DEMO-2026-S1:hist1"),
                grievance_id=g1_id,
                from_status=None,
                to_status="ASSIGNED",
                actor_type="AI_SYSTEM",
                actor_id="demo_seed_workflow",
                note="Citizen confirmed draft; deterministic policy routed to Water Supply Department.",
                created_at=now - timedelta(hours=6),
            )
        )
        if sample_precedent is not None:
            db.add(
                PrecedentLink(
                    id=_det_uuid("DEMO-2026-S1:prec1"),
                    grievance_id=g1_id,
                    historical_case_id=sample_precedent.grievance_id,
                    similarity_score=0.84,
                    evidence_summary=(
                        f"Advisory precedent {sample_precedent.grievance_id}: similar {water_cat.subcategory} "
                        f"resolved under SLA guidance ({sample_precedent.resolution_text or 'Standard field repair'})."
                    ),
                    created_at=now - timedelta(hours=6),
                )
            )
        db.add(
            SlaPrediction(
                id=_det_uuid("DEMO-2026-S1:sla1"),
                grievance_id=g1_id,
                predicted_risk=0.28,
                risk_band="LOW",
                predicted_resolution_hours=36.0,
                model_version="sklearn-sla-predictor-v1",
                drivers_json=json.dumps(
                    [
                        "Category SLA window is 72h with standard field queue load",
                        "Prediction source: Trained Scikit-learn SLA pipeline (synthetic historical priors)",
                    ]
                ),
                created_at=now - timedelta(hours=6),
            )
        )
        db.add(
            Notification(
                notification_id=_det_uuid("DEMO-2026-S1:notif1"),
                grievance_id=g1_id,
                channel="SIMULATED_PORTAL_SINK",
                payload_redacted=(
                    f"[SIMULATED | DEPARTMENT_ASSIGNED | TO:CITIZEN | REF:DEMO-2026-S1] "
                    f"Your grievance DEMO-2026-S1 has been assigned to {water_cat.responsible_department}."
                ),
                simulated_status="SIMULATED_DELIVERED",
                created_at=now - timedelta(hours=6),
            )
        )
        db.add(
            AuditEvent(
                event_id=_det_uuid("DEMO-2026-S1:audit1"),
                actor_type="AI_SYSTEM",
                actor_id="policy_validation_node",
                agent_name="policy_validation_node",
                model_version="deterministic-policy-v1",
                action="GRIEVANCE_CREATED",
                entity_type="grievance",
                entity_id=g1_id,
                confidence=0.92,
                reasoning_summary="Routine complaint confirmed by citizen and routed under official CategoryMaster.",
                policy_rule="POLICY_STANDARD_ELIGIBLE",
                result="SUCCESS",
                timestamp=now - timedelta(hours=6),
            )
        )
        seeded_refs.append("DEMO-2026-S1")

    # Scenario 2: Sensitive Harassment Complaint (Mandatory Human Review, External LLM Blocked)
    if "DEMO-2026-S2" in existing_refs:
        skipped_refs.append("DEMO-2026-S2")
    else:
        g2_id = _det_uuid("DEMO-2026-S2")
        due_s2 = now + timedelta(days=int(sensitive_cat.sla_days))
        db.add(
            Grievance(
                grievance_id=g2_id,
                public_reference="DEMO-2026-S2",
                idempotency_key="demo-seed-s2-v1",
                citizen_session_id="demo-cit-session-s2",
                original_text="Anonymous complaint regarding repeated workplace harassment near transit bus depot.",
                normalised_text="Confidential safety and harassment complaint submitted for restricted human review.",
                ai_summary="Sensitive/identity-hiding safeguard triggered; external Gemini disabled and human review mandated.",
                language="en",
                category_id=sensitive_cat.category_id,
                department_id=sensitive_cat.responsible_department_id,
                assignee_id=sensitive_cat.default_assignee,
                broad_location_taluka="Nanded City",
                broad_location_locality="Sector B Transit Corridor",
                urgency="critical",
                status="HUMAN_REVIEW",
                confidence=0.88,
                sensitive=True,
                identity_hiding=True,
                policy_decision="HUMAN_REVIEW",
                policy_reason_codes_json=json.dumps(
                    [
                        "SENSITIVE_COMPLAINT_MANDATORY_REVIEW",
                        "IDENTITY_HIDING_REQUIRED",
                        "AI_AUTO_RESOLUTION_FORBIDDEN",
                    ]
                ),
                citizen_confirmed_at=now - timedelta(hours=3),
                created_at=now - timedelta(hours=3),
                due_at=due_s2,
            )
        )
        db.flush()
        db.add(
            StatusHistory(
                id=_det_uuid("DEMO-2026-S2:hist1"),
                grievance_id=g2_id,
                from_status=None,
                to_status="HUMAN_REVIEW",
                actor_type="AI_SYSTEM",
                actor_id="policy_validation_node",
                note="Protected complaint routed to mandatory authorized human review (autonomous AI closure blocked).",
                created_at=now - timedelta(hours=3),
            )
        )
        db.add(
            HumanReview(
                review_id=_det_uuid("DEMO-2026-S2:rev1"),
                grievance_id=g2_id,
                reason_codes_json=json.dumps(
                    [
                        "SENSITIVE_COMPLAINT_MANDATORY_REVIEW",
                        "IDENTITY_HIDING_REQUIRED",
                        "AI_AUTO_RESOLUTION_FORBIDDEN",
                    ]
                ),
                decision="PENDING",
                created_at=now - timedelta(hours=3),
            )
        )
        db.add(
            SlaPrediction(
                id=_det_uuid("DEMO-2026-S2:sla1"),
                grievance_id=g2_id,
                predicted_risk=0.72,
                risk_band="HIGH",
                predicted_resolution_hours=18.0,
                model_version="deterministic-sla-fallback-v1",
                drivers_json=json.dumps(
                    [
                        "Sensitive critical category carries strict 24h SLA window",
                        "Mandatory human reviewer sign-off required; AI closure disabled",
                    ]
                ),
                created_at=now - timedelta(hours=3),
            )
        )
        db.add(
            Notification(
                notification_id=_det_uuid("DEMO-2026-S2:notif1"),
                grievance_id=g2_id,
                channel="SIMULATED_PORTAL_SINK",
                payload_redacted=(
                    "[SIMULATED | HUMAN_REVIEW_ROUTED | TO:HUMAN_REVIEWER | REF:DEMO-2026-S2] "
                    "Protected grievance DEMO-2026-S2 requires authorized human review. Protected (Identity Masked)."
                ),
                simulated_status="SIMULATED_DELIVERED",
                created_at=now - timedelta(hours=3),
            )
        )
        db.add(
            AuditEvent(
                event_id=_det_uuid("DEMO-2026-S2:audit1"),
                actor_type="AI_SYSTEM",
                actor_id="policy_validation_node",
                agent_name="policy_validation_node",
                model_version="deterministic-policy-v1",
                action="HUMAN_REVIEW_ROUTED",
                entity_type="grievance",
                entity_id=g2_id,
                confidence=0.88,
                reasoning_summary="Sensitive/identity-hiding safeguard invoked; external LLM skipped and PII masked.",
                policy_rule="SENSITIVE_COMPLAINT_MANDATORY_REVIEW",
                result="SUCCESS",
                timestamp=now - timedelta(hours=3),
            )
        )
        seeded_refs.append("DEMO-2026-S2")

    # Scenario 3: Duplicate Complaints + Proactive Pre-Deadline Escalation
    s3a_id = _det_uuid("DEMO-2026-S3A")
    s3b_id = _det_uuid("DEMO-2026-S3B")
    if "DEMO-2026-S3A" in existing_refs:
        skipped_refs.append("DEMO-2026-S3A")
    else:
        db.add(
            Grievance(
                grievance_id=s3a_id,
                public_reference="DEMO-2026-S3A",
                idempotency_key="demo-seed-s3a-v1",
                citizen_session_id="demo-cit-session-s3a",
                original_text="Main drinking water pipe burst near Station Road junction causing street flooding and low pressure.",
                normalised_text="Water main burst near Station Road junction flooding road and cutting supply.",
                ai_summary="Assigned to Water Supply Department; approaching SLA deadline and flagged proactively.",
                language="en",
                category_id=water_cat.category_id,
                department_id=water_cat.responsible_department_id,
                assignee_id=water_cat.default_assignee,
                broad_location_taluka="Mudkhed",
                broad_location_locality="Station Road",
                urgency="critical",
                status="IN_PROGRESS",
                confidence=0.91,
                sensitive=False,
                identity_hiding=False,
                policy_decision="AUTO_ROUTE",
                policy_reason_codes_json=json.dumps(["POLICY_STANDARD_ELIGIBLE"]),
                citizen_confirmed_at=now - timedelta(hours=66),
                created_at=now - timedelta(hours=66),
                due_at=now + timedelta(hours=6),
                root_incident_id=DEMO_INCIDENT_ID,
            )
        )
        db.flush()
        db.add(
            StatusHistory(
                id=_det_uuid("DEMO-2026-S3A:hist1"),
                grievance_id=s3a_id,
                from_status=None,
                to_status="ASSIGNED",
                actor_type="AI_SYSTEM",
                actor_id="demo_seed_workflow",
                note="Assigned independently to Water Supply Department.",
                created_at=now - timedelta(hours=66),
            )
        )
        db.add(
            StatusHistory(
                id=_det_uuid("DEMO-2026-S3A:hist2"),
                grievance_id=s3a_id,
                from_status="ASSIGNED",
                to_status="IN_PROGRESS",
                actor_type="OFFICER",
                actor_id="officer_demo",
                note="Inspection crew scheduled at Station Road junction.",
                created_at=now - timedelta(hours=24),
            )
        )
        db.add(
            SlaPrediction(
                id=_det_uuid("DEMO-2026-S3A:sla1"),
                grievance_id=s3a_id,
                predicted_risk=0.89,
                risk_band="CRITICAL",
                predicted_resolution_hours=78.0,
                model_version="sklearn-sla-predictor-v1",
                drivers_json=json.dumps(
                    [
                        "Remaining time until SLA deadline is ~6.0 hours (under 12h escalation threshold)",
                        "Duplicate cluster volume indicates systemic Station Road main pipe damage",
                    ]
                ),
                created_at=now - timedelta(hours=1),
            )
        )
        db.add(
            Escalation(
                escalation_id=_det_uuid("DEMO-2026-S3A:esc1"),
                grievance_id=s3a_id,
                risk_band="CRITICAL",
                reason_summary=(
                    "Proactive pre-deadline escalation (~6.0h remaining): CRITICAL breach likelihood "
                    "(0.89) on linked water pipeline burst incident."
                ),
                acknowledged=False,
                created_at=now - timedelta(hours=1),
            )
        )
        db.add(
            Notification(
                notification_id=_det_uuid("DEMO-2026-S3A:notif1"),
                grievance_id=s3a_id,
                channel="SIMULATED_PORTAL_SINK",
                payload_redacted=(
                    "[SIMULATED | SLA_ESCALATED | TO:SUPERVISOR | REF:DEMO-2026-S3A] "
                    "Proactive pre-deadline alert raised for DEMO-2026-S3A (~6h remaining)."
                ),
                simulated_status="SIMULATED_DELIVERED",
                created_at=now - timedelta(hours=1),
            )
        )
        seeded_refs.append("DEMO-2026-S3A")

    if "DEMO-2026-S3B" in existing_refs:
        skipped_refs.append("DEMO-2026-S3B")
    else:
        db.add(
            Grievance(
                grievance_id=s3b_id,
                public_reference="DEMO-2026-S3B",
                idempotency_key="demo-seed-s3b-v1",
                citizen_session_id="demo-cit-session-s3b",
                original_text="Water supply completely stopped after broken pipe near Station Road crossing.",
                normalised_text="Water pipe breakage near Station Road crossing causing supply outage.",
                ai_summary="Matched as duplicate candidate to DEMO-2026-S3A under incident cluster while preserving separate citizen tracking.",
                language="en",
                category_id=water_cat.category_id,
                department_id=water_cat.responsible_department_id,
                assignee_id=water_cat.default_assignee,
                broad_location_taluka="Mudkhed",
                broad_location_locality="Station Road",
                urgency="high",
                status="ASSIGNED",
                confidence=0.90,
                sensitive=False,
                identity_hiding=False,
                policy_decision="AUTO_ROUTE",
                policy_reason_codes_json=json.dumps(["POLICY_STANDARD_ELIGIBLE"]),
                citizen_confirmed_at=now - timedelta(hours=2),
                created_at=now - timedelta(hours=2),
                due_at=now + timedelta(days=int(water_cat.sla_days)) - timedelta(hours=2),
                root_incident_id=DEMO_INCIDENT_ID,
            )
        )
        db.flush()
        db.add(
            StatusHistory(
                id=_det_uuid("DEMO-2026-S3B:hist1"),
                grievance_id=s3b_id,
                from_status=None,
                to_status="ASSIGNED",
                actor_type="AI_SYSTEM",
                actor_id="demo_seed_workflow",
                note="Individual tracking preserved and linked to shared incident cluster DEMO-INC-2026-001.",
                created_at=now - timedelta(hours=2),
            )
        )
        db.add(
            CaseLink(
                id=_det_uuid("DEMO-2026-S3B:link1"),
                grievance_id=s3b_id,
                related_grievance_id=s3a_id,
                root_incident_id=DEMO_INCIDENT_ID,
                similarity_score=0.91,
                link_type="DUPLICATE_CANDIDATE",
                explanation="High semantic, Mudkhed/Station Road proximity, and temporal overlap with DEMO-2026-S3A.",
                created_at=now - timedelta(hours=2),
            )
        )
        db.add(
            SlaPrediction(
                id=_det_uuid("DEMO-2026-S3B:sla1"),
                grievance_id=s3b_id,
                predicted_risk=0.61,
                risk_band="HIGH",
                predicted_resolution_hours=54.0,
                model_version="sklearn-sla-predictor-v1",
                drivers_json=json.dumps(
                    [
                        "Linked to active Station Road duplicate incident cluster",
                        "Prediction source: Trained Scikit-learn SLA pipeline (synthetic historical priors)",
                    ]
                ),
                created_at=now - timedelta(hours=2),
            )
        )
        db.add(
            Notification(
                notification_id=_det_uuid("DEMO-2026-S3B:notif1"),
                grievance_id=s3b_id,
                channel="SIMULATED_PORTAL_SINK",
                payload_redacted=(
                    "[SIMULATED | GRIEVANCE_SUBMITTED | TO:CITIZEN | REF:DEMO-2026-S3B] "
                    "Complaint DEMO-2026-S3B received with independent tracking ID and linked to incident cluster."
                ),
                simulated_status="SIMULATED_DELIVERED",
                created_at=now - timedelta(hours=2),
            )
        )
        seeded_refs.append("DEMO-2026-S3B")

    db.commit()
    return DemoSeedSummary(
        seeded_references=seeded_refs,
        skipped_references=skipped_refs,
        removed_references=removed_refs,
        incident_id=DEMO_INCIDENT_ID,
    )


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Safely seed or reset reserved DEMO-2026-* showcase grievances without touching production rows."
    )
    group = parser.add_mutually_exclusive_group()
    group.add_argument("--seed", action="store_true", help="Idempotently seed reserved demo scenarios.")
    group.add_argument(
        "--reset",
        action="store_true",
        help="Delete ONLY reserved DEMO-2026-* records and re-seed cleanly.",
    )
    group.add_argument(
        "--clean-only",
        action="store_true",
        help="Delete ONLY reserved DEMO-2026-* records without re-seeding.",
    )
    parser.add_argument(
        "--database-url",
        default=None,
        help="Optional target DB URL override (defaults to DATABASE_URL from .env).",
    )
    args = parser.parse_args()

    target_url = args.database_url or settings.resolved_database_url(require_postgres=False)
    engine = build_engine(database_url=target_url)

    try:
        with Session(engine) as session:
            if args.clean_only:
                removed = reset_demo_records(session)
                print(f"Removed reserved demo references only: {removed}")
                return

            summary = seed_demo_scenarios(session, reset_first=bool(args.reset))
            print(
                json.dumps(
                    {
                        "seeded_references": summary.seeded_references,
                        "skipped_references": summary.skipped_references,
                        "removed_references": summary.removed_references,
                        "incident_id": summary.incident_id,
                    },
                    indent=2,
                )
            )
    finally:
        engine.dispose()


if __name__ == "__main__":
    main()
