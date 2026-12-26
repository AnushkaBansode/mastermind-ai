"""Additive Milestone 2/10 schema: registered citizen accounts table.

Revision ID: 0004_citizen_accounts
Revises: 0003_production_indexes
Create Date: 2026-12-25
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0004_citizen_accounts"
down_revision: Union[str, Sequence[str], None] = "0003_production_indexes"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "citizen_accounts",
        sa.Column("account_id", sa.String(length=36), nullable=False),
        sa.Column("actor_id", sa.String(length=80), nullable=False),
        sa.Column("citizen_session_id", sa.String(length=64), nullable=False),
        sa.Column("full_name", sa.String(length=120), nullable=False, server_default=""),
        sa.Column("email", sa.String(length=254), nullable=False),
        sa.Column("mobile_number", sa.String(length=20), nullable=True),
        sa.Column("password_hash", sa.String(length=256), nullable=False),
        sa.Column("preferred_language", sa.String(length=8), nullable=False, server_default="en"),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("is_verified", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("last_login_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("account_id"),
        sa.UniqueConstraint("actor_id"),
        sa.UniqueConstraint("citizen_session_id"),
        sa.UniqueConstraint("email"),
    )
    op.create_index("ix_citizen_accounts_email", "citizen_accounts", ["email"], unique=True, if_not_exists=True)


def downgrade() -> None:
    op.drop_index("ix_citizen_accounts_email", table_name="citizen_accounts", if_exists=True)
    op.drop_table("citizen_accounts")
