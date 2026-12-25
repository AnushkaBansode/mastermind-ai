"""Complete Simulated / Mock Notification Sink Service (Layer 5.2).

Strict safety and compliance rules (HackFusion PRD FR-06, BR-08 & TRD Sec. 8):
- Reuses the existing `notifications` table without contacting external SMS, email,
  WhatsApp, or webhook endpoints (all organizer directory contacts are placeholders).
- All notification rows and API outputs are explicitly tagged `[SIMULATED]` and
  `is_simulated=True`.
- Identity-hiding and sensitive complaints scrub direct PII and location specifics
  before persisting notification payloads, and enforce role-based access control on reads.
"""

from __future__ import annotations

from datetime import datetime, timezone
import re
from typing import Literal
from uuid import uuid4

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.agents.intake_state import mask_pii_text
from app.core.security import ActorContext
from app.db.models import Department, Grievance, Notification
from app.schemas.api_models import NotificationOut
from app.services.audit_service import write_audit_event
from app.services.policy_service import redact_sensitive_text

NotificationEventType = Literal[
    "GRIEVANCE_SUBMITTED",
    "DEPARTMENT_ASSIGNED",
    "STATUS_CHANGED",
    "HUMAN_REVIEW_ROUTED",
    "CLARIFICATION_REQUESTED",
    "SLA_WARNING",
    "SLA_ESCALATED",
]

NotificationRecipientRole = Literal[
    "CITIZEN",
    "OFFICER",
    "SUPERVISOR",
    "HUMAN_REVIEWER",
]

_TAG_HEADER_RE = re.compile(
    r"^\[SIMULATED\s*\|\s*([A-Z_]+)\s*\|\s*TO:([A-Z_]+)\s*(?:\|\s*REF:([A-Z0-9-]+))?\]\s*(.*)$",
    re.DOTALL,
)


def parse_notification_metadata(
    row: Notification,
    *,
    public_reference: str | None = None,
) -> dict[str, object]:
    """Extract structured event metadata cleanly from persisted Notification rows."""
    text = str(row.payload_redacted or "")
    matched = _TAG_HEADER_RE.match(text)
    if matched:
        event_type = matched.group(1)
        recipient_role = matched.group(2)
        parsed_ref = matched.group(3) or public_reference
        return {
            "event_type": event_type,
            "recipient_role": recipient_role,
            "public_reference": parsed_ref,
            "is_simulated": True,
        }

    # Legacy Layer 2 fallback inference when payload pre-dates Stage 5.2 tag prefix
    lower = text.lower()
    inferred_event = "GRIEVANCE_SUBMITTED" if "received" in lower else "STATUS_CHANGED"
    return {
        "event_type": inferred_event,
        "recipient_role": "CITIZEN",
        "public_reference": public_reference,
        "is_simulated": True,
    }


def serialize_notification(
    row: Notification,
    *,
    public_reference: str | None = None,
) -> NotificationOut:
    """Serialize a Notification ORM row into NotificationOut with explicit simulation flags."""
    meta = parse_notification_metadata(row, public_reference=public_reference)
    return NotificationOut(
        notification_id=row.notification_id,
        grievance_id=row.grievance_id,
        channel=row.channel,
        payload_redacted=row.payload_redacted,
        simulated_status=row.simulated_status,
        created_at=row.created_at,
        event_type=str(meta["event_type"]),
        recipient_role=str(meta["recipient_role"]),
        public_reference=str(meta["public_reference"]) if meta["public_reference"] else None,
        is_simulated=True,
    )


def send_mock_notification(
    db: Session,
    *,
    grievance: Grievance,
    event_type: NotificationEventType,
    recipient_role: NotificationRecipientRole,
    message: str,
    channel: str = "SIMULATED_PORTAL_SINK",
    record_audit: bool = False,
    actor_id: str = "notification_dispatcher",
) -> Notification:
    """Persist a privacy-redacted, simulated portal notification without external delivery."""
    now = datetime.now(timezone.utc)
    is_protected = bool(grievance.sensitive or grievance.identity_hiding)

    # Redact locality / direct PII before storing any notification text
    scrubbed = mask_pii_text(
        message.strip(),
        sensitive=is_protected,
        identity_hiding=bool(grievance.identity_hiding),
    )
    if grievance.identity_hiding and grievance.broad_location_locality:
        scrubbed = scrubbed.replace(
            grievance.broad_location_locality,
            redact_sensitive_text(True, grievance.broad_location_locality),
        )
    if grievance.identity_hiding and grievance.broad_location_taluka:
        scrubbed = scrubbed.replace(
            grievance.broad_location_taluka,
            redact_sensitive_text(True, grievance.broad_location_taluka),
        )

    safe_channel = channel if channel.startswith("SIMULATED_") else f"SIMULATED_{channel}"
    payload_text = (
        f"[SIMULATED | {event_type} | TO:{recipient_role} | REF:{grievance.public_reference}] "
        f"{scrubbed}"
    )

    row = Notification(
        notification_id=str(uuid4()),
        grievance_id=grievance.grievance_id,
        channel=safe_channel[:64],
        payload_redacted=payload_text,
        simulated_status="SIMULATED_DELIVERED",
        created_at=now,
    )
    db.add(row)

    if record_audit:
        write_audit_event(
            db,
            actor_type="AI_SYSTEM",
            actor_id=actor_id,
            agent_name="notification_dispatcher",
            model_version="mock-notification-sink-v1",
            action=f"MOCK_NOTIFY_{event_type}",
            entity_type="notification",
            entity_id=row.notification_id,
            reasoning_summary=(
                f"Recorded simulated {event_type} notification for {recipient_role} on {grievance.public_reference}."
            ),
            policy_rule="BR-08_SIMULATED_CHANNELS_ONLY",
            input_ref=grievance.public_reference,
            output_ref=safe_channel,
            result="SIMULATED_DELIVERED",
        )

    db.flush()
    return row


def has_recent_notification(
    db: Session,
    *,
    grievance_id: str,
    event_type: NotificationEventType,
    recipient_role: NotificationRecipientRole,
) -> bool:
    """Check whether a matching simulated notification event has already been emitted for idempotency."""
    marker = f"| {event_type} | TO:{recipient_role}"
    existing = db.scalar(
        select(Notification.notification_id).where(
            Notification.grievance_id == grievance_id,
            Notification.payload_redacted.contains(marker),
        )
    )
    return existing is not None


def emit_department_assignment_notification(
    db: Session,
    *,
    grievance: Grievance,
    department: Department | None,
) -> None:
    """Emit simulated citizen and department-officer notifications upon department routing."""
    dept_name = department.department_name if department is not None else "Pending Human Review"
    mock_webhook = department.mock_webhook_id if department is not None else "SIMULATED_QUEUE"
    safe_loc = redact_sensitive_text(bool(grievance.identity_hiding), grievance.broad_location_locality)

    send_mock_notification(
        db,
        grievance=grievance,
        event_type="DEPARTMENT_ASSIGNED",
        recipient_role="OFFICER",
        channel="SIMULATED_DEPARTMENT_WEBHOOK",
        message=(
            f"Simulated routing to {dept_name} (webhook={mock_webhook}, status={grievance.status}, "
            f"locality={safe_loc})."
        ),
        record_audit=True,
    )
    send_mock_notification(
        db,
        grievance=grievance,
        event_type="DEPARTMENT_ASSIGNED",
        recipient_role="CITIZEN",
        channel="SIMULATED_PORTAL_SINK",
        message=f"Assigned to {dept_name} (simulated portal update).",
    )


def list_authorized_notifications(
    db: Session,
    *,
    actor: ActorContext,
    grievance_ref: str | None = None,
    event_type: str | None = None,
    recipient_role: str | None = None,
    limit: int = 50,
    offset: int = 0,
) -> list[NotificationOut]:
    """List simulated notifications strictly scoped to the caller's RBAC and ownership."""
    stmt = (
        select(Notification, Grievance)
        .join(Grievance, Notification.grievance_id == Grievance.grievance_id)
        .order_by(Notification.created_at.desc())
    )

    if actor.actor_type == "CITIZEN":
        if not actor.session_id:
            return []
        stmt = stmt.where(Grievance.citizen_session_id == actor.session_id)
    elif actor.actor_type == "OFFICER" and actor.department_id:
        stmt = stmt.where(Grievance.department_id == actor.department_id)

    if grievance_ref:
        stmt = stmt.where(
            (Grievance.public_reference == grievance_ref) | (Grievance.grievance_id == grievance_ref)
        )

    rows = db.execute(stmt.offset(max(offset, 0)).limit(max(limit * 3, 100))).all()
    items: list[NotificationOut] = []
    for notif_row, grv_row in rows:
        item = serialize_notification(notif_row, public_reference=grv_row.public_reference)
        if actor.actor_type == "CITIZEN" and item.recipient_role != "CITIZEN":
            continue
        if actor.actor_type == "OFFICER" and item.recipient_role == "HUMAN_REVIEWER" and grv_row.identity_hiding:
            continue
        if event_type and item.event_type != event_type:
            continue
        if recipient_role and item.recipient_role != recipient_role:
            continue
        items.append(item)
        if len(items) >= limit:
            break
    return items
