import logging

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session, selectinload

from datetime import datetime

from backend.app.api.deps import require_auth
from backend.app.db.session import get_db
from backend.app.core.config import settings
from backend.app.models.models import Category, ProjectDirectory, Subtask, Task, TaskPriority, TaskStatus
from backend.app.schemas.capture import CaptureConfirmOut, CapturePreviewOut, CaptureRequest, DirectoryPreview
from backend.app.schemas.recurrence import RecurrenceRuleIn
from backend.app.services.ai_capture import AICaptureError, capture_tasks
from backend.app.services.category_matcher import match_category
from backend.app.services.project_completion import refresh_project_completion
from backend.app.services.project_matcher import (
    match_directory_name,
    match_project_name,
    pick_category_color,
    reconcile_project_hierarchy,
)
from backend.app.services.recurrence import create_recurrence_rule
from backend.app.services.task_ordering import append_task_to_column
from zoneinfo import ZoneInfo

router = APIRouter(prefix="/capture", tags=["capture"])
logger = logging.getLogger(__name__)


@router.post("/preview", response_model=CapturePreviewOut, dependencies=[Depends(require_auth)])
async def preview_capture(payload: CaptureRequest, db: Session = Depends(get_db)):
    existing = db.query(Category).order_by(Category.name).all()
    existing_names = [category.name for category in existing]
    projects = (
        db.query(Task)
        .options(
            selectinload(Task.category),
            selectinload(Task.project_tasks),
            selectinload(Task.directories).selectinload(ProjectDirectory.tasks),
        )
        .filter(Task.is_project.is_(True), Task.is_archived.is_(False))
        .order_by(Task.title)
        .all()
    )
    project_context = []
    for project in projects:
        open_titles = [
            child.title
            for child in project.project_tasks
            if not child.is_archived and child.status != TaskStatus.DONE
        ]
        for directory in project.directories:
            for dir_task in directory.tasks:
                if not dir_task.is_archived and dir_task.status != TaskStatus.DONE:
                    open_titles.append(dir_task.title)
        context_item = {
            "name": project.title,
            "category": project.category.name if project.category else "Sem categoria",
            "directories": [directory.name for directory in project.directories],
        }
        if project.description and project.description.strip():
            context_item["description"] = " ".join(project.description.strip().split())[:140]
        if open_titles:
            context_item["sample_tasks"] = open_titles[:5]
        project_context.append(context_item)
    try:
        response = await capture_tasks(payload.text, existing_names, project_context)
    except AICaptureError as error:
        raise HTTPException(status_code=502, detail=str(error))

    now_local = datetime.now(ZoneInfo(settings.tz)).replace(hour=0, minute=0, second=0, microsecond=0)
    response = reconcile_project_hierarchy(
        response,
        project_context,
        default_reminder_due=now_local,
    )
    for task in response.tasks:
        if task.category and task.category != "Sem categoria":
            matched_cat = match_category(task.category, existing_names)
            task.category = matched_cat
            if matched_cat in existing_names:
                task.category_color = None
            elif not task.category_color:
                task.category_color = pick_category_color(matched_cat)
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

    def get_category(name, color=None):
        if not name or name.strip().casefold() in {"", "sem categoria", "nenhuma"}:
            return None
        clean_name = name.strip()
        category = db.query(Category).filter(Category.name.ilike(clean_name)).first()
        if not category:
            category = Category(name=clean_name, color=color or pick_category_color(clean_name))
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

    def description_for(preview):
        description = preview.description or ""
        invalid_expression = preview.invalid_date.expression if preview.invalid_date else ""
        if invalid_expression and invalid_expression.casefold() not in description.casefold():
            warning = f"Data informada pela IA (inválida): {invalid_expression}"
            description = f"{description}\n\n{warning}".strip()
        return description or None

    for index, preview in enumerate(payload.tasks):
        if preview.is_project:
            try:
                with db.begin_nested():
                    category = get_category(preview.category, preview.category_color)
                    project = Task(
                        title=preview.title,
                        description=description_for(preview),
                        category_id=category.id if category else None,
                        is_project=True,
                        is_reminder=False,
                        priority=TaskPriority(preview.priority),
                        due_at=None,
                        estimated_minutes=0,
                        status=TaskStatus(preview.status),
                        completed_at=datetime.utcnow() if preview.status == "Concluído" else None,
                    )
                    db.add(project)
                    db.flush()
                    append_task_to_column(db, project)
                projects[project.title.casefold()] = project
                task_results[index]["saved"] = True
                task_results[index]["id"] = project.id
                saved += 1
            except Exception as error:
                fail_result(task_results[index], error, f"project index={index}")

    def find_project(raw_name: str | None):
        if not raw_name or not raw_name.strip():
            return None
        direct = projects.get(raw_name.strip().casefold())
        if direct:
            return direct
        canonical_names = [proj.title for proj in projects.values()]
        matched = match_project_name(raw_name, canonical_names)
        return projects.get(matched.casefold()) if matched else None

    directory_map = {}
    for index, directory_preview in enumerate(payload.directories):
        try:
            project = find_project(directory_preview.project_name)
            if not project:
                raise ValueError(f"Projeto não encontrado: {directory_preview.project_name}")
            name = directory_preview.name.strip()
            if not name:
                raise ValueError("O diretório precisa ter um nome")
            matched_existing_dir = match_directory_name(
                name, [item.name for item in project.directories]
            )
            canonical_dir_name = matched_existing_dir or name
            key = (project.id, canonical_dir_name.casefold())
            directory = directory_map.get(key) or next(
                (item for item in project.directories if item.name.casefold() == key[1]),
                None,
            )
            if not directory:
                with db.begin_nested():
                    directory = ProjectDirectory(project_id=project.id, name=canonical_dir_name)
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
            project = find_project(preview.project_name)
            if preview.project_name and not project:
                raise ValueError(f"Projeto não encontrado: {preview.project_name}")
            directory = None
            canonical_dir_name = None
            if preview.directory_name:
                if not project:
                    raise ValueError("Uma tarefa em diretório precisa estar vinculada a um projeto")
                directory_name = preview.directory_name.strip()
                if not directory_name:
                    raise ValueError("O diretório precisa ter um nome")
                known_dir_names = [item.name for item in project.directories] + [
                    item.name for (proj_id, _), item in directory_map.items() if proj_id == project.id
                ]
                matched_dir = match_directory_name(directory_name, known_dir_names)
                canonical_dir_name = matched_dir or directory_name
                directory_key = (project.id, canonical_dir_name.casefold())
                directory = directory_map.get(directory_key)
                if not directory:
                    directory = next(
                        (item for item in project.directories if item.name.casefold() == directory_key[1]),
                        None,
                    )

            with db.begin_nested():
                category = get_category(preview.category, preview.category_color)
                if canonical_dir_name and not directory:
                    directory = ProjectDirectory(project_id=project.id, name=canonical_dir_name)
                    db.add(directory)
                    db.flush()
                    created_directory = directory
                else:
                    created_directory = None
                is_reminder = project is None
                effective_due_at = preview.due_at
                if is_reminder and effective_due_at is None:
                    effective_due_at = datetime.now(ZoneInfo(settings.tz)).replace(
                        hour=0, minute=0, second=0, microsecond=0
                    )
                resolved_cat_id = (
                    category.id
                    if category
                    else (project.category_id if project else None)
                )
                task = Task(
                    title=preview.title,
                    description=description_for(preview),
                    category_id=resolved_cat_id,
                    is_project=False,
                    is_reminder=is_reminder,
                    priority=TaskPriority(preview.priority),
                    due_at=effective_due_at,
                    estimated_minutes=preview.estimated_minutes,
                    status=TaskStatus(preview.status),
                    completed_at=datetime.utcnow() if preview.status == "Concluído" else None,
                    parent_task_id=project.id if project and not directory else None,
                    directory_id=directory.id if directory else None,
                )
                db.add(task)
                db.flush()
                append_task_to_column(db, task)
                for subtask in preview.subtasks:
                    db.add(Subtask(task_id=task.id, title=subtask.title, completed=subtask.completed))
                if preview.recurrence:
                    recurrence = preview.recurrence
                    start_date = recurrence.start_date or (preview.due_at.date() if preview.due_at else None)
                    if not start_date:
                        raise ValueError("A repetição precisa ter uma data de início.")
                    recurrence_payload = RecurrenceRuleIn(
                        kind=recurrence.frequency,
                        interval=recurrence.interval,
                        weekdays=recurrence.weekdays,
                        start_date=start_date,
                        end_date=recurrence.end_date,
                    )
                    create_recurrence_rule(
                        db,
                        task.id,
                        recurrence_payload,
                        datetime.now(ZoneInfo(settings.tz)).date(),
                        commit=False,
                    )
                if project:
                    linked_project_ids.add(project.id)
            if project and created_directory:
                project.directories.append(created_directory)
                directory_map[(project.id, canonical_dir_name.casefold())] = created_directory
            task_results[index]["saved"] = True
            task_results[index]["id"] = task.id
            saved += 1
        except Exception as error:
            fail_result(task_results[index], error, f"task index={index}")

    for project_id in linked_project_ids:
        refresh_project_completion(db, project_id)
    db.commit()
    return {"saved": saved, "tasks": task_results, "directories": directory_results}
