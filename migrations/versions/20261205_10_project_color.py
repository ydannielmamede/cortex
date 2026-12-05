"""Add an independent color to projects.

Revision ID: 20261205_10
Revises: 20261204_09
"""

from alembic import op
import sqlalchemy as sa

revision = "20261205_10"
down_revision = "20261204_09"
branch_labels = None
depends_on = None


def upgrade():
    with op.batch_alter_table("tasks") as batch_op:
        batch_op.add_column(sa.Column("project_color", sa.String(length=7), nullable=True))


def downgrade():
    with op.batch_alter_table("tasks") as batch_op:
        batch_op.drop_column("project_color")
