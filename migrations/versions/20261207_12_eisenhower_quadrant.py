"""Add optional Eisenhower matrix quadrant to tasks (NULL = inbox).

Revision ID: 20261207_12
Revises: 20261205_11
"""

from alembic import op
import sqlalchemy as sa

revision = "20261207_12"
down_revision = "20261205_11"
branch_labels = None
depends_on = None


def upgrade():
    with op.batch_alter_table("tasks") as batch_op:
        batch_op.add_column(sa.Column("eisenhower_quadrant", sa.String(length=2), nullable=True))


def downgrade():
    with op.batch_alter_table("tasks") as batch_op:
        batch_op.drop_column("eisenhower_quadrant")
