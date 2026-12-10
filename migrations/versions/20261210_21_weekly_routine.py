"""Add weekly routine tables and optional routine_block_id link on time_blocks.

Revision ID: 20261210_21
Revises: 20261208_20
"""

from alembic import op
import sqlalchemy as sa

revision = "20261210_21"
down_revision = "20261208_20"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "routine_blocks",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("weekdays", sa.String(length=20), nullable=False),
        sa.Column("start_minute", sa.Integer(), nullable=False),
        sa.Column("end_minute", sa.Integer(), nullable=False),
        sa.Column("color", sa.String(length=7), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("start_minute >= 0 AND start_minute < 1440", name="ck_routine_blocks_start_minute"),
        sa.CheckConstraint("end_minute > start_minute AND end_minute <= 1440", name="ck_routine_blocks_end_minute"),
    )

    op.create_table(
        "routine_day_notes",
        sa.Column("weekday", sa.Integer(), primary_key=True),
        sa.Column("note", sa.Text(), nullable=True),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("weekday >= 1 AND weekday <= 7", name="ck_routine_day_notes_weekday"),
    )

    op.create_table(
        "routine_applied_days",
        sa.Column("applied_date", sa.Date(), primary_key=True),
        sa.Column("applied_at", sa.DateTime(timezone=True), nullable=False),
    )

    with op.batch_alter_table("time_blocks") as batch_op:
        batch_op.add_column(sa.Column("routine_block_id", sa.Integer(), nullable=True))
        batch_op.create_foreign_key(
            "fk_time_blocks_routine_block_id",
            "routine_blocks",
            ["routine_block_id"],
            ["id"],
            ondelete="SET NULL",
        )
        batch_op.create_index("ix_time_blocks_routine_block_id", ["routine_block_id"])


def downgrade():
    with op.batch_alter_table("time_blocks") as batch_op:
        batch_op.drop_index("ix_time_blocks_routine_block_id")
        batch_op.drop_constraint("fk_time_blocks_routine_block_id", type_="foreignkey")
        batch_op.drop_column("routine_block_id")

    op.drop_table("routine_applied_days")
    op.drop_table("routine_day_notes")
    op.drop_table("routine_blocks")
