from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session, selectinload

from backend.app.api.deps import require_auth
from backend.app.db.session import get_db
from backend.app.models.models import Category, ProjectDirectory, Task, TaskStatus
from backend.app.schemas.capture import CaptureConfirmOut, CapturePreviewOut, CaptureRequest
from backend.app.services.ai_capture import AICaptureError, capture_tasks
from backend.app.services.capture_confirm import confirm_capture_preview
from backend.app.services.category_matcher import match_category
from backend.app.services.project_matcher import pick_category_color, reconcile_project_hierarchy
from backend.app.services.task_scheduling import local_now

router = APIRouter(prefix="/capture", tags=["capture"])


@router.post("/preview", response_model=CapturePreviewOut, dependencies=[Depends(require_auth)])
async def preview_capture(payload: CaptureRequest, db: Session = Depends(get_db)):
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

    now_local = local_now().replace(hour=0, minute=0, second=0, microsecond=0)
    response = reconcile_project_hierarchy(
        response,
        project_context,
        default_reminder_due=now_local,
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
    return CapturePreviewOut(tasks=response.tasks, directories=response.directories)


@router.post("/confirm", response_model=CaptureConfirmOut, dependencies=[Depends(require_auth)])
def confirm_capture(payload: CapturePreviewOut, db: Session = Depends(get_db)):
    return confirm_capture_preview(db, payload)
