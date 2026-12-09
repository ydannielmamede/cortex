"""Add project_templates table for reusable project blueprints and checklists.

Revision ID: 20261208_20
Revises: 20261208_19
"""

from alembic import op
import sqlalchemy as sa

revision = "20261208_20"
down_revision = "20261208_19"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "project_templates",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("name", sa.String(length=120), nullable=False, unique=True),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("project_color", sa.String(length=7), nullable=False, server_default="#6366f1"),
        sa.Column("structure_json", sa.Text(), nullable=False, server_default="{}"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )


def downgrade():
    op.drop_table("project_templates")
