"""Add is_reminder and make task categories optional.

Revision ID: 20261204_09
Revises: 20261204_08
"""

from alembic import op
import sqlalchemy as sa

revision = "20261204_09"
down_revision = "20261204_08"
branch_labels = None
depends_on = None


def upgrade():
    with op.batch_alter_table("tasks") as batch_op:
        batch_op.alter_column("category_id", existing_type=sa.Integer(), nullable=True)
        batch_op.add_column(
            sa.Column("is_reminder", sa.Boolean(), nullable=False, server_default=sa.text("0"))
        )

    connection = op.get_bind()
    connection.execute(
        sa.text(
            """
            UPDATE tasks
            SET is_reminder = 1,
                due_at = COALESCE(due_at, created_at)
            WHERE is_project = 0
              AND parent_task_id IS NULL
              AND directory_id IS NULL
            """
        )
    )


def downgrade():
    connection = op.get_bind()
    fallback_category_id = connection.execute(
        sa.text("SELECT id FROM categories ORDER BY id ASC LIMIT 1")
    ).scalar()
    if fallback_category_id is None:
        result = connection.execute(
            sa.text("INSERT INTO categories (name, color) VALUES ('Geral', '#64748B')")
        )
        fallback_category_id = result.lastrowid

    connection.execute(
        sa.text("UPDATE tasks SET category_id = :cat_id WHERE category_id IS NULL"),
        {"cat_id": fallback_category_id},
    )

    with op.batch_alter_table("tasks") as batch_op:
        batch_op.drop_column("is_reminder")
        batch_op.alter_column("category_id", existing_type=sa.Integer(), nullable=False)
