"""Initial MASTERmind AI PostgreSQL schema.

Revision ID: 0001_initial_schema
Revises:
Create Date: 2026-12-08
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0001_initial_schema"
down_revision: Union[str, Sequence[str], None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "departments",
        sa.Column("department_id", sa.String(length=16), nullable=False),
        sa.Column("department_name", sa.String(length=120), nullable=False),
        sa.Column("service_scope", sa.Text(), nullable=False),
        sa.Column("jurisdiction_type", sa.String(length=64), nullable=False),
        sa.Column("jurisdiction_mapping", sa.Text(), nullable=False),
        sa.Column("contact_email_demo", sa.String(length=160), nullable=False),
        sa.Column("contact_channel", sa.String(length=120), nullable=False),
        sa.Column("mock_webhook_id", sa.String(length=64), nullable=False),
        sa.Column("is_real_contact", sa.Boolean(), nullable=False),
        sa.Column("notes", sa.Text(), nullable=False),
        sa.PrimaryKeyConstraint("department_id"),
    )

    op.create_table(
        "categories",
        sa.Column("category_id", sa.String(length=16), nullable=False),
        sa.Column("category", sa.String(length=120), nullable=False),
        sa.Column("subcategory", sa.String(length=160), nullable=False),
        sa.Column("responsible_department_id", sa.String(length=16), nullable=False),
        sa.Column("responsible_department", sa.String(length=120), nullable=False),
        sa.Column("default_assignee", sa.String(length=160), nullable=False),
        sa.Column("sla_days", sa.Integer(), nullable=False),
        sa.Column("sensitive", sa.Boolean(), nullable=False),
        sa.Column("identity_hiding", sa.Boolean(), nullable=False),
        sa.Column("default_priority", sa.String(length=32), nullable=False),
        sa.Column("auto_resolution_allowed", sa.Boolean(), nullable=False),
        sa.Column("policy_note", sa.Text(), nullable=False),
        sa.ForeignKeyConstraint(["responsible_department_id"], ["departments.department_id"]),
        sa.PrimaryKeyConstraint("category_id"),
    )
    op.create_index("ix_categories_responsible_department_id", "categories", ["responsible_department_id"])

    op.create_table(
        "historical_grievances",
        sa.Column("grievance_id", sa.String(length=32), nullable=False),
        sa.Column("complaint_text", sa.Text(), nullable=False),
        sa.Column("category_id", sa.String(length=16), nullable=False),
        sa.Column("category", sa.String(length=120), nullable=False),
        sa.Column("subcategory", sa.String(length=160), nullable=False),
        sa.Column("department_id", sa.String(length=16), nullable=False),
        sa.Column("broad_location_taluka", sa.String(length=80), nullable=False),
        sa.Column("broad_location_locality", sa.String(length=120), nullable=False),
        sa.Column("submission_date", sa.Date(), nullable=False),
        sa.Column("resolution_date", sa.Date(), nullable=True),
        sa.Column("status", sa.String(length=32), nullable=False),
        sa.Column("resolution_text", sa.Text(), nullable=True),
        sa.Column("citizen_feedback", sa.String(length=64), nullable=False),
        sa.Column("priority", sa.String(length=32), nullable=False),
        sa.Column("sla_days", sa.Integer(), nullable=False),
        sa.Column("sensitive", sa.Boolean(), nullable=False),
        sa.Column("identity_hiding", sa.Boolean(), nullable=False),
        sa.Column("resolution_actor", sa.String(length=32), nullable=False),
        sa.Column("ai_auto_closed", sa.Boolean(), nullable=False),
        sa.Column("data_origin", sa.String(length=32), nullable=False),
        sa.ForeignKeyConstraint(["category_id"], ["categories.category_id"]),
        sa.ForeignKeyConstraint(["department_id"], ["departments.department_id"]),
        sa.PrimaryKeyConstraint("grievance_id"),
    )
    op.create_index("ix_historical_grievances_category_id", "historical_grievances", ["category_id"])
    op.create_index("ix_historical_grievances_department_id", "historical_grievances", ["department_id"])
    op.create_index("ix_historical_grievances_broad_location_taluka", "historical_grievances", ["broad_location_taluka"])
    op.create_index("ix_historical_grievances_broad_location_locality", "historical_grievances", ["broad_location_locality"])
    op.create_index("ix_historical_grievances_submission_date", "historical_grievances", ["submission_date"])
    op.create_index("ix_historical_grievances_status", "historical_grievances", ["status"])

    op.create_table(
        "incidents",
        sa.Column("incident_id", sa.String(length=36), nullable=False),
        sa.Column("incident_title", sa.String(length=200), nullable=False),
        sa.Column("broad_location_taluka", sa.String(length=80), nullable=False),
        sa.Column("broad_location_locality", sa.String(length=120), nullable=False),
        sa.Column("status", sa.String(length=32), nullable=False),
        sa.Column("first_seen_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("last_seen_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("incident_id"),
    )

    op.create_table(
        "grievances",
        sa.Column("grievance_id", sa.String(length=36), nullable=False),
        sa.Column("public_reference", sa.String(length=32), nullable=False),
        sa.Column("idempotency_key", sa.String(length=128), nullable=True),
        sa.Column("citizen_session_id", sa.String(length=64), nullable=False),
        sa.Column("original_text", sa.Text(), nullable=False),
        sa.Column("normalised_text", sa.Text(), nullable=False),
        sa.Column("ai_summary", sa.Text(), nullable=True),
        sa.Column("language", sa.String(length=8), nullable=False),
        sa.Column("category_id", sa.String(length=16), nullable=True),
        sa.Column("department_id", sa.String(length=16), nullable=True),
        sa.Column("assignee_id", sa.String(length=160), nullable=True),
        sa.Column("broad_location_taluka", sa.String(length=80), nullable=False),
        sa.Column("broad_location_locality", sa.String(length=120), nullable=False),
        sa.Column("urgency", sa.String(length=16), nullable=False),
        sa.Column("status", sa.String(length=32), nullable=False),
        sa.Column("confidence", sa.Float(), nullable=False),
        sa.Column("sensitive", sa.Boolean(), nullable=False),
        sa.Column("identity_hiding", sa.Boolean(), nullable=False),
        sa.Column("policy_decision", sa.String(length=32), nullable=False),
        sa.Column("policy_reason_codes_json", sa.Text(), nullable=False),
        sa.Column("citizen_confirmed_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("due_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("resolved_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("root_incident_id", sa.String(length=36), nullable=True),
        sa.ForeignKeyConstraint(["category_id"], ["categories.category_id"]),
        sa.ForeignKeyConstraint(["department_id"], ["departments.department_id"]),
        sa.ForeignKeyConstraint(["root_incident_id"], ["incidents.incident_id"]),
        sa.PrimaryKeyConstraint("grievance_id"),
        sa.UniqueConstraint("public_reference"),
        sa.UniqueConstraint("idempotency_key"),
    )
    op.create_index("ix_grievances_public_reference", "grievances", ["public_reference"])
    op.create_index("ix_grievances_citizen_session_id", "grievances", ["citizen_session_id"])
    op.create_index("ix_grievances_category_id", "grievances", ["category_id"])
    op.create_index("ix_grievances_department_id", "grievances", ["department_id"])
    op.create_index("ix_grievances_status", "grievances", ["status"])
    op.create_index("ix_grievances_due_at", "grievances", ["due_at"])
    op.create_index("ix_grievances_root_incident_id", "grievances", ["root_incident_id"])

    op.create_table(
        "status_history",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("grievance_id", sa.String(length=36), nullable=False),
        sa.Column("from_status", sa.String(length=32), nullable=True),
        sa.Column("to_status", sa.String(length=32), nullable=False),
        sa.Column("actor_type", sa.String(length=32), nullable=False),
        sa.Column("actor_id", sa.String(length=80), nullable=False),
        sa.Column("note", sa.Text(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["grievance_id"], ["grievances.grievance_id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_status_history_grievance_id", "status_history", ["grievance_id"])

    op.create_table(
        "case_links",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("grievance_id", sa.String(length=36), nullable=False),
        sa.Column("related_grievance_id", sa.String(length=36), nullable=False),
        sa.Column("root_incident_id", sa.String(length=36), nullable=True),
        sa.Column("similarity_score", sa.Float(), nullable=False),
        sa.Column("link_type", sa.String(length=32), nullable=False),
        sa.Column("explanation", sa.Text(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["grievance_id"], ["grievances.grievance_id"]),
        sa.ForeignKeyConstraint(["related_grievance_id"], ["grievances.grievance_id"]),
        sa.ForeignKeyConstraint(["root_incident_id"], ["incidents.incident_id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_case_links_grievance_id", "case_links", ["grievance_id"])

    op.create_table(
        "precedent_links",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("grievance_id", sa.String(length=36), nullable=False),
        sa.Column("historical_case_id", sa.String(length=32), nullable=False),
        sa.Column("similarity_score", sa.Float(), nullable=False),
        sa.Column("evidence_summary", sa.Text(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["grievance_id"], ["grievances.grievance_id"]),
        sa.ForeignKeyConstraint(["historical_case_id"], ["historical_grievances.grievance_id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_precedent_links_grievance_id", "precedent_links", ["grievance_id"])

    op.create_table(
        "sla_predictions",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("grievance_id", sa.String(length=36), nullable=False),
        sa.Column("predicted_risk", sa.Float(), nullable=False),
        sa.Column("risk_band", sa.String(length=16), nullable=False),
        sa.Column("predicted_resolution_hours", sa.Float(), nullable=True),
        sa.Column("model_version", sa.String(length=64), nullable=False),
        sa.Column("drivers_json", sa.Text(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["grievance_id"], ["grievances.grievance_id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_sla_predictions_grievance_id", "sla_predictions", ["grievance_id"])

    op.create_table(
        "escalations",
        sa.Column("escalation_id", sa.String(length=36), nullable=False),
        sa.Column("grievance_id", sa.String(length=36), nullable=False),
        sa.Column("risk_band", sa.String(length=16), nullable=False),
        sa.Column("reason_summary", sa.Text(), nullable=False),
        sa.Column("acknowledged", sa.Boolean(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["grievance_id"], ["grievances.grievance_id"]),
        sa.PrimaryKeyConstraint("escalation_id"),
    )
    op.create_index("ix_escalations_grievance_id", "escalations", ["grievance_id"])

    op.create_table(
        "human_reviews",
        sa.Column("review_id", sa.String(length=36), nullable=False),
        sa.Column("grievance_id", sa.String(length=36), nullable=False),
        sa.Column("reason_codes_json", sa.Text(), nullable=False),
        sa.Column("reviewer_id", sa.String(length=80), nullable=True),
        sa.Column("decision", sa.String(length=32), nullable=False),
        sa.Column("reason", sa.Text(), nullable=True),
        sa.Column("reviewed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["grievance_id"], ["grievances.grievance_id"]),
        sa.PrimaryKeyConstraint("review_id"),
    )
    op.create_index("ix_human_reviews_grievance_id", "human_reviews", ["grievance_id"])
    op.create_index("ix_human_reviews_decision", "human_reviews", ["decision"])

    op.create_table(
        "notifications",
        sa.Column("notification_id", sa.String(length=36), nullable=False),
        sa.Column("grievance_id", sa.String(length=36), nullable=False),
        sa.Column("channel", sa.String(length=64), nullable=False),
        sa.Column("payload_redacted", sa.Text(), nullable=False),
        sa.Column("simulated_status", sa.String(length=32), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["grievance_id"], ["grievances.grievance_id"]),
        sa.PrimaryKeyConstraint("notification_id"),
    )
    op.create_index("ix_notifications_grievance_id", "notifications", ["grievance_id"])

    op.create_table(
        "audit_events",
        sa.Column("event_id", sa.String(length=36), nullable=False),
        sa.Column("actor_type", sa.String(length=32), nullable=False),
        sa.Column("actor_id", sa.String(length=80), nullable=False),
        sa.Column("agent_name", sa.String(length=64), nullable=True),
        sa.Column("model_version", sa.String(length=64), nullable=True),
        sa.Column("action", sa.String(length=64), nullable=False),
        sa.Column("entity_type", sa.String(length=32), nullable=False),
        sa.Column("entity_id", sa.String(length=64), nullable=False),
        sa.Column("confidence", sa.Float(), nullable=True),
        sa.Column("reasoning_summary", sa.Text(), nullable=False),
        sa.Column("policy_rule", sa.String(length=64), nullable=True),
        sa.Column("input_ref", sa.String(length=128), nullable=True),
        sa.Column("output_ref", sa.String(length=128), nullable=True),
        sa.Column("result", sa.String(length=32), nullable=False),
        sa.Column("timestamp", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("event_id"),
    )
    op.create_index("ix_audit_events_actor_type", "audit_events", ["actor_type"])
    op.create_index("ix_audit_events_entity_id", "audit_events", ["entity_id"])
    op.create_index("ix_audit_events_timestamp", "audit_events", ["timestamp"])


def downgrade() -> None:
    op.drop_table("audit_events")
    op.drop_table("notifications")
    op.drop_table("human_reviews")
    op.drop_table("escalations")
    op.drop_table("sla_predictions")
    op.drop_table("precedent_links")
    op.drop_table("case_links")
    op.drop_table("status_history")
    op.drop_table("grievances")
    op.drop_table("incidents")
    op.drop_table("historical_grievances")
    op.drop_table("categories")
    op.drop_table("departments")
