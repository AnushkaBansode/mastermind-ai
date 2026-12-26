"""Additive Milestone 5/10 schema: citizen password reset token table.

Revision ID: 0006_citizen_password_reset_tokens
Revises: 0005_citizen_registration_fields
Create Date: 2026-12-25
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0006_citizen_reset_tokens"
down_revision: Union[str, Sequence[str], None] = "0005_citizen_registration_fields"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "citizen_password_reset_tokens",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("citizen_account_id", sa.String(length=36), nullable=False),
        sa.Column("token_hash", sa.String(length=64), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("used_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(
            ["citizen_account_id"],
            ["citizen_accounts.account_id"],
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("token_hash"),
    )
    op.create_index(
        "ix_citizen_password_reset_tokens_citizen_account_id",
        "citizen_password_reset_tokens",
        ["citizen_account_id"],
        unique=False,
        if_not_exists=True,
    )
    op.create_index(
        "ix_citizen_password_reset_tokens_token_hash",
        "citizen_password_reset_tokens",
        ["token_hash"],
        unique=True,
        if_not_exists=True,
    )
    op.create_index(
        "ix_citizen_password_reset_tokens_expires_at",
        "citizen_password_reset_tokens",
        ["expires_at"],
        unique=False,
        if_not_exists=True,
    )


def downgrade() -> None:
    op.drop_index(
        "ix_citizen_password_reset_tokens_expires_at",
        table_name="citizen_password_reset_tokens",
        if_exists=True,
    )
    op.drop_index(
        "ix_citizen_password_reset_tokens_token_hash",
        table_name="citizen_password_reset_tokens",
        if_exists=True,
    )
    op.drop_index(
        "ix_citizen_password_reset_tokens_citizen_account_id",
        table_name="citizen_password_reset_tokens",
        if_exists=True,
    )
    op.drop_table("citizen_password_reset_tokens")
