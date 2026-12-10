"""Add optional project_id and directory_id links to routine_blocks.

Revision ID: 20261210_23
Revises: 20261210_22
"""

from alembic import op
import sqlalchemy as sa

revision = "20261210_23"
down_revision = "20261210_22"
branch_labels = None
depends_on = None


def upgrade():
    bind = op.get_bind()
    is_sqlite = bind.dialect.name == "sqlite"
    if is_sqlite:
        bind.exec_driver_sql("PRAGMA foreign_keys=OFF")
    try:
        with op.batch_alter_table("routine_blocks") as batch_op:
            batch_op.add_column(sa.Column("project_id", sa.Integer(), nullable=True))
            batch_op.add_column(sa.Column("directory_id", sa.Integer(), nullable=True))
            batch_op.create_foreign_key(
                "fk_routine_blocks_project_id",
                "tasks",
                ["project_id"],
                ["id"],
                ondelete="SET NULL",
            )
            batch_op.create_foreign_key(
                "fk_routine_blocks_directory_id",
                "project_directories",
                ["directory_id"],
                ["id"],
                ondelete="SET NULL",
            )
            batch_op.create_index("ix_routine_blocks_project_id", ["project_id"])
            batch_op.create_index("ix_routine_blocks_directory_id", ["directory_id"])
    finally:
        if is_sqlite:
            bind.exec_driver_sql("PRAGMA foreign_keys=ON")


def downgrade():
    bind = op.get_bind()
    is_sqlite = bind.dialect.name == "sqlite"
    if is_sqlite:
        bind.exec_driver_sql("PRAGMA foreign_keys=OFF")
    try:
        with op.batch_alter_table("routine_blocks") as batch_op:
            batch_op.drop_index("ix_routine_blocks_directory_id")
            batch_op.drop_index("ix_routine_blocks_project_id")
            batch_op.drop_constraint("fk_routine_blocks_directory_id", type_="foreignkey")
            batch_op.drop_constraint("fk_routine_blocks_project_id", type_="foreignkey")
            batch_op.drop_column("directory_id")
            batch_op.drop_column("project_id")
    finally:
        if is_sqlite:
            bind.exec_driver_sql("PRAGMA foreign_keys=ON")
