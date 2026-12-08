from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from backend.app.api.deps import require_auth
from backend.app.db.session import get_db
from backend.app.schemas.capture import CaptureConfirmOut, CapturePreviewOut, CaptureRequest
from backend.app.services.ai_capture import AICaptureError, capture_tasks
from backend.app.services.capture_confirm import confirm_capture_preview
from backend.app.services.capture_preview import generate_capture_preview

router = APIRouter(prefix="/capture", tags=["capture"])


@router.post("/preview", response_model=CapturePreviewOut, dependencies=[Depends(require_auth)])
async def preview_capture(payload: CaptureRequest, db: Session = Depends(get_db)):
    try:
        return await generate_capture_preview(db, payload.text, capture_fn=capture_tasks)
    except AICaptureError as error:
        raise HTTPException(status_code=502, detail=str(error))


@router.post("/confirm", response_model=CaptureConfirmOut, dependencies=[Depends(require_auth)])
def confirm_capture(payload: CapturePreviewOut, db: Session = Depends(get_db)):
    return confirm_capture_preview(db, payload)
