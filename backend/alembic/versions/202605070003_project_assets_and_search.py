"""project assets and search fields

Revision ID: 202605070003
Revises: 202605070002
Create Date: 2026-05-07 00:03:00.000000
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "202605070003"
down_revision: Union[str, None] = "202605070002"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("projects", sa.Column("description", sa.Text(), nullable=True))
    op.add_column("projects", sa.Column("logo_object_name", sa.String(length=255), nullable=True))
    op.add_column("projects", sa.Column("logo_filename", sa.String(length=255), nullable=True))
    op.add_column("projects", sa.Column("logo_content_type", sa.String(length=120), nullable=True))
    op.add_column(
        "projects",
        sa.Column("attachments", sa.JSON(), nullable=False, server_default=sa.text("'[]'::json")),
    )
    op.alter_column("projects", "attachments", server_default=None)


def downgrade() -> None:
    op.drop_column("projects", "attachments")
    op.drop_column("projects", "logo_content_type")
    op.drop_column("projects", "logo_filename")
    op.drop_column("projects", "logo_object_name")
    op.drop_column("projects", "description")
