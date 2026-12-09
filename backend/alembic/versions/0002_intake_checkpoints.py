"""Additive Layer 3.2 schema: intake_sessions and LangGraph PostgreSQL checkpoints.

Revision ID: 0002_intake_checkpoints
Revises: 0001_initial_schema
Create Date: 2026-12-09
"""

from typing import Sequence, Union

from alembic import context as alembic_context
from alembic import op
import sqlalchemy as sa

from app.core.config import settings
from app.db.checkpointer import REQUIRED_CHECKPOINT_TABLES, setup_postgres_checkpoint_tables

revision: str = "0002_intake_checkpoints"
down_revision: Union[str, Sequence[str], None] = "0001_initial_schema"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "intake_sessions",
        sa.Column("request_id", sa.String(length=64), nullable=False),
        sa.Column("citizen_session_id", sa.String(length=64), nullable=False),
        sa.Column("owner_actor_id", sa.String(length=80), nullable=False),
        sa.Column("intake_mode", sa.String(length=16), nullable=False),
        sa.Column("language_hint", sa.String(length=8), nullable=False),
        sa.Column("status", sa.String(length=32), nullable=False),
        sa.Column("clarification_round", sa.Integer(), nullable=False),
        sa.Column("sensitive", sa.Boolean(), nullable=False),
        sa.Column("identity_hiding", sa.Boolean(), nullable=False),
        sa.Column("external_tracing_enabled", sa.Boolean(), nullable=False),
        sa.Column("grievance_id", sa.String(length=36), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["grievance_id"], ["grievances.grievance_id"]),
        sa.PrimaryKeyConstraint("request_id"),
        sa.UniqueConstraint("grievance_id"),
    )
    op.create_index("ix_intake_sessions_citizen_session_id", "intake_sessions", ["citizen_session_id"])
    op.create_index("ix_intake_sessions_owner_actor_id", "intake_sessions", ["owner_actor_id"])
    op.create_index("ix_intake_sessions_status", "intake_sessions", ["status"])
    op.create_index("ix_intake_sessions_grievance_id", "intake_sessions", ["grievance_id"])

    if not alembic_context.is_offline_mode():
        bind = op.get_bind()
        if bind.dialect.name == "postgresql" and settings.is_postgres_configured():
            setup_postgres_checkpoint_tables(settings, for_migrations=True)


def downgrade() -> None:
    if not alembic_context.is_offline_mode():
        bind = op.get_bind()
        if bind.dialect.name == "postgresql":
            for table_name in reversed(REQUIRED_CHECKPOINT_TABLES):
                op.execute(sa.text(f"DROP TABLE IF EXISTS {table_name} CASCADE"))

    op.drop_index("ix_intake_sessions_grievance_id", table_name="intake_sessions")
    op.drop_index("ix_intake_sessions_status", table_name="intake_sessions")
    op.drop_index("ix_intake_sessions_owner_actor_id", table_name="intake_sessions")
    op.drop_index("ix_intake_sessions_citizen_session_id", table_name="intake_sessions")
    op.drop_table("intake_sessions")
