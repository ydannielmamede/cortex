"""Add project archiving.

Revision ID: 20261202_07
Revises: 20261202_06
"""

from alembic import op
import sqlalchemy as sa

revision = "20261202_07"
down_revision = "20261202_06"
branch_labels = None
depends_on = None


def upgrade():
    with op.batch_alter_table("tasks") as batch_op:
        batch_op.add_column(
            sa.Column("is_archived", sa.Boolean(), nullable=False, server_default=sa.false())
        )


def downgrade():
    with op.batch_alter_table("tasks") as batch_op:
        batch_op.drop_column("is_archived")
