"""Add task checklist support.

Revision ID: 20261202_02
Revises: 20261202_01
"""

from alembic import op
import sqlalchemy as sa

revision = "20261202_02"
down_revision = "20261202_01"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "subtasks",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("task_id", sa.Integer(), nullable=False),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("completed", sa.Boolean(), nullable=False),
        sa.ForeignKeyConstraint(["task_id"], ["tasks.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )


def downgrade():
    op.drop_table("subtasks")
