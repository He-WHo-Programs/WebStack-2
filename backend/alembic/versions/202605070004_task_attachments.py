"""task attachments

Revision ID: 202605070004
Revises: 202605070003
Create Date: 2026-05-07 00:04:00.000000
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "202605070004"
down_revision: Union[str, None] = "202605070003"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "tasks",
        sa.Column("attachments", sa.JSON(), nullable=False, server_default=sa.text("'[]'::json")),
    )
    op.alter_column("tasks", "attachments", server_default=None)


def downgrade() -> None:
    op.drop_column("tasks", "attachments")
