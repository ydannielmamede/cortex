"""Add time_blocks table for daily time blocking.

Revision ID: 20261208_14
Revises: 20261207_13
"""

from alembic import op
import sqlalchemy as sa

revision = "20261208_14"
down_revision = "20261207_13"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "time_blocks",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("block_date", sa.Date(), nullable=False),
        sa.Column("start_minute", sa.Integer(), nullable=False),
        sa.Column("end_minute", sa.Integer(), nullable=False),
        sa.Column(
            "task_id",
            sa.Integer(),
            sa.ForeignKey("tasks.id", ondelete="CASCADE"),
            nullable=True,
        ),
        sa.Column("title", sa.String(length=200), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("start_minute >= 0 AND start_minute < 1440", name="ck_time_blocks_start_minute"),
        sa.CheckConstraint("end_minute > start_minute AND end_minute <= 1440", name="ck_time_blocks_end_minute"),
    )
    op.create_index("ix_time_blocks_block_date", "time_blocks", ["block_date"])
    op.create_index("ix_time_blocks_task_id", "time_blocks", ["task_id"])


def downgrade():
    op.drop_index("ix_time_blocks_task_id", table_name="time_blocks")
    op.drop_index("ix_time_blocks_block_date", table_name="time_blocks")
    op.drop_table("time_blocks")
