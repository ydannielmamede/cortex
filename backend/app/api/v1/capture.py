from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from backend.app.api.deps import require_auth
from backend.app.db.session import get_db
from backend.app.models.models import Category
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
