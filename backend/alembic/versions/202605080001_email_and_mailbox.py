"""email and mailbox

Revision ID: 202605080001
Revises: 202605070004
Create Date: 2026-05-08 00:01:00.000000
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "202605080001"
down_revision: Union[str, None] = "202605070004"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("projects", sa.Column("client_email", sa.String(length=255), nullable=True))
    op.add_column("projects", sa.Column("status", sa.String(length=20), nullable=False, server_default="pendiente"))
    op.create_index("ix_projects_status", "projects", ["status"])
    op.alter_column("projects", "status", server_default=None)

    op.add_column("tasks", sa.Column("client_email", sa.String(length=255), nullable=True))

    op.create_table(
        "mailbox_messages",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("message_id", sa.String(length=255), nullable=False),
        sa.Column("sender", sa.String(length=255), nullable=True),
        sa.Column("subject", sa.String(length=255), nullable=True),
        sa.Column("received_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("snippet", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("ix_mailbox_messages_message_id", "mailbox_messages", ["message_id"], unique=True)


def downgrade() -> None:
    op.drop_index("ix_mailbox_messages_message_id", table_name="mailbox_messages")
    op.drop_table("mailbox_messages")
    op.drop_column("tasks", "client_email")
    op.drop_index("ix_projects_status", table_name="projects")
    op.drop_column("projects", "status")
    op.drop_column("projects", "client_email")
