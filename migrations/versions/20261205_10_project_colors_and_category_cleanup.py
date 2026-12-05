"""Separate project colors from categories and remove project/task categories.

Revision ID: 20261205_11
Revises: 20261205_10
"""

from alembic import op
import sqlalchemy as sa

revision = "20261205_11"
down_revision = "20261205_10"
branch_labels = None
depends_on = None

PROJECT_COLORS = ("#16a34a", "#f97316", "#0d9488", "#2563eb", "#db2777", "#7c3aed")


def upgrade():
    connection = op.get_bind()
    projects = connection.execute(
        sa.text(
            """
            SELECT tasks.id, tasks.project_color, categories.color
            FROM tasks
            LEFT JOIN categories ON categories.id = tasks.category_id
            WHERE tasks.is_project = 1
            ORDER BY tasks.id
            """
        )
    ).all()
    for index, (project_id, project_color, category_color) in enumerate(projects):
        if project_color:
            continue
        connection.execute(
            sa.text("UPDATE tasks SET project_color = :color WHERE id = :project_id"),
            {
                "color": category_color or PROJECT_COLORS[index % len(PROJECT_COLORS)],
                "project_id": project_id,
            },
        )

    connection.execute(
        sa.text(
            """
            UPDATE tasks
            SET category_id = NULL
            WHERE is_project = 1
               OR parent_task_id IS NOT NULL
               OR directory_id IS NOT NULL
            """
        )
    )


def downgrade():
    pass
