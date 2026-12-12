from collections.abc import Iterable
from datetime import date, datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from fastapi import HTTPException
from sqlalchemy import func
from sqlalchemy.orm import Session, selectinload

from backend.app.core.config import settings as app_settings
from backend.app.models.models import (
    PomodoroPhase,
    PomodoroSession,
    PomodoroSessionStatus,
    PomodoroSettings,
    ProjectDirectory,
    RecurrenceRule,
    Task,
    TaskStatus,
    TimeBlock,
)
from backend.app.schemas.pomodoro import (
    PomodoroCompleteRequest,
    PomodoroFocusProjectStat,
    PomodoroFocusTaskStat,
    PomodoroProjectRef,
    PomodoroSessionOut,
    PomodoroSettingsOut,
    PomodoroSettingsUpdate,
    PomodoroStartRequest,
    PomodoroStateOut,
    PomodoroTaskRef,
    PomodoroTimeBlockRef,
    PomodoroTodaySummary,
    PomodoroWeeklyFocusSummary,
)
from backend.app.services.project_completion import refresh_project_completion
from backend.app.services.task_scheduling import local_now, utc_now

ACTIVE_STATUSES = (PomodoroSessionStatus.RUNNING, PomodoroSessionStatus.PAUSED)
SETTINGS_SINGLETON_ID = 1
DEFAULT_PROJECT_COLOR = "#6366f1"
REMINDERS_BUCKET_COLOR = "#0ea5e9"
FREE_FOCUS_BUCKET_COLOR = "#64748b"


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


def _seconds_to_minutes(seconds: int) -> int:
    safe_seconds = max(0, int(seconds or 0))
    return round(safe_seconds / 60) if safe_seconds > 0 else 0


def _session_eager_options():
    return (
        selectinload(PomodoroSession.task).selectinload(Task.category),
        selectinload(PomodoroSession.project),
        selectinload(PomodoroSession.time_block).selectinload(TimeBlock.task),
    )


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
            "Projetos não podem ser vinculados via task_id; use project_id ou selecione uma tarefa do projeto",
        )
    if task.is_reminder:
        raise HTTPException(422, "Lembretes não podem ser vinculados ao foco")
    if db.query(RecurrenceRule).filter(RecurrenceRule.task_id == task.id).first():
        raise HTTPException(422, "Lembretes recorrentes não podem ser vinculados ao foco")
    return task


def _load_and_validate_project(db: Session, project_id: int | None) -> Task | None:
    if project_id is None:
        return None
    project = db.query(Task).filter(Task.id == project_id).first()
    if not project:
        raise HTTPException(404, "Projeto não encontrado")
    if not project.is_project:
        raise HTTPException(422, "O item informado em project_id não é um projeto")
    return project


def _load_and_validate_time_block(db: Session, time_block_id: int | None) -> TimeBlock | None:
    if time_block_id is None:
        return None
    block = (
        db.query(TimeBlock)
        .options(
            selectinload(TimeBlock.task).selectinload(Task.category),
            selectinload(TimeBlock.routine_block),
        )
        .filter(TimeBlock.id == time_block_id)
        .first()
    )
    if not block:
        raise HTTPException(404, "Bloco de tempo não encontrado")
    return block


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


def calculate_time_block_pomodoro_plan(
    duration_minutes: int,
    config: PomodoroSettings,
) -> tuple[int, int]:
    """Calcula (ciclos_planejados, duracao_foco_em_minutos) que cabem em um bloco de tempo.

    Exemplo: no padrão 25/5/15 (pausa longa a cada 4 ciclos), um bloco de 120 min (14h–16h)
    acomoda 4 ciclos de 25 min com 3 pausas curtas de 5 min entre eles (total 115 min <= 120 min).
    """
    safe_duration = max(1, int(duration_minutes or 1))
    focus = max(1, int(config.focus_minutes or 25))
    short_break = max(1, int(config.short_break_minutes or 5))
    long_break = max(1, int(config.long_break_minutes or 15))
    cycles_before_long = max(1, int(config.cycles_before_long_break or 4))

    if safe_duration < focus:
        return 1, safe_duration

    cycles = 0
    used = 0
    while True:
        if cycles > 0:
            break_minutes = long_break if (cycles % cycles_before_long == 0) else short_break
            if used + break_minutes + focus > safe_duration:
                break
            used += break_minutes
        if used + focus > safe_duration:
            break
        used += focus
        cycles += 1
    return max(1, cycles), focus


def get_or_create_settings(db: Session) -> PomodoroSettings:
    config = db.get(PomodoroSettings, SETTINGS_SINGLETON_ID)
    if config is None:
        config = PomodoroSettings(id=SETTINGS_SINGLETON_ID)
        db.add(config)
        db.commit()
        db.refresh(config)
    return config


def get_task_focus_totals(db: Session, task_ids: Iterable[int]) -> dict[int, tuple[int, int]]:
    unique_ids = {int(tid) for tid in task_ids if tid is not None}
    if not unique_ids:
        return {}
    rows = (
        db.query(
            PomodoroSession.task_id,
            func.count(PomodoroSession.id),
            func.coalesce(func.sum(PomodoroSession.elapsed_seconds), 0),
        )
        .filter(
            PomodoroSession.task_id.in_(unique_ids),
            PomodoroSession.phase == PomodoroPhase.FOCUS,
            PomodoroSession.status == PomodoroSessionStatus.COMPLETED,
        )
        .group_by(PomodoroSession.task_id)
        .all()
    )
    return {
        int(task_id): (int(cycles or 0), _seconds_to_minutes(int(total_seconds or 0)))
        for task_id, cycles, total_seconds in rows
        if task_id is not None
    }


def get_time_block_focus_totals(db: Session, block_ids: Iterable[int]) -> dict[int, tuple[int, int]]:
    unique_ids = {int(bid) for bid in block_ids if bid is not None}
    if not unique_ids:
        return {}
    rows = (
        db.query(
            PomodoroSession.time_block_id,
            func.count(PomodoroSession.id),
            func.coalesce(func.sum(PomodoroSession.elapsed_seconds), 0),
        )
        .filter(
            PomodoroSession.time_block_id.in_(unique_ids),
            PomodoroSession.phase == PomodoroPhase.FOCUS,
            PomodoroSession.status == PomodoroSessionStatus.COMPLETED,
        )
        .group_by(PomodoroSession.time_block_id)
        .all()
    )
    return {
        int(block_id): (int(cycles or 0), _seconds_to_minutes(int(total_seconds or 0)))
        for block_id, cycles, total_seconds in rows
        if block_id is not None
    }


def attach_task_focus_stats(db: Session, tasks: list[Task]) -> list[Task]:
    if not tasks:
        return tasks
    task_ids = [task.id for task in tasks if not task.is_project]
    totals = get_task_focus_totals(db, task_ids)
    for task in tasks:
        if task.is_project:
            task.focused_cycles = 0
            task.focused_minutes = 0
            continue
        cycles, minutes = totals.get(task.id, (0, 0))
        task.focused_cycles = cycles
        task.focused_minutes = minutes
    return tasks


def attach_project_focus_stats(
    db: Session,
    projects: list[Task],
    now: datetime | None = None,
) -> list[Task]:
    if not projects:
        return projects

    now_utc = _as_utc(now) if now is not None else utc_now()
    current_local = local_now(now_utc)
    tz = current_local.tzinfo or ZoneInfo(app_settings.tz)
    cutoff_date = current_local.date() - timedelta(days=6)

    project_ids = {project.id for project in projects}
    child_tasks: list[Task] = []
    task_to_project: dict[int, int] = {}
    for project in projects:
        for task in project.project_tasks:
            child_tasks.append(task)
            task_to_project[task.id] = project.id
        for directory in project.directories:
            for task in directory.tasks:
                child_tasks.append(task)
                task_to_project[task.id] = project.id

    task_totals = get_task_focus_totals(db, task_to_project.keys())
    for task in child_tasks:
        cycles, minutes = task_totals.get(task.id, (0, 0))
        task.focused_cycles = cycles
        task.focused_minutes = minutes

    task_id_set = set(task_to_project.keys())
    session_filters = [
        PomodoroSession.phase == PomodoroPhase.FOCUS,
        PomodoroSession.status == PomodoroSessionStatus.COMPLETED,
    ]
    if task_id_set:
        scope_filter = PomodoroSession.project_id.in_(project_ids) | PomodoroSession.task_id.in_(task_id_set)
    else:
        scope_filter = PomodoroSession.project_id.in_(project_ids)

    sessions = (
        db.query(
            PomodoroSession.project_id,
            PomodoroSession.task_id,
            PomodoroSession.elapsed_seconds,
            PomodoroSession.completed_at,
            PomodoroSession.started_at,
        )
        .filter(*session_filters, scope_filter)
        .all()
    )

    total_cycles_by_project: dict[int, int] = {}
    total_seconds_by_project: dict[int, int] = {}
    week_seconds_by_project: dict[int, int] = {}

    for session_project_id, session_task_id, elapsed_seconds, completed_at, started_at in sessions:
        resolved_pid = session_project_id
        if resolved_pid is None and session_task_id is not None:
            resolved_pid = task_to_project.get(session_task_id)
        if resolved_pid not in project_ids:
            continue
        secs = max(0, int(elapsed_seconds or 0))
        total_cycles_by_project[resolved_pid] = total_cycles_by_project.get(resolved_pid, 0) + 1
        total_seconds_by_project[resolved_pid] = total_seconds_by_project.get(resolved_pid, 0) + secs
        session_date = _to_local_date(completed_at or started_at, tz)
        if session_date is not None and session_date >= cutoff_date:
            week_seconds_by_project[resolved_pid] = week_seconds_by_project.get(resolved_pid, 0) + secs

    for project in projects:
        project.focused_cycles = total_cycles_by_project.get(project.id, 0)
        project.focused_minutes = _seconds_to_minutes(total_seconds_by_project.get(project.id, 0))
        project.focused_minutes_last_7_days = _seconds_to_minutes(week_seconds_by_project.get(project.id, 0))
    return projects


def _serialize_settings(config: PomodoroSettings) -> PomodoroSettingsOut:
    return PomodoroSettingsOut(
        focus_minutes=config.focus_minutes,
        short_break_minutes=config.short_break_minutes,
        long_break_minutes=config.long_break_minutes,
        cycles_before_long_break=config.cycles_before_long_break,
        daily_goal_cycles=config.daily_goal_cycles,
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


def _get_block_session_ranks(db: Session, block_ids: set[int]) -> dict[int, int]:
    if not block_ids:
        return {}
    rows = (
        db.query(PomodoroSession.id, PomodoroSession.time_block_id)
        .filter(
            PomodoroSession.time_block_id.in_(block_ids),
            PomodoroSession.phase == PomodoroPhase.FOCUS,
            PomodoroSession.status == PomodoroSessionStatus.COMPLETED,
        )
        .order_by(PomodoroSession.started_at.asc(), PomodoroSession.id.asc())
        .all()
    )
    counters: dict[int, int] = {}
    ranks: dict[int, int] = {}
    for session_id, block_id in rows:
        if block_id is None:
            continue
        counters[block_id] = counters.get(block_id, 0) + 1
        ranks[session_id] = counters[block_id]
    return ranks


def _serialize_sessions(
    db: Session,
    sessions: list[PomodoroSession],
    now_utc: datetime,
    config: PomodoroSettings | None = None,
) -> list[PomodoroSessionOut]:
    if not sessions:
        return []

    linked_tasks = [session.task for session in sessions if session.task is not None]
    project_map = _resolve_project_map(db, linked_tasks)

    block_ids = {session.time_block_id for session in sessions if session.time_block_id is not None}
    block_totals = get_time_block_focus_totals(db, block_ids) if block_ids else {}
    block_ranks = _get_block_session_ranks(db, block_ids) if block_ids else {}
    effective_config = config if (config is not None or not block_ids) else get_or_create_settings(db)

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

        resolved_project = session.project
        if resolved_project is None and session.task is not None:
            resolved_project = project_map.get(session.task.id)

        task_ref = None
        if session.task is not None:
            task = session.task
            task_project = project_map.get(task.id) or resolved_project
            task_ref = PomodoroTaskRef(
                id=task.id,
                title=task.title,
                status=task.status,
                is_reminder=task.is_reminder,
                category_name=task.category.name if task.category else None,
                category_color=task.category.color if task.category else None,
                project_id=task_project.id if task_project else None,
                project_title=task_project.title if task_project else None,
                project_color=task_project.project_color if task_project else None,
            )

        project_ref = None
        if resolved_project is not None:
            project_ref = PomodoroProjectRef(
                id=resolved_project.id,
                title=resolved_project.title,
                project_color=resolved_project.project_color,
            )

        time_block_ref = None
        if session.time_block is not None and effective_config is not None:
            block = session.time_block
            duration = max(1, block.end_minute - block.start_minute)
            block_planned_cycles, _ = calculate_time_block_pomodoro_plan(duration, effective_config)
            completed_for_block, focused_for_block = block_totals.get(block.id, (0, 0))
            block_display_title = block.title or (block.task.title if block.task else "Bloco sem título")
            time_block_ref = PomodoroTimeBlockRef(
                id=block.id,
                block_date=block.block_date,
                start_minute=block.start_minute,
                end_minute=block.end_minute,
                duration_minutes=duration,
                display_title=block_display_title,
                planned_cycles=session.planned_cycles or block_planned_cycles,
                completed_cycles=completed_for_block,
                focused_minutes=focused_for_block,
            )

        task_title = session.task.title if session.task is not None else session.task_title_snapshot
        project_title = (
            resolved_project.title
            if resolved_project is not None
            else session.project_title_snapshot
        )
        project_color = resolved_project.project_color if resolved_project is not None else None
        time_block_title = (
            time_block_ref.display_title
            if time_block_ref is not None
            else session.time_block_title_snapshot
        )
        planned_cycles = session.planned_cycles or (time_block_ref.planned_cycles if time_block_ref else None)

        block_cycle_number = None
        if session.time_block_id is not None and session.phase == PomodoroPhase.FOCUS:
            if session.status in ACTIVE_STATUSES:
                completed_for_block = block_totals.get(session.time_block_id, (0, 0))[0]
                block_cycle_number = completed_for_block + 1
            elif session.status == PomodoroSessionStatus.COMPLETED:
                block_cycle_number = block_ranks.get(session.id)

        if session.time_block_id is not None or time_block_title:
            target_kind = "time_block"
            target_label = time_block_title or task_title or project_title
        elif session.task_id is not None or task_title:
            target_kind = "task"
            target_label = task_title
        elif session.project_id is not None or project_title:
            target_kind = "project"
            target_label = project_title
        else:
            target_kind = "free"
            target_label = None

        result.append(
            PomodoroSessionOut(
                id=session.id,
                task_id=session.task_id,
                task_title=task_title,
                project_id=session.project_id or (resolved_project.id if resolved_project else None),
                project_title=project_title,
                project_color=project_color,
                time_block_id=session.time_block_id,
                time_block_title=time_block_title,
                planned_cycles=planned_cycles,
                block_cycle_number=block_cycle_number,
                target_kind=target_kind,
                target_label=target_label,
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
                project=project_ref,
                time_block=time_block_ref,
            )
        )
    return result


def _get_active_session(db: Session) -> PomodoroSession | None:
    return (
        db.query(PomodoroSession)
        .options(*_session_eager_options())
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
        .options(*_session_eager_options())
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
    focused_minutes = _seconds_to_minutes(focused_seconds)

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

    serialized_active = _serialize_sessions(db, [active], now_utc, config=config)[0] if active is not None else None
    serialized_recent = _serialize_sessions(db, today_finished[:50], now_utc, config=config)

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
            daily_goal_cycles=config.daily_goal_cycles,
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
    if "daily_goal_cycles" in fields:
        config.daily_goal_cycles = payload.daily_goal_cycles
    db.commit()
    db.refresh(config)
    return _serialize_settings(config)


def _resolve_start_targets(
    db: Session,
    payload: PomodoroStartRequest,
    config: PomodoroSettings,
) -> tuple[Task | None, Task | None, TimeBlock | None, int | None, int | None]:
    time_block = _load_and_validate_time_block(db, payload.time_block_id)
    planned_cycles: int | None = None
    block_focus_minutes: int | None = None

    effective_task_id = payload.task_id
    if time_block is not None:
        duration = max(1, time_block.end_minute - time_block.start_minute)
        planned_cycles, block_focus_minutes = calculate_time_block_pomodoro_plan(duration, config)
        if time_block.task_id is not None:
            if effective_task_id is None:
                effective_task_id = time_block.task_id
            elif effective_task_id != time_block.task_id:
                raise HTTPException(
                    422,
                    "A tarefa informada não corresponde à tarefa vinculada ao bloco de tempo",
                )

    task = _load_and_validate_task(db, effective_task_id)
    task_project_id = _resolve_task_project_id(db, task) if task is not None else None

    if task is not None and payload.project_id is not None and task_project_id != payload.project_id:
        raise HTTPException(
            422,
            "O projeto informado não corresponde ao projeto da tarefa selecionada",
        )

    block_project_id = None
    if time_block is not None:
        if time_block.project_id is not None:
            block_project_id = time_block.project_id
        elif time_block.routine_block is not None:
            block_project_id = time_block.routine_block.project_id
    effective_project_id = (
        task_project_id
        if task_project_id is not None
        else (payload.project_id if payload.project_id is not None else block_project_id)
    )
    project = _load_and_validate_project(db, effective_project_id)

    return task, project, time_block, planned_cycles, block_focus_minutes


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
    task, project, time_block, planned_cycles, block_focus_minutes = _resolve_start_targets(
        db, payload, config
    )

    if payload.duration_minutes is not None:
        duration_minutes = payload.duration_minutes
    elif phase == PomodoroPhase.FOCUS and block_focus_minutes is not None:
        duration_minutes = block_focus_minutes
    else:
        duration_minutes = _duration_for_phase(config, phase)

    if task is not None and phase == PomodoroPhase.FOCUS and payload.move_task_to_in_progress:
        if task.status == TaskStatus.TODO:
            task.status = TaskStatus.IN_PROGRESS
            if project is not None:
                db.flush()
                refresh_project_completion(db, project.id)

    cycle_index = next_cycle_index
    if phase == PomodoroPhase.FOCUS and today_completed and today_completed[0].phase == PomodoroPhase.FOCUS:
        cycle_index = (today_completed[0].cycle_index % config.cycles_before_long_break) + 1

    time_block_snapshot = None
    if time_block is not None:
        time_block_snapshot = time_block.title or (
            time_block.task.title if time_block.task else "Bloco sem título"
        )

    session = PomodoroSession(
        task_id=task.id if task is not None else None,
        task_title_snapshot=task.title if task is not None else None,
        project_id=project.id if project is not None else None,
        project_title_snapshot=project.title if project is not None else None,
        time_block_id=time_block.id if time_block is not None else None,
        time_block_title_snapshot=time_block_snapshot,
        planned_cycles=planned_cycles,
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


def reset_task_pomodoro_cycles(db: Session, task_id: int) -> int:
    task = _load_and_validate_task(db, task_id)
    assert task is not None

    active_for_task = (
        db.query(PomodoroSession.id)
        .filter(
            PomodoroSession.task_id == task.id,
            PomodoroSession.status.in_(ACTIVE_STATUSES),
        )
        .first()
    )
    if active_for_task is not None:
        raise HTTPException(
            409,
            "Encerre ou descarte a sessão Pomodoro ativa nesta tarefa antes de zerar os ciclos.",
        )

    deleted_count = (
        db.query(PomodoroSession)
        .filter(
            PomodoroSession.task_id == task.id,
            PomodoroSession.status.in_((PomodoroSessionStatus.COMPLETED, PomodoroSessionStatus.CANCELLED)),
        )
        .delete(synchronize_session=False)
    )
    db.commit()
    return int(deleted_count or 0)


def delete_pomodoro_session(
    db: Session,
    session_id: int,
    now: datetime | None = None,
) -> PomodoroStateOut:
    session = db.get(PomodoroSession, session_id)
    if session is None:
        raise HTTPException(404, "Sessão Pomodoro não encontrada")
    if session.status in ACTIVE_STATUSES:
        raise HTTPException(
            409,
            "Encerre ou descarte a sessão Pomodoro ativa antes de apagá-la do histórico.",
        )
    db.delete(session)
    db.commit()
    return get_pomodoro_state(db, now=now)


def reset_free_pomodoro_sessions(db: Session) -> int:
    active_free = (
        db.query(PomodoroSession.id)
        .filter(
            PomodoroSession.phase == PomodoroPhase.FOCUS,
            PomodoroSession.status.in_(ACTIVE_STATUSES),
            PomodoroSession.task_id.is_(None),
            PomodoroSession.project_id.is_(None),
            PomodoroSession.task_title_snapshot.is_(None),
            PomodoroSession.project_title_snapshot.is_(None),
        )
        .first()
    )
    if active_free is not None:
        raise HTTPException(
            409,
            "Encerre ou descarte o Pomodoro de foco livre ativo antes de apagar o histórico.",
        )

    deleted_count = (
        db.query(PomodoroSession)
        .filter(
            PomodoroSession.phase == PomodoroPhase.FOCUS,
            PomodoroSession.status.in_((PomodoroSessionStatus.COMPLETED, PomodoroSessionStatus.CANCELLED)),
            PomodoroSession.task_id.is_(None),
            PomodoroSession.project_id.is_(None),
            PomodoroSession.task_title_snapshot.is_(None),
            PomodoroSession.project_title_snapshot.is_(None),
        )
        .delete(synchronize_session=False)
    )
    db.commit()
    return int(deleted_count or 0)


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
            .options(*_session_eager_options())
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
        .options(*_session_eager_options())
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


def build_weekly_focus_summary(
    db: Session,
    days: int = 7,
    now: datetime | None = None,
) -> PomodoroWeeklyFocusSummary:
    now_utc = _as_utc(now) if now is not None else utc_now()
    current_local = local_now(now_utc)
    tz = current_local.tzinfo or ZoneInfo(app_settings.tz)
    today = current_local.date()
    clamped_days = max(1, min(days, 30))
    cutoff_date = today - timedelta(days=clamped_days - 1)

    local_cutoff = datetime(cutoff_date.year, cutoff_date.month, cutoff_date.day, tzinfo=tz)
    window_start = (local_cutoff - timedelta(days=1)).astimezone(timezone.utc)

    candidates = (
        db.query(PomodoroSession)
        .options(*_session_eager_options())
        .filter(
            PomodoroSession.phase == PomodoroPhase.FOCUS,
            PomodoroSession.status == PomodoroSessionStatus.COMPLETED,
            PomodoroSession.started_at >= window_start,
        )
        .order_by(PomodoroSession.completed_at.desc(), PomodoroSession.id.desc())
        .all()
    )

    sessions = [
        item
        for item in candidates
        if (item_date := _to_local_date(item.completed_at or item.started_at, tz)) is not None
        and cutoff_date <= item_date <= today
    ]

    if not sessions:
        return PomodoroWeeklyFocusSummary(days=clamped_days)

    linked_tasks = [item.task for item in sessions if item.task is not None]
    project_map = _resolve_project_map(db, linked_tasks)

    total_seconds = 0
    today_cycles = 0
    today_seconds = 0
    project_buckets: dict[str, dict] = {}
    task_buckets: dict[str, dict] = {}

    for item in sessions:
        secs = max(0, int(item.elapsed_seconds or 0))
        total_seconds += secs
        item_date = _to_local_date(item.completed_at or item.started_at, tz)
        if item_date == today:
            today_cycles += 1
            today_seconds += secs

        resolved_project = item.project
        if resolved_project is None and item.task is not None:
            resolved_project = project_map.get(item.task.id)

        if resolved_project is not None:
            proj_key = f"project:{resolved_project.id}"
            proj_entry = project_buckets.setdefault(
                proj_key,
                {
                    "project_id": resolved_project.id,
                    "kind": "project",
                    "title": resolved_project.title,
                    "color": resolved_project.project_color or DEFAULT_PROJECT_COLOR,
                    "completed_cycles": 0,
                    "focused_seconds": 0,
                },
            )
        elif item.project_title_snapshot:
            proj_key = f"project_deleted:{item.project_title_snapshot.casefold()}"
            proj_entry = project_buckets.setdefault(
                proj_key,
                {
                    "project_id": None,
                    "kind": "project",
                    "title": item.project_title_snapshot,
                    "color": DEFAULT_PROJECT_COLOR,
                    "completed_cycles": 0,
                    "focused_seconds": 0,
                },
            )
        elif item.task is not None and item.task.is_reminder:
            proj_entry = project_buckets.setdefault(
                "reminders",
                {
                    "project_id": None,
                    "kind": "reminders",
                    "title": "Lembretes",
                    "color": REMINDERS_BUCKET_COLOR,
                    "completed_cycles": 0,
                    "focused_seconds": 0,
                },
            )
        else:
            proj_entry = project_buckets.setdefault(
                "free",
                {
                    "project_id": None,
                    "kind": "free",
                    "title": "Foco livre",
                    "color": FREE_FOCUS_BUCKET_COLOR,
                    "completed_cycles": 0,
                    "focused_seconds": 0,
                },
            )
        proj_entry["completed_cycles"] += 1
        proj_entry["focused_seconds"] += secs

        if item.task is not None or item.task_title_snapshot:
            if item.task is not None:
                task_key = f"task:{item.task.id}"
                task_title = item.task.title
                task_id = item.task.id
                is_reminder = item.task.is_reminder
                status = item.task.status
                estimated_minutes = item.task.estimated_minutes
            else:
                task_key = f"task_deleted:{item.task_title_snapshot.casefold()}"
                task_title = item.task_title_snapshot
                task_id = None
                is_reminder = False
                status = None
                estimated_minutes = 0

            task_entry = task_buckets.setdefault(
                task_key,
                {
                    "task_id": task_id,
                    "title": task_title,
                    "project_id": resolved_project.id if resolved_project else None,
                    "project_title": (
                        resolved_project.title
                        if resolved_project
                        else item.project_title_snapshot
                    ),
                    "project_color": (
                        resolved_project.project_color
                        if resolved_project
                        else None
                    ),
                    "is_reminder": is_reminder,
                    "status": status,
                    "estimated_minutes": estimated_minutes,
                    "completed_cycles": 0,
                    "focused_seconds": 0,
                },
            )
            task_entry["completed_cycles"] += 1
            task_entry["focused_seconds"] += secs

    active_task_ids = [
        entry["task_id"]
        for entry in task_buckets.values()
        if entry["task_id"] is not None
    ]
    all_time_task_totals = get_task_focus_totals(db, active_task_ids)

    by_project = [
        PomodoroFocusProjectStat(
            project_id=entry["project_id"],
            kind=entry["kind"],
            title=entry["title"],
            color=entry["color"],
            completed_cycles=entry["completed_cycles"],
            focused_seconds=entry["focused_seconds"],
            focused_minutes=_seconds_to_minutes(entry["focused_seconds"]),
        )
        for entry in sorted(
            project_buckets.values(),
            key=lambda item: (-item["focused_seconds"], -item["completed_cycles"], item["title"].casefold()),
        )
    ]

    by_task = []
    for entry in sorted(
        task_buckets.values(),
        key=lambda item: (-item["focused_seconds"], -item["completed_cycles"], item["title"].casefold()),
    )[:8]:
        week_minutes = _seconds_to_minutes(entry["focused_seconds"])
        if entry["task_id"] is not None and entry["task_id"] in all_time_task_totals:
            total_cycles, total_minutes = all_time_task_totals[entry["task_id"]]
        else:
            total_cycles = entry["completed_cycles"]
            total_minutes = week_minutes
        by_task.append(
            PomodoroFocusTaskStat(
                task_id=entry["task_id"],
                title=entry["title"],
                project_id=entry["project_id"],
                project_title=entry["project_title"],
                project_color=entry["project_color"],
                is_reminder=entry["is_reminder"],
                status=entry["status"],
                estimated_minutes=entry["estimated_minutes"],
                completed_cycles=entry["completed_cycles"],
                focused_seconds=entry["focused_seconds"],
                focused_minutes=week_minutes,
                total_completed_cycles=total_cycles,
                total_focused_minutes=total_minutes,
            )
        )

    return PomodoroWeeklyFocusSummary(
        days=clamped_days,
        completed_cycles=len(sessions),
        focused_seconds=total_seconds,
        focused_minutes=_seconds_to_minutes(total_seconds),
        today_completed_cycles=today_cycles,
        today_focused_minutes=_seconds_to_minutes(today_seconds),
        by_project=by_project,
        by_task=by_task,
    )
