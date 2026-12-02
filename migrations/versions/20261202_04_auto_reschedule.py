"""Track automatic rescheduling of overdue high-priority tasks.

Revision ID: 20261202_04
Revises: 20261202_03
"""

from alembic import op
import sqlalchemy as sa

revision = "20261202_04"
down_revision = "20261202_03"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column(
        "tasks",
        sa.Column("auto_rescheduled_at", sa.DateTime(timezone=True), nullable=True),
    )


def downgrade():
    op.drop_column("tasks", "auto_rescheduled_at")
