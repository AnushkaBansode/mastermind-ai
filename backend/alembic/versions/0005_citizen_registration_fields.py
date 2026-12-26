"""Additive Milestone 4/10 schema: citizen consent timestamp and verification status fields.

Revision ID: 0005_citizen_registration_fields
Revises: 0004_citizen_accounts
Create Date: 2026-12-25
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0005_citizen_registration_fields"
down_revision: Union[str, Sequence[str], None] = "0004_citizen_accounts"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "citizen_accounts",
        sa.Column(
            "verification_status",
            sa.String(length=32),
            nullable=False,
            server_default="VERIFIED",
        ),
    )
    op.add_column(
        "citizen_accounts",
        sa.Column("consent_accepted_at", sa.DateTime(timezone=True), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("citizen_accounts", "consent_accepted_at")
    op.drop_column("citizen_accounts", "verification_status")
