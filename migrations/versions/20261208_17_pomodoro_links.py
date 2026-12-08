"""Link Pomodoro sessions to projects, time blocks and planned cycle counts.

Revision ID: 20261208_17
Revises: 20261208_16
"""

from alembic import op
import sqlalchemy as sa

revision = "20261208_17"
down_revision = "20261208_16"
branch_labels = None
depends_on = None


def upgrade():
    with op.batch_alter_table("pomodoro_sessions") as batch_op:
        batch_op.add_column(sa.Column("project_id", sa.Integer(), nullable=True))
        batch_op.add_column(sa.Column("project_title_snapshot", sa.String(length=200), nullable=True))
        batch_op.add_column(sa.Column("time_block_id", sa.Integer(), nullable=True))
        batch_op.add_column(sa.Column("time_block_title_snapshot", sa.String(length=200), nullable=True))
        batch_op.add_column(sa.Column("planned_cycles", sa.Integer(), nullable=True))
        batch_op.create_foreign_key(
            "fk_pomodoro_sessions_project_id",
            "tasks",
            ["project_id"],
            ["id"],
            ondelete="SET NULL",
        )
        batch_op.create_foreign_key(
            "fk_pomodoro_sessions_time_block_id",
            "time_blocks",
            ["time_block_id"],
            ["id"],
            ondelete="SET NULL",
        )
        batch_op.create_check_constraint(
            "ck_pomodoro_sessions_planned_cycles",
            "planned_cycles IS NULL OR planned_cycles >= 1",
        )
        batch_op.create_index("ix_pomodoro_sessions_project_id", ["project_id"])
        batch_op.create_index("ix_pomodoro_sessions_time_block_id", ["time_block_id"])


def downgrade():
    with op.batch_alter_table("pomodoro_sessions") as batch_op:
        batch_op.drop_index("ix_pomodoro_sessions_time_block_id")
        batch_op.drop_index("ix_pomodoro_sessions_project_id")
        batch_op.drop_constraint("ck_pomodoro_sessions_planned_cycles", type_="check")
        batch_op.drop_constraint("fk_pomodoro_sessions_time_block_id", type_="foreignkey")
        batch_op.drop_constraint("fk_pomodoro_sessions_project_id", type_="foreignkey")
        batch_op.drop_column("planned_cycles")
        batch_op.drop_column("time_block_title_snapshot")
        batch_op.drop_column("time_block_id")
        batch_op.drop_column("project_title_snapshot")
        batch_op.drop_column("project_id")
