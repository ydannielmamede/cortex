from datetime import date

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from backend.app.api.deps import require_auth
from backend.app.db.session import get_db
from backend.app.schemas.pomodoro import (
    PomodoroCompleteRequest,
    PomodoroFreeResetOut,
    PomodoroSessionOut,
    PomodoroSettingsOut,
    PomodoroSettingsUpdate,
    PomodoroStartRequest,
    PomodoroStateOut,
    PomodoroTaskResetOut,
    PomodoroWeeklyFocusSummary,
)
from backend.app.services.pomodoro import (
    build_weekly_focus_summary,
    cancel_pomodoro,
    complete_pomodoro,
    delete_pomodoro_session,
    get_pomodoro_state,
    list_pomodoro_history,
    pause_pomodoro,
    reset_free_pomodoro_sessions,
    reset_task_pomodoro_cycles,
    resume_pomodoro,
    start_pomodoro,
    update_pomodoro_settings,
)

router = APIRouter(prefix="/pomodoro", tags=["pomodoro"])


@router.get("/state", response_model=PomodoroStateOut, dependencies=[Depends(require_auth)])
def read_state(db: Session = Depends(get_db)):
    return get_pomodoro_state(db)


@router.post("/start", response_model=PomodoroStateOut, dependencies=[Depends(require_auth)])
def start_session(
    payload: PomodoroStartRequest | None = None,
    db: Session = Depends(get_db),
):
    return start_pomodoro(db, payload or PomodoroStartRequest())


@router.post("/pause", response_model=PomodoroStateOut, dependencies=[Depends(require_auth)])
def pause_session(db: Session = Depends(get_db)):
    return pause_pomodoro(db)


@router.post("/resume", response_model=PomodoroStateOut, dependencies=[Depends(require_auth)])
def resume_session(db: Session = Depends(get_db)):
    return resume_pomodoro(db)


@router.post("/complete", response_model=PomodoroStateOut, dependencies=[Depends(require_auth)])
def complete_session(
    payload: PomodoroCompleteRequest | None = None,
    db: Session = Depends(get_db),
):
    return complete_pomodoro(db, payload)


@router.post("/cancel", response_model=PomodoroStateOut, dependencies=[Depends(require_auth)])
def cancel_session(db: Session = Depends(get_db)):
    return cancel_pomodoro(db)


@router.get("/history", response_model=list[PomodoroSessionOut], dependencies=[Depends(require_auth)])
def read_history(
    target_date: date | None = Query(default=None, alias="date"),
    days: int = Query(default=7, ge=1, le=30),
    limit: int = Query(default=30, ge=1, le=100),
    db: Session = Depends(get_db),
):
    return list_pomodoro_history(db, target_date=target_date, days=days, limit=limit)


@router.put("/settings", response_model=PomodoroSettingsOut, dependencies=[Depends(require_auth)])
def save_settings(payload: PomodoroSettingsUpdate, db: Session = Depends(get_db)):
    return update_pomodoro_settings(db, payload)


@router.get("/summary", response_model=PomodoroWeeklyFocusSummary, dependencies=[Depends(require_auth)])
def read_focus_summary(
    days: int = Query(default=7, ge=1, le=30),
    db: Session = Depends(get_db),
):
    return build_weekly_focus_summary(db, days=days)


@router.delete(
    "/tasks/{task_id}/sessions",
    response_model=PomodoroTaskResetOut,
    dependencies=[Depends(require_auth)],
)
def reset_task_sessions(task_id: int, db: Session = Depends(get_db)):
    deleted = reset_task_pomodoro_cycles(db, task_id)
    return PomodoroTaskResetOut(task_id=task_id, deleted_sessions=deleted)


@router.delete(
    "/sessions/{session_id}",
    response_model=PomodoroStateOut,
    dependencies=[Depends(require_auth)],
)
def remove_pomodoro_session(session_id: int, db: Session = Depends(get_db)):
    return delete_pomodoro_session(db, session_id)


@router.delete(
    "/free/sessions",
    response_model=PomodoroFreeResetOut,
    dependencies=[Depends(require_auth)],
)
def remove_free_sessions(db: Session = Depends(get_db)):
    deleted = reset_free_pomodoro_sessions(db)
    return PomodoroFreeResetOut(deleted_sessions=deleted)
