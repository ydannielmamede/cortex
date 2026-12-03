import logging

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session, selectinload

from datetime import datetime

from backend.app.api.deps import require_auth
from backend.app.db.session import get_db
from backend.app.models.models import Category, ProjectDirectory, Subtask, Task, TaskPriority, TaskStatus
from backend.app.schemas.capture import CaptureConfirmOut, CapturePreviewOut, CaptureRequest, DirectoryPreview
from backend.app.services.ai_capture import AICaptureError, capture_tasks
from backend.app.services.category_matcher import match_category
from backend.app.services.project_completion import refresh_project_completion

router = APIRouter(prefix="/capture", tags=["capture"])
logger = logging.getLogger(__name__)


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


@router.post("/confirm", response_model=CaptureConfirmOut, dependencies=[Depends(require_auth)])
def confirm_capture(payload: CapturePreviewOut, db: Session = Depends(get_db)):
    projects = {
        project.title.casefold(): project
        for project in db.query(Task)
        .options(selectinload(Task.directories))
        .filter(Task.is_project.is_(True), Task.is_archived.is_(False))
        .all()
    }
    task_results = [{"index": index, "saved": False, "error": None} for index in range(len(payload.tasks))]
    directory_results = [{"index": index, "saved": False, "error": None} for index in range(len(payload.directories))]
    linked_project_ids = set()
    saved = 0

    def get_category(name):
        category = db.query(Category).filter(Category.name == name).first()
        if not category:
            category = Category(name=name, color="#64748B")
            db.add(category)
            db.flush()
        return category

    def fail_result(result, error, context):
        logger.error(
            "Capture confirmation failed for %s: %s",
            context,
            error,
            exc_info=(type(error), error, error.__traceback__),
        )
        result["error"] = "Não foi possível salvar este item. Tente novamente."

    for index, preview in enumerate(payload.tasks):
        if preview.is_project:
            try:
                with db.begin_nested():
                    category = get_category(preview.category)
                    project = Task(
                        title=preview.title,
                        description=preview.description or None,
                        category_id=category.id,
                        is_project=True,
                        priority=TaskPriority(preview.priority),
                        due_at=None,
                        estimated_minutes=0,
                        status=TaskStatus(preview.status),
                        completed_at=datetime.utcnow() if preview.status == "Concluído" else None,
                    )
                    db.add(project)
                    db.flush()
                projects[project.title.casefold()] = project
                task_results[index]["saved"] = True
                task_results[index]["id"] = project.id
                saved += 1
            except Exception as error:
                fail_result(task_results[index], error, f"project index={index}")

    directory_map = {}
    for index, directory_preview in enumerate(payload.directories):
        try:
            project = projects.get(directory_preview.project_name.strip().casefold())
            if not project:
                raise ValueError(f"Projeto não encontrado: {directory_preview.project_name}")
            name = directory_preview.name.strip()
            if not name:
                raise ValueError("O diretório precisa ter um nome")
            key = (project.id, name.casefold())
            directory = directory_map.get(key) or next(
                (item for item in project.directories if item.name.casefold() == key[1]),
                None,
            )
            if not directory:
                with db.begin_nested():
                    directory = ProjectDirectory(project_id=project.id, name=name)
                    db.add(directory)
                    db.flush()
                project.directories.append(directory)
            directory_map[key] = directory
            directory_results[index]["saved"] = True
        except Exception as error:
            fail_result(directory_results[index], error, f"directory index={index}")

    for index, preview in enumerate(payload.tasks):
        if preview.is_project:
            continue
        try:
            project = projects.get(preview.project_name.strip().casefold()) if preview.project_name else None
            if preview.project_name and not project:
                raise ValueError(f"Projeto não encontrado: {preview.project_name}")
            directory = None
            if preview.directory_name:
                if not project:
                    raise ValueError("Uma tarefa em diretório precisa estar vinculada a um projeto")
                directory_name = preview.directory_name.strip()
                if not directory_name:
                    raise ValueError("O diretório precisa ter um nome")
                directory_key = (project.id, directory_name.casefold())
                directory = directory_map.get(directory_key)
                if not directory:
                    directory = next(
                        (item for item in project.directories if item.name.casefold() == directory_key[1]),
                        None,
                    )

            with db.begin_nested():
                category = get_category(preview.category)
                if preview.directory_name and not directory:
                    directory = ProjectDirectory(project_id=project.id, name=preview.directory_name.strip())
                    db.add(directory)
                    db.flush()
                    created_directory = directory
                else:
                    created_directory = None
                task = Task(
                    title=preview.title,
                    description=preview.description or None,
                    category_id=category.id,
                    is_project=False,
                    priority=TaskPriority(preview.priority),
                    due_at=preview.due_at,
                    estimated_minutes=preview.estimated_minutes,
                    status=TaskStatus(preview.status),
                    completed_at=datetime.utcnow() if preview.status == "Concluído" else None,
                    parent_task_id=project.id if project and not directory else None,
                    directory_id=directory.id if directory else None,
                )
                db.add(task)
                db.flush()
                for subtask in preview.subtasks:
                    db.add(Subtask(task_id=task.id, title=subtask.title, completed=subtask.completed))
                if project:
                    linked_project_ids.add(project.id)
            if project and created_directory:
                project.directories.append(created_directory)
                directory_map[(project.id, preview.directory_name.strip().casefold())] = created_directory
            task_results[index]["saved"] = True
            task_results[index]["id"] = task.id
            saved += 1
        except Exception as error:
            fail_result(task_results[index], error, f"task index={index}")

    for project_id in linked_project_ids:
        refresh_project_completion(db, project_id)
    db.commit()
    return {"saved": saved, "tasks": task_results, "directories": directory_results}
