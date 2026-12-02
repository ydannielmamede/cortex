from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session, selectinload

from backend.app.api.deps import require_auth
from backend.app.db.session import get_db
from backend.app.models.models import Category, Task, TaskStatus
from backend.app.schemas.schemas import ProjectCreate, ProjectOut, ProjectTaskCreate

router = APIRouter(prefix="/projects", tags=["projects"])


@router.get("", response_model=list[ProjectOut], dependencies=[Depends(require_auth)])
def list_projects(db: Session = Depends(get_db)):
    return (
        db.query(Task)
        .options(selectinload(Task.category), selectinload(Task.project_tasks))
        .filter(Task.is_project.is_(True))
        .order_by(Task.created_at.desc())
        .all()
    )


@router.post("", response_model=ProjectOut, status_code=status.HTTP_201_CREATED, dependencies=[Depends(require_auth)])
def create_project(payload: ProjectCreate, db: Session = Depends(get_db)):
    if not db.get(Category, payload.category_id):
        raise HTTPException(404, "Categoria não encontrada")
    project = Task(
        title=payload.title,
        description=payload.description,
        category_id=payload.category_id,
        priority=payload.priority,
        status=TaskStatus.TODO,
        is_project=True,
        due_at=None,
    )
    db.add(project)
    db.commit()
    return db.query(Task).options(selectinload(Task.category), selectinload(Task.project_tasks)).filter(
        Task.id == project.id
    ).one()


@router.post(
    "/{project_id}/tasks",
    response_model=ProjectOut,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_auth)],
)
def create_project_task(project_id: int, payload: ProjectTaskCreate, db: Session = Depends(get_db)):
    project = db.get(Task, project_id)
    if not project or not project.is_project:
        raise HTTPException(404, "Projeto não encontrado")

    task = Task(
        title=payload.title,
        description=payload.description,
        category_id=project.category_id,
        priority=payload.priority,
        due_at=payload.due_at,
        estimated_minutes=payload.estimated_minutes,
        status=TaskStatus.TODO,
        parent_task_id=project.id,
    )
    db.add(task)
    db.commit()
    return db.query(Task).options(selectinload(Task.category), selectinload(Task.project_tasks)).filter(
        Task.id == project.id
    ).one()
