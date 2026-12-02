"""Replace task groups with project directories.

Revision ID: 20261202_06
Revises: 20261202_05
"""

from datetime import datetime, timezone

from alembic import op
import sqlalchemy as sa

revision = "20261202_06"
down_revision = "20261202_05"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "project_directories",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("project_id", sa.Integer(), nullable=False),
        sa.Column("name", sa.String(length=100), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["project_id"], ["tasks.id"], ondelete="CASCADE"),
        sa.UniqueConstraint("project_id", "name", name="uq_project_directory_name"),
    )
    with op.batch_alter_table("tasks") as batch_op:
        batch_op.add_column(sa.Column("directory_id", sa.Integer(), nullable=True))
        batch_op.create_foreign_key(
            "fk_tasks_directory_id_project_directories",
            "project_directories",
            ["directory_id"],
            ["id"],
            ondelete="SET NULL",
        )

    connection = op.get_bind()
    groups = connection.execute(
        sa.text(
            """
            SELECT parent.id, parent.title, parent.parent_task_id
            FROM tasks AS parent
            JOIN tasks AS project ON project.id = parent.parent_task_id
            WHERE project.is_project = 1
              AND parent.is_project = 0
              AND EXISTS (SELECT 1 FROM tasks AS child WHERE child.parent_task_id = parent.id)
            """
        )
    ).mappings().all()

    for group in groups:
        result = connection.execute(
            sa.text(
                """
                INSERT INTO project_directories (project_id, name, created_at)
                VALUES (:project_id, :name, :created_at)
                """
            ),
            {
                "project_id": group["parent_task_id"],
                "name": group["title"][:100],
                "created_at": datetime.now(timezone.utc).replace(tzinfo=None),
            },
        )
        directory_id = result.lastrowid
        descendants = connection.execute(
            sa.text(
                """
                WITH RECURSIVE descendants(id) AS (
                    SELECT id FROM tasks WHERE parent_task_id = :group_id
                    UNION ALL
                    SELECT child.id FROM tasks AS child
                    JOIN descendants ON child.parent_task_id = descendants.id
                )
                SELECT id FROM descendants
                """
            ),
            {"group_id": group["id"]},
        ).scalars().all()
        if descendants:
            connection.execute(
                sa.text(
                    "UPDATE tasks SET parent_task_id = NULL, directory_id = :directory_id "
                    "WHERE id IN :task_ids"
                ).bindparams(sa.bindparam("task_ids", expanding=True)),
                {"directory_id": directory_id, "task_ids": descendants},
            )
        connection.execute(sa.text("DELETE FROM tasks WHERE id = :group_id"), {"group_id": group["id"]})


def downgrade():
    connection = op.get_bind()
    directories = connection.execute(
        sa.text("SELECT id, project_id, name FROM project_directories")
    ).mappings().all()

    for directory in directories:
        result = connection.execute(
            sa.text(
                """
                INSERT INTO tasks (
                    title, category_id, is_project, parent_task_id, priority, estimated_minutes,
                    status, created_at
                )
                SELECT :title, project.category_id, 0, project.id, 'MEDIUM', 0,
                       'TODO', CURRENT_TIMESTAMP
                FROM tasks AS project WHERE project.id = :project_id
                """
            ),
            {"title": directory["name"], "project_id": directory["project_id"]},
        )
        group_id = result.lastrowid
        connection.execute(
            sa.text("UPDATE tasks SET parent_task_id = :group_id WHERE directory_id = :directory_id"),
            {"group_id": group_id, "directory_id": directory["id"]},
        )

    with op.batch_alter_table("tasks") as batch_op:
        batch_op.drop_constraint("fk_tasks_directory_id_project_directories", type_="foreignkey")
        batch_op.drop_column("directory_id")
    op.drop_table("project_directories")
