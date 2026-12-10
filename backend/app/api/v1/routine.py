from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from backend.app.api.deps import require_auth
from backend.app.db.session import get_db
from backend.app.schemas.routine import (
    RoutineApplyIn,
    RoutineApplyOut,
    RoutineBlockCreate,
    RoutineBlockOut,
    RoutineBlockUpdate,
    RoutineDayNoteOut,
    RoutineDayNoteUpdate,
    RoutineOverviewOut,
    RoutineSyncFutureIn,
    RoutineSyncFutureOut,
)
from backend.app.services.routine import (
    apply_routine_horizon,
    create_routine_block,
    delete_routine_block,
    list_routine_overview,
    sync_future_routine_blocks,
    update_routine_block,
    upsert_day_note,
)
from backend.app.services.task_scheduling import local_now

router = APIRouter(prefix="/routine", tags=["routine"])


@router.get("", response_model=RoutineOverviewOut, dependencies=[Depends(require_auth)])
def get_routine(db: Session = Depends(get_db)):
    return list_routine_overview(db)


@router.post(
    "/blocks",
    response_model=RoutineBlockOut,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_auth)],
)
def post_routine_block(payload: RoutineBlockCreate, db: Session = Depends(get_db)):
    return create_routine_block(db, payload)


@router.patch("/blocks/{block_id}", response_model=RoutineBlockOut, dependencies=[Depends(require_auth)])
def patch_routine_block(block_id: int, payload: RoutineBlockUpdate, db: Session = Depends(get_db)):
    return update_routine_block(db, block_id, payload)


@router.delete(
    "/blocks/{block_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[Depends(require_auth)],
)
def remove_routine_block(
    block_id: int,
    remove_future: bool = Query(default=False),
    db: Session = Depends(get_db),
):
    from_date = local_now().date() if remove_future else None
    delete_routine_block(db, block_id, remove_future_from=from_date)


@router.put("/day-notes/{weekday}", response_model=RoutineDayNoteOut, dependencies=[Depends(require_auth)])
def put_day_note(weekday: int, payload: RoutineDayNoteUpdate, db: Session = Depends(get_db)):
    return upsert_day_note(db, weekday, payload)


@router.post("/apply", response_model=RoutineApplyOut, dependencies=[Depends(require_auth)])
def post_apply_routine(payload: RoutineApplyIn | None = None, db: Session = Depends(get_db)):
    request = payload or RoutineApplyIn()
    target_date = request.target_date or local_now().date()
    return apply_routine_horizon(
        db,
        target_date,
        horizon_days=request.horizon_days,
        force=request.force,
    )


@router.post("/sync-future", response_model=RoutineSyncFutureOut, dependencies=[Depends(require_auth)])
def post_sync_future_routine(payload: RoutineSyncFutureIn | None = None, db: Session = Depends(get_db)):
    request = payload or RoutineSyncFutureIn()
    from_date = request.from_date or local_now().date()
    return sync_future_routine_blocks(
        db,
        from_date,
        horizon_days=request.horizon_days,
    )
