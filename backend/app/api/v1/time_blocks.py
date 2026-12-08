from datetime import date

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from backend.app.api.deps import require_auth
from backend.app.db.session import get_db
from backend.app.schemas.time_blocks import TimeBlockCreate, TimeBlockOut, TimeBlockUpdate
from backend.app.services.task_scheduling import local_now
from backend.app.services.time_blocks import (
    create_time_block,
    delete_time_block,
    list_time_blocks_for_date,
    update_time_block,
)

router = APIRouter(prefix="/time-blocks", tags=["time-blocks"])


@router.get("", response_model=list[TimeBlockOut], dependencies=[Depends(require_auth)])
def list_blocks(
    block_date: date | None = Query(default=None, alias="date"),
    db: Session = Depends(get_db),
):
    target_date = block_date or local_now().date()
    return list_time_blocks_for_date(db, target_date)


@router.post(
    "",
    response_model=TimeBlockOut,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_auth)],
)
def create_block(payload: TimeBlockCreate, db: Session = Depends(get_db)):
    return create_time_block(db, payload)


@router.patch("/{block_id}", response_model=TimeBlockOut, dependencies=[Depends(require_auth)])
def patch_block(block_id: int, payload: TimeBlockUpdate, db: Session = Depends(get_db)):
    return update_time_block(db, block_id, payload)


@router.delete(
    "/{block_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[Depends(require_auth)],
)
def remove_block(block_id: int, db: Session = Depends(get_db)):
    delete_time_block(db, block_id)
