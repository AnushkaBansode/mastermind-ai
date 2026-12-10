"""Additive Layer 5.3 schema: composite and query-pattern indexes for PostgreSQL & SQLite.

Revision ID: 0003_production_indexes
Revises: 0002_intake_checkpoints
Create Date: 2026-12-10
"""

from typing import Sequence, Union

from alembic import op

revision: str = "0003_production_indexes"
down_revision: Union[str, Sequence[str], None] = "0002_intake_checkpoints"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


INDEX_SPECS: tuple[tuple[str, str, list[str]], ...] = (
    ("ix_grievances_created_at", "grievances", ["created_at"]),
    ("ix_grievances_status_created_at", "grievances", ["status", "created_at"]),
    ("ix_grievances_dept_created_at", "grievances", ["department_id", "created_at"]),
    ("ix_grievances_status_due_at", "grievances", ["status", "due_at"]),
    ("ix_grievances_dup_scan", "grievances", ["sensitive", "identity_hiding", "created_at"]),
    ("ix_status_history_grievance_created_at", "status_history", ["grievance_id", "created_at"]),
    ("ix_case_links_related_grievance_id", "case_links", ["related_grievance_id"]),
    ("ix_case_links_root_incident_id", "case_links", ["root_incident_id"]),
    ("ix_sla_predictions_grievance_created_at", "sla_predictions", ["grievance_id", "created_at"]),
    ("ix_escalations_grievance_created_at", "escalations", ["grievance_id", "created_at"]),
    ("ix_human_reviews_created_at", "human_reviews", ["created_at"]),
    ("ix_notifications_created_at", "notifications", ["created_at"]),
    ("ix_notifications_grievance_created_at", "notifications", ["grievance_id", "created_at"]),
    ("ix_audit_events_entity_timestamp", "audit_events", ["entity_id", "timestamp"]),
    ("ix_audit_events_action_entity", "audit_events", ["action", "entity_id"]),
    ("ix_intake_sessions_expires_at", "intake_sessions", ["expires_at"]),
)


def upgrade() -> None:
    for index_name, table_name, columns in INDEX_SPECS:
        op.create_index(index_name, table_name, columns, unique=False, if_not_exists=True)


def downgrade() -> None:
    for index_name, table_name, _columns in reversed(INDEX_SPECS):
        op.drop_index(index_name, table_name=table_name, if_exists=True)
