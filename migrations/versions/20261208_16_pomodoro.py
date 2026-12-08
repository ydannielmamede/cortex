"""Add pomodoro_settings and pomodoro_sessions tables.

Revision ID: 20261208_16
Revises: 20261208_15
"""

from alembic import op
import sqlalchemy as sa

revision = "20261208_16"
down_revision = "20261208_15"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "pomodoro_settings",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("focus_minutes", sa.Integer(), nullable=False, server_default="25"),
        sa.Column("short_break_minutes", sa.Integer(), nullable=False, server_default="5"),
        sa.Column("long_break_minutes", sa.Integer(), nullable=False, server_default="15"),
        sa.Column("cycles_before_long_break", sa.Integer(), nullable=False, server_default="4"),
        sa.Column("auto_start_breaks", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("auto_start_focus", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("sound_enabled", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("focus_minutes >= 1 AND focus_minutes <= 180", name="ck_pomodoro_focus_minutes"),
        sa.CheckConstraint("short_break_minutes >= 1 AND short_break_minutes <= 60", name="ck_pomodoro_short_break"),
        sa.CheckConstraint("long_break_minutes >= 1 AND long_break_minutes <= 90", name="ck_pomodoro_long_break"),
        sa.CheckConstraint("cycles_before_long_break >= 1 AND cycles_before_long_break <= 12", name="ck_pomodoro_cycles"),
    )

    op.create_table(
        "pomodoro_sessions",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("task_id", sa.Integer(), sa.ForeignKey("tasks.id", ondelete="SET NULL"), nullable=True),
        sa.Column("task_title_snapshot", sa.String(length=200), nullable=True),
        sa.Column("phase", sa.String(length=20), nullable=False),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column("planned_seconds", sa.Integer(), nullable=False),
        sa.Column("elapsed_seconds", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("cycle_index", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("resumed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("paused_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.CheckConstraint("planned_seconds > 0", name="ck_pomodoro_sessions_planned_seconds"),
        sa.CheckConstraint("elapsed_seconds >= 0", name="ck_pomodoro_sessions_elapsed_seconds"),
        sa.CheckConstraint("cycle_index >= 1", name="ck_pomodoro_sessions_cycle_index"),
    )
    op.create_index("ix_pomodoro_sessions_task_id", "pomodoro_sessions", ["task_id"])
    op.create_index("ix_pomodoro_sessions_status", "pomodoro_sessions", ["status"])
    op.create_index("ix_pomodoro_sessions_started_at", "pomodoro_sessions", ["started_at"])


def downgrade():
    op.drop_index("ix_pomodoro_sessions_started_at", table_name="pomodoro_sessions")
    op.drop_index("ix_pomodoro_sessions_status", table_name="pomodoro_sessions")
    op.drop_index("ix_pomodoro_sessions_task_id", table_name="pomodoro_sessions")
    op.drop_table("pomodoro_sessions")
    op.drop_table("pomodoro_settings")
