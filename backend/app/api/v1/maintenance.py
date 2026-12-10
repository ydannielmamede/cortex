from collections import deque
import time

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from backend.app.api.deps import require_auth
from backend.app.core.security import verify_password
from backend.app.db.session import get_db
from backend.app.schemas.maintenance import (
    ClearDataIn,
    ClearDataOut,
    DataCleanupSummaryOut,
    DataCountsOut,
)
from backend.app.services.data_cleanup import (
    CONFIRM_PHRASE,
    DataCleanupScope,
    clear_cortex_data,
    get_data_summary,
)

router = APIRouter(prefix="/maintenance", tags=["maintenance"], dependencies=[Depends(require_auth)])

_RATE_LIMIT_WINDOW_SECONDS = 60.0
_RATE_LIMIT_MAX_ATTEMPTS = 10
_rate_buckets: dict[str, deque[float]] = {}


def _enforce_rate_limit(request: Request) -> None:
    client_host = request.client.host if request.client else "unknown"
    now = time.monotonic()
    bucket = _rate_buckets.setdefault(client_host, deque())
    while bucket and (now - bucket[0]) > _RATE_LIMIT_WINDOW_SECONDS:
        bucket.popleft()
    if len(bucket) >= _RATE_LIMIT_MAX_ATTEMPTS:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Muitas tentativas em sequência. Aguarde um minuto e tente novamente.",
        )
    bucket.append(now)


@router.get("/data-summary", response_model=DataCleanupSummaryOut)
def read_data_summary(db: Session = Depends(get_db)):
    summary = get_data_summary(db)
    return DataCleanupSummaryOut(
        counts=DataCountsOut(**summary.as_dict()),
        confirm_phrase=CONFIRM_PHRASE,
    )


@router.post("/clear-data", response_model=ClearDataOut)
def clear_data(
    payload: ClearDataIn,
    request: Request,
    db: Session = Depends(get_db),
):
    _enforce_rate_limit(request)

    if not verify_password(payload.current_password):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Senha atual do Cortex incorreta. Confirme sua senha para apagar os dados.",
        )

    if payload.confirm_phrase.strip().upper() != CONFIRM_PHRASE:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Digite exatamente '{CONFIRM_PHRASE}' para confirmar a exclusão.",
        )

    scope = DataCleanupScope(
        reminders=payload.reminders,
        tasks=payload.tasks,
        time_blocks=payload.time_blocks,
        projects=payload.projects,
        categories=payload.categories,
        pomodoro_sessions=payload.pomodoro_sessions,
    )

    try:
        deleted = clear_cortex_data(db, scope)
    except ValueError as error:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(error)) from error

    remaining = get_data_summary(db)
    return ClearDataOut(
        deleted=DataCountsOut(**deleted.as_dict()),
        remaining=DataCountsOut(**remaining.as_dict()),
    )
