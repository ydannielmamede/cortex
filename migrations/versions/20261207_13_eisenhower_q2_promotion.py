"""Add Q2 auto-promotion settings and audit timestamp to tasks.

Revision ID: 20261207_13
Revises: 20261207_12
"""

from alembic import op
import sqlalchemy as sa

revision = "20261207_13"
down_revision = "20261207_12"
branch_labels = None
depends_on = None


def upgrade():
    with op.batch_alter_table("tasks") as batch_op:
        batch_op.add_column(sa.Column("q2_promote_days_before", sa.Integer(), nullable=True))
        batch_op.add_column(sa.Column("auto_promoted_at", sa.DateTime(timezone=True), nullable=True))


def downgrade():
    with op.batch_alter_table("tasks") as batch_op:
        batch_op.drop_column("auto_promoted_at")
        batch_op.drop_column("q2_promote_days_before")
