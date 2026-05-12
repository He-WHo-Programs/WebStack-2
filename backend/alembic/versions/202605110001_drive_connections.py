"""drive connections

Revision ID: 202605110001
Revises: 202605080001
Create Date: 2026-05-11 00:01:00.000000
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "202605110001"
down_revision: Union[str, None] = "202605080001"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "drive_connections",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("client_id", sa.String(length=64), nullable=False),
        sa.Column("google_email", sa.String(length=255), nullable=True),
        sa.Column("refresh_token", sa.Text(), nullable=False),
        sa.Column("scope", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("ix_drive_connections_client_id", "drive_connections", ["client_id"], unique=True)


def downgrade() -> None:
    op.drop_index("ix_drive_connections_client_id", table_name="drive_connections")
    op.drop_table("drive_connections")
