from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session, selectinload

from backend.app.api.deps import require_auth
from backend.app.db.session import get_db
from backend.app.models.models import ProjectDirectory, Task, TaskStatus
from backend.app.schemas.schemas import (
    ProjectArchiveUpdate,
    ProjectCreate,
    ProjectDirectoryCreate,
    ProjectOut,
    ProjectTaskCreate,
    ProjectTaskMove,
    ProjectTemplateCreate,
    ProjectTemplateInstantiate,
    ProjectTemplateOut,
)
from backend.app.services.eisenhower import priority_for_quadrant
from backend.app.services.pomodoro import attach_project_focus_stats
from backend.app.services.project_completion import refresh_project_completion
from backend.app.services.project_templates import (
    create_project_template,
    delete_project_template,
    instantiate_project_template,
    list_project_templates,
)
from backend.app.services.task_ordering import append_task_to_column

router = APIRouter(prefix="/projects", tags=["projects"])


def project_query(db: Session):
    return db.query(Task).options(
        selectinload(Task.project_tasks).selectinload(Task.subtasks),
        selectinload(Task.directories).selectinload(ProjectDirectory.tasks).selectinload(Task.subtasks),
    )


def get_project(db: Session, project_id: int) -> Task:
    project = project_query(db).filter(Task.id == project_id, Task.is_project.is_(True)).one_or_none()
    if not project:
        raise HTTPException(404, "Projeto não encontrado")
    attach_project_focus_stats(db, [project])
    return project


@router.get("", response_model=list[ProjectOut], dependencies=[Depends(require_auth)])
def list_projects(archived: bool = False, db: Session = Depends(get_db)):
    projects = (
        project_query(db)
        .filter(Task.is_project.is_(True), Task.is_archived.is_(archived))
        .order_by(Task.created_at.desc())
        .all()
    )
    return attach_project_focus_stats(db, projects)


@router.post("", response_model=ProjectOut, status_code=status.HTTP_201_CREATED, dependencies=[Depends(require_auth)])
def create_project(payload: ProjectCreate, db: Session = Depends(get_db)):
    project = Task(
        title=payload.title,
        description=payload.description,
        project_color=payload.project_color,
        priority=payload.priority,
        status=TaskStatus.TODO,
        is_project=True,
        is_reminder=False,
        due_at=None,
    )
    db.add(project)
    db.commit()
    return get_project(db, project.id)


@router.get("/templates", response_model=list[ProjectTemplateOut], dependencies=[Depends(require_auth)])
def get_project_templates(db: Session = Depends(get_db)):
    return list_project_templates(db)


@router.post(
    "/templates",
    response_model=ProjectTemplateOut,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_auth)],
)
def save_project_template(payload: ProjectTemplateCreate, db: Session = Depends(get_db)):
    return create_project_template(db, payload)


@router.post(
    "/templates/{template_id}/instantiate",
    response_model=ProjectOut,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_auth)],
)
def create_project_from_template(
    template_id: int,
    payload: ProjectTemplateInstantiate | None = None,
    db: Session = Depends(get_db),
):
    project_id = instantiate_project_template(db, template_id, payload)
    return get_project(db, project_id)


@router.delete(
    "/templates/{template_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[Depends(require_auth)],
)
def remove_project_template(template_id: int, db: Session = Depends(get_db)):
    delete_project_template(db, template_id)


@router.patch(
    "/{project_id}/archive",
    response_model=ProjectOut,
    dependencies=[Depends(require_auth)],
)
def update_project_archive(
    project_id: int,
    payload: ProjectArchiveUpdate,
    db: Session = Depends(get_db),
):
    project = get_project(db, project_id)
    project.is_archived = payload.is_archived
    db.commit()
    return get_project(db, project.id)


@router.delete(
    "/{project_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[Depends(require_auth)],
)
def delete_project(project_id: int, db: Session = Depends(get_db)):
    project = get_project(db, project_id)
    for task in project.project_tasks:
        task.parent_task_id = None
    for directory in project.directories:
        for task in directory.tasks:
            task.directory_id = None
        db.delete(directory)
    db.delete(project)
    db.commit()


@router.post(
    "/{project_id}/directories",
    response_model=ProjectOut,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_auth)],
)
def create_project_directory(project_id: int, payload: ProjectDirectoryCreate, db: Session = Depends(get_db)):
    project = get_project(db, project_id)
    name = payload.name.strip()
    if not name:
        raise HTTPException(422, "O diretório precisa ter um nome")
    if any(directory.name.casefold() == name.casefold() for directory in project.directories):
        raise HTTPException(409, "Já existe um diretório com esse nome neste projeto")
    directory = ProjectDirectory(project_id=project.id, name=name)
    db.add(directory)
    db.commit()
    return get_project(db, project.id)


def create_project_task(
    project: Task,
    payload: ProjectTaskCreate,
    db: Session,
    directory: ProjectDirectory | None = None,
):
    effective_priority = priority_for_quadrant(payload.eisenhower_quadrant) or payload.priority
    task = Task(
        title=payload.title,
        description=payload.description,
        is_project=False,
        is_reminder=False,
        priority=effective_priority,
        eisenhower_quadrant=payload.eisenhower_quadrant,
        q2_promote_days_before=payload.q2_promote_days_before,
        due_at=payload.due_at,
        estimated_minutes=payload.estimated_minutes,
        status=TaskStatus.TODO,
        parent_task_id=project.id if directory is None else None,
        directory_id=directory.id if directory else None,
    )
    db.add(task)
    db.flush()
    append_task_to_column(db, task)
    refresh_project_completion(db, project.id)
    db.commit()
    return get_project(db, project.id)


@router.post(
    "/{project_id}/tasks",
    response_model=ProjectOut,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_auth)],
)
def add_project_task(project_id: int, payload: ProjectTaskCreate, db: Session = Depends(get_db)):
    return create_project_task(get_project(db, project_id), payload, db)


@router.post(
    "/{project_id}/directories/{directory_id}/tasks",
    response_model=ProjectOut,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_auth)],
)
def add_directory_task(
    project_id: int,
    directory_id: int,
    payload: ProjectTaskCreate,
    db: Session = Depends(get_db),
):
    project = get_project(db, project_id)
    directory = db.get(ProjectDirectory, directory_id)
    if not directory or directory.project_id != project.id:
        raise HTTPException(404, "Diretório não encontrado neste projeto")
    return create_project_task(project, payload, db, directory)


@router.patch(
    "/{project_id}/tasks/{task_id}/location",
    response_model=ProjectOut,
    dependencies=[Depends(require_auth)],
)
def move_project_task(
    project_id: int,
    task_id: int,
    payload: ProjectTaskMove,
    db: Session = Depends(get_db),
):
    project = get_project(db, project_id)
    task = db.get(Task, task_id)
    if not task or task.is_project:
        raise HTTPException(404, "Tarefa não encontrada neste projeto")
    belongs_to_project = task.parent_task_id == project.id
    if task.directory_id:
        current_directory = db.get(ProjectDirectory, task.directory_id)
        belongs_to_project = bool(current_directory and current_directory.project_id == project.id)
    if not belongs_to_project:
        raise HTTPException(404, "Tarefa não encontrada neste projeto")

    directory = None
    if payload.directory_id is not None:
        directory = db.get(ProjectDirectory, payload.directory_id)
        if not directory or directory.project_id != project.id:
            raise HTTPException(404, "Diretório não encontrado neste projeto")
    task.directory_id = directory.id if directory else None
    task.parent_task_id = None if directory else project.id
    db.commit()
    return get_project(db, project.id)
