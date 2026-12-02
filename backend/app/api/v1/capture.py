from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from datetime import datetime

from backend.app.api.deps import require_auth
from backend.app.db.session import get_db
from backend.app.models.models import Category, Subtask, Task, TaskPriority, TaskStatus
from backend.app.schemas.capture import CapturePreviewOut, CaptureRequest
from backend.app.services.ai_capture import AICaptureError, capture_tasks
from backend.app.services.category_matcher import match_category

router = APIRouter(prefix="/capture", tags=["capture"])


@router.post("/preview", response_model=CapturePreviewOut, dependencies=[Depends(require_auth)])
async def preview_capture(payload: CaptureRequest, db: Session = Depends(get_db)):
    existing = db.query(Category).order_by(Category.name).all()
    existing_names = [category.name for category in existing]
    try:
        response = await capture_tasks(payload.text, existing_names)
    except AICaptureError as error:
        raise HTTPException(status_code=502, detail=str(error))

    for task in response.tasks:
        task.category = match_category(task.category, existing_names)
    return CapturePreviewOut(tasks=response.tasks)


@router.post("/confirm", dependencies=[Depends(require_auth)])
def confirm_capture(payload: CapturePreviewOut, db: Session = Depends(get_db)):
    saved = 0
    for preview in payload.tasks:
        category = db.query(Category).filter(Category.name == preview.category).first()
        if not category:
            category = Category(name=preview.category, color="#64748B")
            db.add(category)
            db.flush()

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
        )
        db.add(task)
        db.flush()
        for subtask in ([] if preview.is_project else preview.subtasks):
            db.add(Subtask(task_id=task.id, title=subtask.title, completed=subtask.completed))
        saved += 1
    db.commit()
    return {"saved": saved}
