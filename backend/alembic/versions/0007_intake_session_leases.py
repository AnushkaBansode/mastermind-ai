"""Additive Phase 2 Step 3.1 schema: durable intake lease recovery and fencing columns.

Revision ID: 0007_intake_session_leases
Revises: 0006_citizen_reset_tokens
Create Date: 2026-12-26
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0007_intake_session_leases"
down_revision: Union[str, Sequence[str], None] = "0006_citizen_reset_tokens"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("intake_sessions", sa.Column("lease_token", sa.String(length=64), nullable=True))
    op.add_column(
        "intake_sessions",
        sa.Column("lease_expires_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column("intake_sessions", sa.Column("lease_owner", sa.String(length=128), nullable=True))
    op.add_column("intake_sessions", sa.Column("prior_status", sa.String(length=32), nullable=True))
    op.create_index(
        "ix_intake_sessions_lease_expires_at",
        "intake_sessions",
        ["lease_expires_at"],
        unique=False,
        if_not_exists=True,
    )


def downgrade() -> None:
    op.drop_index(
        "ix_intake_sessions_lease_expires_at",
        table_name="intake_sessions",
        if_exists=True,
    )
    op.drop_column("intake_sessions", "prior_status")
    op.drop_column("intake_sessions", "lease_owner")
    op.drop_column("intake_sessions", "lease_expires_at")
    op.drop_column("intake_sessions", "lease_token")
