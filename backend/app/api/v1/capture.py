from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session, selectinload

from datetime import datetime

from backend.app.api.deps import require_auth
from backend.app.db.session import get_db
from backend.app.models.models import Category, ProjectDirectory, Subtask, Task, TaskPriority, TaskStatus
from backend.app.schemas.capture import CapturePreviewOut, CaptureRequest, DirectoryPreview
from backend.app.services.ai_capture import AICaptureError, capture_tasks
from backend.app.services.category_matcher import match_category
from backend.app.services.project_completion import refresh_project_completion

router = APIRouter(prefix="/capture", tags=["capture"])


@router.post("/preview", response_model=CapturePreviewOut, dependencies=[Depends(require_auth)])
async def preview_capture(payload: CaptureRequest, db: Session = Depends(get_db)):
    existing = db.query(Category).order_by(Category.name).all()
    existing_names = [category.name for category in existing]
    projects = (
        db.query(Task)
        .options(selectinload(Task.directories))
        .filter(Task.is_project.is_(True), Task.is_archived.is_(False))
        .order_by(Task.title)
        .all()
    )
    project_context = [
        {
            "name": project.title,
            "directories": [directory.name for directory in project.directories],
        }
        for project in projects
    ]
    try:
        response = await capture_tasks(payload.text, existing_names, project_context)
    except AICaptureError as error:
        raise HTTPException(status_code=502, detail=str(error))

    for task in response.tasks:
        task.category = match_category(task.category, existing_names)
    return CapturePreviewOut(tasks=response.tasks, directories=response.directories)


@router.post("/confirm", dependencies=[Depends(require_auth)])
def confirm_capture(payload: CapturePreviewOut, db: Session = Depends(get_db)):
    projects = {
        project.title.casefold(): project
        for project in db.query(Task).filter(
            Task.is_project.is_(True),
            Task.is_archived.is_(False),
        ).all()
    }
    saved = 0
    linked_project_ids = set()
    for preview in payload.tasks:
        if preview.is_project:
            category = db.query(Category).filter(Category.name == preview.category).first()
            if not category:
                category = Category(name=preview.category, color="#64748B")
                db.add(category)
                db.flush()
            project = Task(
                title=preview.title,
                description=preview.description or None,
                category_id=category.id,
                is_project=True,
                priority=TaskPriority(preview.priority),
                due_at=None,
                estimated_minutes=preview.estimated_minutes,
                status=TaskStatus(preview.status),
                completed_at=datetime.utcnow() if preview.status == "Concluído" else None,
            )
            db.add(project)
            db.flush()
            projects[project.title.casefold()] = project

    directory_map = {}
    directory_requests = list(payload.directories)
    for preview in payload.tasks:
        if preview.directory_name:
            if not preview.project_name:
                raise HTTPException(422, "Uma tarefa em diretório precisa estar vinculada a um projeto")
            directory_requests.append(
                DirectoryPreview(project_name=preview.project_name, name=preview.directory_name)
            )

    for directory_preview in directory_requests:
        project = projects.get(directory_preview.project_name.strip().casefold())
        if not project:
            raise HTTPException(422, f"Projeto não encontrado: {directory_preview.project_name}")
        key = (project.id, directory_preview.name.strip().casefold())
        if not key[1]:
            raise HTTPException(422, "O diretório precisa ter um nome")
        directory = directory_map.get(key)
        if not directory:
            directory = next(
                (
                    existing_directory
                    for existing_directory in project.directories
                    if existing_directory.name.casefold() == key[1]
                ),
                None,
            )
        if not directory:
            directory = ProjectDirectory(project_id=project.id, name=directory_preview.name.strip())
            db.add(directory)
            db.flush()
        directory_map[key] = directory

    for preview in payload.tasks:
        if preview.is_project:
            saved += 1
            continue
        category = db.query(Category).filter(Category.name == preview.category).first()
        if not category:
            category = Category(name=preview.category, color="#64748B")
            db.add(category)
            db.flush()

        project = projects.get(preview.project_name.strip().casefold()) if preview.project_name else None
        if preview.project_name and not project:
            raise HTTPException(422, f"Projeto não encontrado: {preview.project_name}")
        directory = None
        if preview.directory_name:
            directory = directory_map[(project.id, preview.directory_name.strip().casefold())]

        task = Task(
            title=preview.title,
            description=preview.description or None,
            category_id=category.id,
            is_project=preview.is_project,
            priority=TaskPriority(preview.priority),
            due_at=None if preview.is_project else preview.due_at,
            estimated_minutes=preview.estimated_minutes,
            status=TaskStatus(preview.status),
            completed_at=datetime.utcnow() if preview.status == "Concluído" else None,
            parent_task_id=project.id if project and not directory else None,
            directory_id=directory.id if directory else None,
        )
        db.add(task)
        db.flush()
        if project:
            linked_project_ids.add(project.id)
        for subtask in ([] if preview.is_project else preview.subtasks):
            db.add(Subtask(task_id=task.id, title=subtask.title, completed=subtask.completed))
        saved += 1
    for project_id in linked_project_ids:
        refresh_project_completion(db, project_id)
    db.commit()
    return {"saved": saved}
