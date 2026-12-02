"""Add recurrence rules and independent occurrences.

Revision ID: 20261202_03
Revises: 20261202_02
"""

from alembic import op
import sqlalchemy as sa

revision = "20261202_03"
down_revision = "20261202_02"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "recurrence_rules",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("task_id", sa.Integer(), nullable=False),
        sa.Column("kind", sa.String(length=20), nullable=False),
        sa.Column("interval", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("weekdays", sa.String(length=20), nullable=True),
        sa.Column("start_date", sa.Date(), nullable=False),
        sa.Column("end_date", sa.Date(), nullable=True),
        sa.ForeignKeyConstraint(["task_id"], ["tasks.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_table(
        "task_occurrences",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("rule_id", sa.Integer(), nullable=False),
        sa.Column("occurrence_date", sa.Date(), nullable=False),
        sa.Column("title_override", sa.String(length=200), nullable=True),
        sa.Column("status_override", sa.String(length=20), nullable=True),
        sa.Column("due_override", sa.DateTime(timezone=True), nullable=True),
        sa.Column("completed", sa.Boolean(), nullable=False, server_default="0"),
        sa.ForeignKeyConstraint(["rule_id"], ["recurrence_rules.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("rule_id", "occurrence_date", name="uq_rule_occurrence_date"),
    )


def downgrade():
    op.drop_table("task_occurrences")
    op.drop_table("recurrence_rules")
