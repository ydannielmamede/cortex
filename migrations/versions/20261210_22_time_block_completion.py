"""Add completed_at column to time_blocks for checking off routine/free blocks.

Revision ID: 20261210_22
Revises: 20261210_21
"""

from alembic import op
import sqlalchemy as sa

revision = "20261210_22"
down_revision = "20261210_21"
branch_labels = None
depends_on = None


def upgrade():
    with op.batch_alter_table("time_blocks") as batch_op:
        batch_op.add_column(sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True))


def downgrade():
    with op.batch_alter_table("time_blocks") as batch_op:
        batch_op.drop_column("completed_at")
