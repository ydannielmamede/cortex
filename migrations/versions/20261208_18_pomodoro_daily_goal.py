"""Add optional daily_goal_cycles to pomodoro_settings.

Revision ID: 20261208_18
Revises: 20261208_17
"""

from alembic import op
import sqlalchemy as sa

revision = "20261208_18"
down_revision = "20261208_17"
branch_labels = None
depends_on = None


def upgrade():
    with op.batch_alter_table("pomodoro_settings") as batch_op:
        batch_op.add_column(sa.Column("daily_goal_cycles", sa.Integer(), nullable=True))
        batch_op.create_check_constraint(
            "ck_pomodoro_daily_goal_cycles",
            "daily_goal_cycles IS NULL OR (daily_goal_cycles >= 1 AND daily_goal_cycles <= 24)",
        )


def downgrade():
    with op.batch_alter_table("pomodoro_settings") as batch_op:
        batch_op.drop_constraint("ck_pomodoro_daily_goal_cycles", type_="check")
        batch_op.drop_column("daily_goal_cycles")
