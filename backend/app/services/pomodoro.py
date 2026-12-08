from datetime import date, datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from fastapi import HTTPException
from sqlalchemy.orm import Session, selectinload

from backend.app.core.config import settings as app_settings
from backend.app.models.models import (
    PomodoroPhase,
    PomodoroSession,
    PomodoroSessionStatus,
    PomodoroSettings,
    ProjectDirectory,
    Task,
    TaskStatus,
)
from backend.app.schemas.pomodoro import (
    PomodoroCompleteRequest,
    PomodoroSessionOut,
    PomodoroSettingsOut,
    PomodoroSettingsUpdate,
    PomodoroStartRequest,
    PomodoroStateOut,
    PomodoroTaskRef,
    PomodoroTodaySummary,
)
from backend.app.services.project_completion import refresh_project_completion
from backend.app.services.task_scheduling import local_now, utc_now

ACTIVE_STATUSES = (PomodoroSessionStatus.RUNNING, PomodoroSessionStatus.PAUSED)
SETTINGS_SINGLETON_ID = 1


def _as_utc(value: datetime | None) -> datetime | None:
    if value is None:
        return None
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def _to_local_date(value: datetime | None, tz: ZoneInfo) -> date | None:
    aware = _as_utc(value)
    if aware is None:
        return None
    return aware.astimezone(tz).date()


def _resolve_task_project_id(db: Session, task: Task) -> int | None:
    if task.is_project:
        return None
    if task.directory_id is not None:
        directory = db.get(ProjectDirectory, task.directory_id)
        return directory.project_id if directory else None
    return task.parent_task_id


def _load_and_validate_task(db: Session, task_id: int | None) -> Task | None:
    if task_id is None:
        return None
    task = (
        db.query(Task)
        .options(selectinload(Task.category))
        .filter(Task.id == task_id)
        .first()
    )
    if not task:
        raise HTTPException(404, "Tarefa não encontrada")
    if task.is_project:
        raise HTTPException(
            422,
            "Projetos não podem ser vinculados diretamente ao Pomodoro; selecione uma tarefa do projeto",
        )
    return task


def _resolve_project_map(db: Session, tasks: list[Task]) -> dict[int, Task]:
    if not tasks:
        return {}
    directory_ids = {task.directory_id for task in tasks if task.directory_id is not None}
    directory_project_ids: dict[int, int] = {}
    if directory_ids:
        directories = (
            db.query(ProjectDirectory)
            .filter(ProjectDirectory.id.in_(directory_ids))
            .all()
        )
        directory_project_ids = {directory.id: directory.project_id for directory in directories}

    project_ids: set[int] = set()
    task_to_project_id: dict[int, int] = {}
    for task in tasks:
        project_id = (
            directory_project_ids.get(task.directory_id)
            if task.directory_id is not None
            else task.parent_task_id
        )
        if project_id is not None:
            project_ids.add(project_id)
            task_to_project_id[task.id] = project_id

    if not project_ids:
        return {}

    projects = db.query(Task).filter(Task.id.in_(project_ids)).all()
    projects_by_id = {project.id: project for project in projects}
    return {
        task_id: projects_by_id[project_id]
        for task_id, project_id in task_to_project_id.items()
        if project_id in projects_by_id
    }


def get_or_create_settings(db: Session) -> PomodoroSettings:
    config = db.get(PomodoroSettings, SETTINGS_SINGLETON_ID)
    if config is None:
        config = PomodoroSettings(id=SETTINGS_SINGLETON_ID)
        db.add(config)
        db.commit()
        db.refresh(config)
    return config


def _serialize_settings(config: PomodoroSettings) -> PomodoroSettingsOut:
    return PomodoroSettingsOut(
        focus_minutes=config.focus_minutes,
        short_break_minutes=config.short_break_minutes,
        long_break_minutes=config.long_break_minutes,
        cycles_before_long_break=config.cycles_before_long_break,
        auto_start_breaks=config.auto_start_breaks,
        auto_start_focus=config.auto_start_focus,
        sound_enabled=config.sound_enabled,
    )


def _compute_elapsed_seconds(session: PomodoroSession, now_utc: datetime) -> int:
    elapsed = max(0, session.elapsed_seconds)
    if session.status == PomodoroSessionStatus.RUNNING and session.resumed_at is not None:
        delta = int((now_utc - _as_utc(session.resumed_at)).total_seconds())
        elapsed += max(0, delta)
    return elapsed


def _serialize_sessions(
    db: Session,
    sessions: list[PomodoroSession],
    now_utc: datetime,
) -> list[PomodoroSessionOut]:
    linked_tasks = [session.task for session in sessions if session.task is not None]
    project_map = _resolve_project_map(db, linked_tasks)

    result: list[PomodoroSessionOut] = []
    for session in sessions:
        current_elapsed = _compute_elapsed_seconds(session, now_utc)
        remaining = max(0, session.planned_seconds - current_elapsed)
        is_overtime = (
            session.status == PomodoroSessionStatus.RUNNING
            and current_elapsed >= session.planned_seconds
        )
        ends_at = None
        if session.status == PomodoroSessionStatus.RUNNING and session.resumed_at is not None:
            remaining_from_resume = max(0, session.planned_seconds - session.elapsed_seconds)
            ends_at = _as_utc(session.resumed_at) + timedelta(seconds=remaining_from_resume)

        task_ref = None
        if session.task is not None:
            task = session.task
            project = project_map.get(task.id)
            task_ref = PomodoroTaskRef(
                id=task.id,
                title=task.title,
                status=task.status,
                is_reminder=task.is_reminder,
                category_name=task.category.name if task.category else None,
                category_color=task.category.color if task.category else None,
                project_title=project.title if project else None,
                project_color=project.project_color if project else None,
            )

        task_title = session.task.title if session.task is not None else session.task_title_snapshot
        result.append(
            PomodoroSessionOut(
                id=session.id,
                task_id=session.task_id,
                task_title=task_title,
                phase=session.phase,
                status=session.status,
                planned_seconds=session.planned_seconds,
                elapsed_seconds=current_elapsed,
                remaining_seconds=remaining,
                is_overtime=is_overtime,
                cycle_index=session.cycle_index,
                started_at=_as_utc(session.started_at),
                resumed_at=_as_utc(session.resumed_at),
                paused_at=_as_utc(session.paused_at),
                completed_at=_as_utc(session.completed_at),
                ends_at=ends_at,
                notes=session.notes,
                task=task_ref,
            )
        )
    return result


def _get_active_session(db: Session) -> PomodoroSession | None:
    return (
        db.query(PomodoroSession)
        .options(selectinload(PomodoroSession.task).selectinload(Task.category))
        .filter(PomodoroSession.status.in_(ACTIVE_STATUSES))
        .order_by(PomodoroSession.started_at.desc(), PomodoroSession.id.desc())
        .first()
    )


def _load_today_finished_sessions(
    db: Session,
    today: date,
    tz: ZoneInfo,
) -> list[PomodoroSession]:
    # Busca a janela ampla de 48h em UTC para filtrar com precisão pela data local.
    local_start = datetime(today.year, today.month, today.day, tzinfo=tz)
    window_start = (local_start - timedelta(days=1)).astimezone(timezone.utc)
    candidates = (
        db.query(PomodoroSession)
        .options(selectinload(PomodoroSession.task).selectinload(Task.category))
        .filter(
            PomodoroSession.status.in_((PomodoroSessionStatus.COMPLETED, PomodoroSessionStatus.CANCELLED)),
            PomodoroSession.started_at >= window_start,
        )
        .order_by(PomodoroSession.completed_at.desc(), PomodoroSession.id.desc())
        .all()
    )
    return [
        item
        for item in candidates
        if _to_local_date(item.completed_at or item.started_at, tz) == today
    ]


def _determine_next_phase_and_cycle(
    today_completed: list[PomodoroSession],
    cycles_before_long_break: int,
) -> tuple[PomodoroPhase, int]:
    if not today_completed:
        return PomodoroPhase.FOCUS, 1

    latest = today_completed[0]
    if latest.phase == PomodoroPhase.FOCUS:
        if latest.cycle_index >= cycles_before_long_break:
            return PomodoroPhase.LONG_BREAK, latest.cycle_index
        return PomodoroPhase.SHORT_BREAK, latest.cycle_index

    if latest.phase == PomodoroPhase.LONG_BREAK:
        return PomodoroPhase.FOCUS, 1

    next_cycle = latest.cycle_index + 1
    if next_cycle > cycles_before_long_break:
        next_cycle = 1
    return PomodoroPhase.FOCUS, next_cycle


def _duration_for_phase(config: PomodoroSettings, phase: PomodoroPhase) -> int:
    if phase == PomodoroPhase.FOCUS:
        return config.focus_minutes
    if phase == PomodoroPhase.SHORT_BREAK:
        return config.short_break_minutes
    return config.long_break_minutes


def get_pomodoro_state(db: Session, now: datetime | None = None) -> PomodoroStateOut:
    now_utc = _as_utc(now) if now is not None else utc_now()
    current_local = local_now(now_utc)
    tz = current_local.tzinfo or ZoneInfo(app_settings.tz)
    today = current_local.date()

    config = get_or_create_settings(db)
    active = _get_active_session(db)
    today_finished = _load_today_finished_sessions(db, today, tz)
    today_completed = [item for item in today_finished if item.status == PomodoroSessionStatus.COMPLETED]

    completed_focus = [item for item in today_completed if item.phase == PomodoroPhase.FOCUS]
    completed_breaks = [
        item for item in today_completed if item.phase in (PomodoroPhase.SHORT_BREAK, PomodoroPhase.LONG_BREAK)
    ]
    focused_seconds = sum(max(0, item.elapsed_seconds) for item in completed_focus)
    focused_minutes = round(focused_seconds / 60) if focused_seconds > 0 else 0

    suggested_next_phase, next_cycle_index = _determine_next_phase_and_cycle(
        today_completed,
        config.cycles_before_long_break,
    )

    if active is not None and active.phase == PomodoroPhase.FOCUS:
        cycle_in_set = active.cycle_index
    elif completed_focus:
        remainder = len(completed_focus) % config.cycles_before_long_break
        cycle_in_set = config.cycles_before_long_break if remainder == 0 else remainder
    else:
        cycle_in_set = 0

    serialized_active = _serialize_sessions(db, [active], now_utc)[0] if active is not None else None
    serialized_recent = _serialize_sessions(db, today_finished[:15], now_utc)

    return PomodoroStateOut(
        server_now=now_utc,
        active_session=serialized_active,
        suggested_next_phase=suggested_next_phase,
        next_cycle_index=next_cycle_index,
        settings=_serialize_settings(config),
        today=PomodoroTodaySummary(
            date=today.isoformat(),
            completed_focus_cycles=len(completed_focus),
            completed_breaks=len(completed_breaks),
            focused_seconds=focused_seconds,
            focused_minutes=focused_minutes,
            cycle_in_set=cycle_in_set,
            cycles_before_long_break=config.cycles_before_long_break,
        ),
        recent_sessions=serialized_recent,
    )


def update_pomodoro_settings(db: Session, payload: PomodoroSettingsUpdate) -> PomodoroSettingsOut:
    config = get_or_create_settings(db)
    fields = payload.model_fields_set
    for field_name in (
        "focus_minutes",
        "short_break_minutes",
        "long_break_minutes",
        "cycles_before_long_break",
        "auto_start_breaks",
        "auto_start_focus",
        "sound_enabled",
    ):
        if field_name in fields:
            value = getattr(payload, field_name)
            if value is not None:
                setattr(config, field_name, value)
    db.commit()
    db.refresh(config)
    return _serialize_settings(config)


def start_pomodoro(
    db: Session,
    payload: PomodoroStartRequest,
    now: datetime | None = None,
) -> PomodoroStateOut:
    now_utc = _as_utc(now) if now is not None else utc_now()
    existing = _get_active_session(db)
    if existing is not None:
        raise HTTPException(
            409,
            "Já existe um Pomodoro ativo. Conclua ou cancele a sessão atual antes de iniciar outra.",
        )

    current_local = local_now(now_utc)
    tz = current_local.tzinfo or ZoneInfo(app_settings.tz)
    config = get_or_create_settings(db)
    today_finished = _load_today_finished_sessions(db, current_local.date(), tz)
    today_completed = [item for item in today_finished if item.status == PomodoroSessionStatus.COMPLETED]
    suggested_phase, next_cycle_index = _determine_next_phase_and_cycle(
        today_completed,
        config.cycles_before_long_break,
    )

    phase = payload.phase or suggested_phase
    duration_minutes = payload.duration_minutes or _duration_for_phase(config, phase)
    task = _load_and_validate_task(db, payload.task_id)

    if task is not None and phase == PomodoroPhase.FOCUS and payload.move_task_to_in_progress:
        if task.status == TaskStatus.TODO:
            task.status = TaskStatus.IN_PROGRESS
            project_id = _resolve_task_project_id(db, task)
            if project_id is not None:
                db.flush()
                refresh_project_completion(db, project_id)

    cycle_index = next_cycle_index
    if phase == PomodoroPhase.FOCUS and today_completed and today_completed[0].phase == PomodoroPhase.FOCUS:
        cycle_index = (today_completed[0].cycle_index % config.cycles_before_long_break) + 1

    session = PomodoroSession(
        task_id=task.id if task is not None else None,
        task_title_snapshot=task.title if task is not None else None,
        phase=phase,
        status=PomodoroSessionStatus.RUNNING,
        planned_seconds=duration_minutes * 60,
        elapsed_seconds=0,
        cycle_index=cycle_index,
        started_at=now_utc,
        resumed_at=now_utc,
        paused_at=None,
        completed_at=None,
        notes=payload.notes,
    )
    db.add(session)
    db.commit()
    return get_pomodoro_state(db, now=now_utc)


def pause_pomodoro(db: Session, now: datetime | None = None) -> PomodoroStateOut:
    now_utc = _as_utc(now) if now is not None else utc_now()
    session = _get_active_session(db)
    if session is None:
        raise HTTPException(404, "Nenhum Pomodoro ativo no momento")
    if session.status == PomodoroSessionStatus.PAUSED:
        raise HTTPException(409, "O Pomodoro atual já está pausado")

    session.elapsed_seconds = _compute_elapsed_seconds(session, now_utc)
    session.status = PomodoroSessionStatus.PAUSED
    session.paused_at = now_utc
    session.resumed_at = None
    db.commit()
    return get_pomodoro_state(db, now=now_utc)


def resume_pomodoro(db: Session, now: datetime | None = None) -> PomodoroStateOut:
    now_utc = _as_utc(now) if now is not None else utc_now()
    session = _get_active_session(db)
    if session is None:
        raise HTTPException(404, "Nenhum Pomodoro ativo no momento")
    if session.status == PomodoroSessionStatus.RUNNING:
        raise HTTPException(409, "O Pomodoro atual já está em andamento")

    session.status = PomodoroSessionStatus.RUNNING
    session.resumed_at = now_utc
    session.paused_at = None
    db.commit()
    return get_pomodoro_state(db, now=now_utc)


def complete_pomodoro(
    db: Session,
    payload: PomodoroCompleteRequest | None = None,
    now: datetime | None = None,
) -> PomodoroStateOut:
    now_utc = _as_utc(now) if now is not None else utc_now()
    session = _get_active_session(db)
    if session is None:
        raise HTTPException(404, "Nenhum Pomodoro ativo no momento")

    final_elapsed = _compute_elapsed_seconds(session, now_utc)
    # Limita o tempo creditado ao planejado para evitar distorção se a aba ficar aberta após o término.
    session.elapsed_seconds = min(final_elapsed, session.planned_seconds)
    session.status = PomodoroSessionStatus.COMPLETED
    session.completed_at = now_utc
    session.resumed_at = None
    session.paused_at = None
    if payload is not None and payload.notes is not None:
        session.notes = payload.notes

    if payload is not None and payload.complete_task and session.task is not None:
        task = session.task
        if task.status != TaskStatus.DONE:
            task.status = TaskStatus.DONE
            task.completed_at = now_utc
            project_id = _resolve_task_project_id(db, task)
            if project_id is not None:
                db.flush()
                refresh_project_completion(db, project_id)

    db.commit()
    return get_pomodoro_state(db, now=now_utc)


def cancel_pomodoro(db: Session, now: datetime | None = None) -> PomodoroStateOut:
    now_utc = _as_utc(now) if now is not None else utc_now()
    session = _get_active_session(db)
    if session is None:
        raise HTTPException(404, "Nenhum Pomodoro ativo no momento")

    final_elapsed = _compute_elapsed_seconds(session, now_utc)
    session.elapsed_seconds = min(final_elapsed, session.planned_seconds)
    session.status = PomodoroSessionStatus.CANCELLED
    session.completed_at = now_utc
    session.resumed_at = None
    session.paused_at = None
    db.commit()
    return get_pomodoro_state(db, now=now_utc)


def list_pomodoro_history(
    db: Session,
    target_date: date | None = None,
    days: int = 7,
    limit: int = 30,
    now: datetime | None = None,
) -> list[PomodoroSessionOut]:
    now_utc = _as_utc(now) if now is not None else utc_now()
    current_local = local_now(now_utc)
    tz = current_local.tzinfo or ZoneInfo(app_settings.tz)

    clamped_days = max(1, min(days, 30))
    clamped_limit = max(1, min(limit, 100))

    if target_date is not None:
        local_start = datetime(target_date.year, target_date.month, target_date.day, tzinfo=tz)
        window_start = (local_start - timedelta(days=1)).astimezone(timezone.utc)
        window_end = (local_start + timedelta(days=2)).astimezone(timezone.utc)
        candidates = (
            db.query(PomodoroSession)
            .options(selectinload(PomodoroSession.task).selectinload(Task.category))
            .filter(
                PomodoroSession.status.in_((PomodoroSessionStatus.COMPLETED, PomodoroSessionStatus.CANCELLED)),
                PomodoroSession.started_at >= window_start,
                PomodoroSession.started_at < window_end,
            )
            .order_by(PomodoroSession.completed_at.desc(), PomodoroSession.id.desc())
            .all()
        )
        filtered = [
            item
            for item in candidates
            if _to_local_date(item.completed_at or item.started_at, tz) == target_date
        ][:clamped_limit]
        return _serialize_sessions(db, filtered, now_utc)

    cutoff_date = current_local.date() - timedelta(days=clamped_days - 1)
    local_cutoff = datetime(cutoff_date.year, cutoff_date.month, cutoff_date.day, tzinfo=tz)
    window_start = (local_cutoff - timedelta(days=1)).astimezone(timezone.utc)
    candidates = (
        db.query(PomodoroSession)
        .options(selectinload(PomodoroSession.task).selectinload(Task.category))
        .filter(
            PomodoroSession.status.in_((PomodoroSessionStatus.COMPLETED, PomodoroSessionStatus.CANCELLED)),
            PomodoroSession.started_at >= window_start,
        )
        .order_by(PomodoroSession.completed_at.desc(), PomodoroSession.id.desc())
        .all()
    )
    filtered = [
        item
        for item in candidates
        if (item_date := _to_local_date(item.completed_at or item.started_at, tz)) is not None
        and item_date >= cutoff_date
    ][:clamped_limit]
    return _serialize_sessions(db, filtered, now_utc)
