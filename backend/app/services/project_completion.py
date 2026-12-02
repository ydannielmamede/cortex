from sqlalchemy import or_
from sqlalchemy.orm import Session

from backend.app.models.models import ProjectDirectory, Task, TaskStatus


def refresh_project_completion(db: Session, project_id: int) -> None:
    project = db.get(Task, project_id)
    if not project or not project.is_project:
        return

    linked_tasks = (
        db.query(Task)
        .outerjoin(ProjectDirectory, Task.directory_id == ProjectDirectory.id)
        .filter(
            or_(
                Task.parent_task_id == project_id,
                ProjectDirectory.project_id == project_id,
            )
        )
        .all()
    )
    if not linked_tasks:
        return
    if all(task.status == TaskStatus.DONE for task in linked_tasks):
        project.status = TaskStatus.DONE
    elif project.status == TaskStatus.DONE:
        project.status = TaskStatus.TODO
