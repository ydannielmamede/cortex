"""Add telegram_notification_logs table for idempotent proactive notifications.

Revision ID: 20261208_19
Revises: 20261208_18
"""

from alembic import op
import sqlalchemy as sa

revision = "20261208_19"
down_revision = "20261208_18"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "telegram_notification_logs",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("dedup_key", sa.String(length=160), nullable=False, unique=True),
        sa.Column("kind", sa.String(length=32), nullable=False),
        sa.Column("sent_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index(
        "ix_telegram_notification_logs_dedup_key",
        "telegram_notification_logs",
        ["dedup_key"],
        unique=True,
    )
    op.create_index(
        "ix_telegram_notification_logs_sent_at",
        "telegram_notification_logs",
        ["sent_at"],
    )


def downgrade():
    op.drop_index("ix_telegram_notification_logs_sent_at", table_name="telegram_notification_logs")
    op.drop_index("ix_telegram_notification_logs_dedup_key", table_name="telegram_notification_logs")
    op.drop_table("telegram_notification_logs")
