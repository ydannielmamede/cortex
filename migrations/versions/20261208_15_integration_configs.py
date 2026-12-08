"""Add integration_configs table for encrypted AI and Telegram settings.

Revision ID: 20261208_15
Revises: 20261208_14
"""

from alembic import op
import sqlalchemy as sa

revision = "20261208_15"
down_revision = "20261208_14"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "integration_configs",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("key", sa.String(length=64), nullable=False),
        sa.Column("is_enabled", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("config_json", sa.Text(), nullable=False, server_default="{}"),
        sa.Column("encrypted_secret", sa.Text(), nullable=True),
        sa.Column("secret_hint", sa.String(length=32), nullable=True),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_integration_configs_key", "integration_configs", ["key"], unique=True)


def downgrade():
    op.drop_index("ix_integration_configs_key", table_name="integration_configs")
    op.drop_table("integration_configs")
