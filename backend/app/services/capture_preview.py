import inspect
from collections.abc import Awaitable, Callable

from sqlalchemy.orm import Session, selectinload

from backend.app.models.models import Category, ProjectDirectory, Task, TaskStatus
from backend.app.schemas.capture import AIResponse, CapturePreviewOut
from backend.app.services.ai_capture import AICaptureError, capture_tasks, reconcile_time_blocks
from backend.app.services.category_matcher import match_category
from backend.app.services.integrations import resolve_active_ai_config
from backend.app.services.project_matcher import pick_category_color, reconcile_project_hierarchy
from backend.app.services.secret_vault import SecretVaultError
from backend.app.services.task_scheduling import local_now


def _build_capture_context(db: Session) -> tuple[list[str], list[dict], list[dict]]:
    existing = db.query(Category).order_by(Category.name).all()
    existing_names = [category.name for category in existing]

    projects = (
        db.query(Task)
        .options(
            selectinload(Task.project_tasks),
            selectinload(Task.directories).selectinload(ProjectDirectory.tasks),
        )
        .filter(Task.is_project.is_(True), Task.is_archived.is_(False))
        .order_by(Task.title)
        .all()
    )

    project_context: list[dict] = []
    project_name_by_task_id: dict[int, str] = {}
    for project in projects:
        open_titles = []
        for child in project.project_tasks:
            if not child.is_archived and child.status != TaskStatus.DONE:
                open_titles.append(child.title)
                project_name_by_task_id[child.id] = project.title
        for directory in project.directories:
            for dir_task in directory.tasks:
                if not dir_task.is_archived and dir_task.status != TaskStatus.DONE:
                    open_titles.append(dir_task.title)
                    project_name_by_task_id[dir_task.id] = project.title
        context_item: dict = {
            "name": project.title,
            "directories": [directory.name for directory in project.directories],
        }
        if project.description and project.description.strip():
            context_item["description"] = " ".join(project.description.strip().split())[:140]
        if open_titles:
            context_item["sample_tasks"] = open_titles[:5]
        project_context.append(context_item)

    open_tasks = (
        db.query(Task)
        .filter(
            Task.is_project.is_(False),
            Task.is_archived.is_(False),
            Task.status != TaskStatus.DONE,
        )
        .order_by(Task.created_at.desc())
        .limit(40)
        .all()
    )
    existing_tasks_context = [
        {
            "id": item.id,
            "title": item.title,
            **(
                {"project_name": project_name_by_task_id[item.id]}
                if item.id in project_name_by_task_id
                else {}
            ),
        }
        for item in open_tasks
    ]
    return existing_names, project_context, existing_tasks_context


async def generate_capture_preview(
    db: Session,
    text: str,
    capture_fn: Callable[..., Awaitable[AIResponse]] = capture_tasks,
) -> CapturePreviewOut:
    existing_names, project_context, existing_tasks_context = _build_capture_context(db)

    capture_params = inspect.signature(capture_fn).parameters
    accepts_kwargs = any(
        param.kind == inspect.Parameter.VAR_KEYWORD for param in capture_params.values()
    )
    extra_kwargs: dict = {}
    if "existing_tasks" in capture_params or accepts_kwargs:
        extra_kwargs["existing_tasks"] = existing_tasks_context
    if "ai_config" in capture_params or accepts_kwargs:
        try:
            extra_kwargs["ai_config"] = resolve_active_ai_config(db)
        except SecretVaultError as error:
            raise AICaptureError(str(error)) from error

    response = await capture_fn(text, existing_names, project_context, **extra_kwargs)

    now_local = local_now().replace(hour=0, minute=0, second=0, microsecond=0)
    response = reconcile_project_hierarchy(
        response,
        project_context,
        default_reminder_due=now_local,
    )
    response = reconcile_time_blocks(
        response,
        existing_tasks=existing_tasks_context,
        existing_projects=project_context,
    )

    for task in response.tasks:
        if not task.is_reminder:
            task.category = None
            task.category_color = None
        elif task.category and task.category != "Sem categoria":
            matched_cat = match_category(task.category, existing_names)
            task.category = matched_cat
            if matched_cat in existing_names:
                task.category_color = None
            elif not task.category_color:
                task.category_color = pick_category_color(matched_cat)

    return CapturePreviewOut(
        tasks=response.tasks,
        directories=response.directories,
        time_blocks=response.time_blocks,
    )
