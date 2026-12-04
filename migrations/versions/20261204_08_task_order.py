"""Persist task board order.

Revision ID: 20261204_08
Revises: 20261202_07
"""

from collections import defaultdict

from alembic import op
import sqlalchemy as sa

revision = "20261204_08"
down_revision = "20261202_07"
branch_labels = None
depends_on = None


def upgrade():
    with op.batch_alter_table("tasks") as batch_op:
        batch_op.add_column(
            sa.Column("ordem", sa.Float(), nullable=False, server_default=sa.text("1000"))
        )

    connection = op.get_bind()
    tasks = connection.execute(
        sa.text(
            "SELECT id, status FROM tasks "
            "ORDER BY status, created_at DESC, id ASC"
        )
    ).all()
    next_order = defaultdict(int)
    for task_id, status in tasks:
        next_order[status] += 1000
        connection.execute(
            sa.text("UPDATE tasks SET ordem = :ordem WHERE id = :task_id"),
            {"ordem": next_order[status], "task_id": task_id},
        )


def downgrade():
    with op.batch_alter_table("tasks") as batch_op:
        batch_op.drop_column("ordem")
