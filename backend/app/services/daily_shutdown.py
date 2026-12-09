from datetime import date, datetime, timedelta, timezone
from typing import Any
from zoneinfo import ZoneInfo

from fastapi import HTTPException
from sqlalchemy.orm import Session, selectinload

from backend.app.core.config import settings
from backend.app.models.models import (
    EisenhowerQuadrant,
    PomodoroPhase,
    PomodoroSession,
    PomodoroSessionStatus,
    ProjectDirectory,
    Task,
    TaskPriority,
    TaskStatus,
    TimeBlock,
)
from backend.app.schemas.schemas import DailyShutdownApplyBlocksIn
from backend.app.schemas.time_blocks import TimeBlockOut
from backend.app.services.analytics import build_estimate_calibration
from backend.app.services.eisenhower import attach_effective_quadrants, promote_due_q2_tasks
from backend.app.services.task_scheduling import local_now, reschedule_overdue_high_priority_tasks
from backend.app.services.time_blocks import (
    _load_and_validate_task,
    _validate_time_range,
    list_time_blocks_for_date,
)

MAX_SUGGESTED_BLOCKS = 4
DEFAULT_SUGGESTION_DURATION = 60
MIN_SUGGESTION_DURATION = 30
MAX_SUGGESTION_DURATION = 180
WORKDAY_START_MINUTE = 9 * 60   # 09:00
WORKDAY_END_MINUTE = 20 * 60    # 20:00
BLOCK_GAP_MINUTES = 15
REMINDER_OCCUPANCY_MINUTES = 30

PRIORITY_RANK = {
    TaskPriority.HIGH: 0,
    TaskPriority.MEDIUM: 1,
    TaskPriority.LOW: 2,
}

PENDING_REASON_RANK = {
    "overdue": 0,
    "due_today": 1,
    "in_progress": 2,
}


def _format_minutes_hhmm(total_minutes: int) -> str:
    hours = total_minutes // 60
    minutes = total_minutes % 60
    return f"{hours:02d}:{minutes:02d}"


def _intervals_overlap(start_a: int, end_a: int, start_b: int, end_b: int) -> bool:
    return start_a < end_b and start_b < end_a


def _to_local_datetime(value: datetime | None, tz: ZoneInfo) -> datetime | None:
    if value is None:
        return None
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc).astimezone(tz)
    return value.astimezone(tz)


def _resolve_project_info_map(db: Session, tasks: list[Task]) -> dict[int, tuple[int, str, str | None]]:
    directory_ids = {task.directory_id for task in tasks if task.directory_id is not None}
    dir_to_project: dict[int, int] = {}
    if directory_ids:
        directories = (
            db.query(ProjectDirectory.id, ProjectDirectory.project_id)
            .filter(ProjectDirectory.id.in_(directory_ids))
            .all()
        )
        dir_to_project = {dir_id: proj_id for dir_id, proj_id in directories}

    task_to_project_id: dict[int, int] = {}
    project_ids: set[int] = set()
    for task in tasks:
        project_id = (
            dir_to_project.get(task.directory_id)
            if task.directory_id is not None
            else task.parent_task_id
        )
        if project_id is not None:
            task_to_project_id[task.id] = project_id
            project_ids.add(project_id)

    if not project_ids:
        return {}

    projects = (
        db.query(Task.id, Task.title, Task.project_color)
        .filter(Task.id.in_(project_ids))
        .all()
    )
    by_id = {proj_id: (proj_id, title, color) for proj_id, title, color in projects}
    return {
        task_id: by_id[project_id]
        for task_id, project_id in task_to_project_id.items()
        if project_id in by_id
    }


def _serialize_shutdown_task(
    task: Task,
    *,
    reason: str | None,
    project_info: tuple[int, str, str | None] | None,
) -> dict[str, Any]:
    effective_quadrant = getattr(task, "effective_eisenhower_quadrant", None) or task.eisenhower_quadrant
    return {
        "id": task.id,
        "title": task.title,
        "is_reminder": bool(task.is_reminder),
        "status": task.status.value if isinstance(task.status, TaskStatus) else str(task.status),
        "priority": task.priority.value if isinstance(task.priority, TaskPriority) else str(task.priority),
        "eisenhower_quadrant": task.eisenhower_quadrant.value if task.eisenhower_quadrant else None,
        "effective_eisenhower_quadrant": effective_quadrant.value if effective_quadrant else None,
        "due_at": task.due_at,
        "estimated_minutes": int(task.estimated_minutes or 0),
        "reason": reason,
        "category_name": task.category.name if task.category else None,
        "category_color": task.category.color if task.category else None,
        "project_id": project_info[0] if project_info else None,
        "project_title": project_info[1] if project_info else None,
        "project_color": project_info[2] if project_info else None,
    }


def _compute_suggested_duration(estimated_minutes: int, calibration_ratio: float | None) -> tuple[int, bool]:
    if estimated_minutes <= 0:
        return DEFAULT_SUGGESTION_DURATION, False

    base_rounded = max(
        MIN_SUGGESTION_DURATION,
        min(MAX_SUGGESTION_DURATION, round(estimated_minutes / 15) * 15),
    )
    if calibration_ratio is None or calibration_ratio <= 0:
        return base_rounded, False

    clamped_factor = max(0.4, min(3.0, float(calibration_ratio)))
    raw = estimated_minutes * clamped_factor
    step = 15 if raw >= 45 else 5
    calibrated = max(
        MIN_SUGGESTION_DURATION,
        min(MAX_SUGGESTION_DURATION, round(raw / step) * step),
    )
    if abs(calibrated - base_rounded) >= 5:
        return calibrated, True
    return base_rounded, False


def _find_free_slot(
    busy_intervals: list[tuple[int, int]],
    duration: int,
    *,
    preferred_start: int = WORKDAY_START_MINUTE,
) -> tuple[int, int] | None:
    sorted_busy = sorted(busy_intervals, key=lambda interval: (interval[0], interval[1]))
    candidate = max(WORKDAY_START_MINUTE, preferred_start)

    for start, end in sorted_busy:
        if end <= candidate:
            continue
        if candidate + duration <= start:
            break
        # Encaixa após o intervalo ocupado, arredondando para múltiplos de 15 min
        next_start = end + BLOCK_GAP_MINUTES
        remainder = next_start % 15
        if remainder != 0:
            next_start += 15 - remainder
        candidate = max(candidate, next_start)

    if candidate + duration > WORKDAY_END_MINUTE:
        return None
    return candidate, candidate + duration


def build_daily_shutdown_preview(
    db: Session,
    *,
    now: datetime | None = None,
) -> dict[str, Any]:
    """Calcula a prévia determinística do ritual de fechamento do dia em 3 passos."""
    reschedule_overdue_high_priority_tasks(db, now=now)
    promote_due_q2_tasks(db, now=now)

    current = local_now(now)
    tz = current.tzinfo or ZoneInfo(settings.tz)
    today = current.date()
    tomorrow = today + timedelta(days=1)

    all_tasks = (
        db.query(Task)
        .options(selectinload(Task.category))
        .filter(Task.is_project.is_(False))
        .order_by(Task.id.asc())
        .all()
    )
    attach_effective_quadrants(db, all_tasks, today=today)
    project_map = _resolve_project_info_map(db, all_tasks)

    completed_today = 0
    pending_candidates: list[tuple[str, Task]] = []
    inbox_candidates: list[Task] = []
    tomorrow_timed_reminders: list[tuple[int, int]] = []
    block_candidates: list[tuple[int, str, Task]] = []

    for task in all_tasks:
        local_due = _to_local_datetime(task.due_at, tz)
        due_date = local_due.date() if local_due else None

        if task.status == TaskStatus.DONE:
            local_done = _to_local_datetime(task.completed_at, tz)
            if local_done and local_done.date() == today:
                completed_today += 1
            continue

        # Passo 1: pendências de hoje, atrasadas ou em andamento
        if due_date is not None and due_date < today:
            pending_candidates.append(("overdue", task))
        elif due_date == today:
            pending_candidates.append(("due_today", task))
        elif task.status == TaskStatus.IN_PROGRESS:
            pending_candidates.append(("in_progress", task))

        # Passo 2: caixa de entrada (sem quadrante atribuído)
        if task.eisenhower_quadrant is None:
            inbox_candidates.append(task)

        # Lembretes com hora marcada amanhã ocupam a grade para evitar sugestão em cima de compromissos
        if task.is_reminder and local_due is not None and due_date == tomorrow:
            if local_due.hour != 0 or local_due.minute != 0:
                start_min = local_due.hour * 60 + local_due.minute
                tomorrow_timed_reminders.append((start_min, min(1440, start_min + REMINDER_OCCUPANCY_MINUTES)))

        # Candidatas para blocos de tempo de amanhã
        effective_q = getattr(task, "effective_eisenhower_quadrant", None) or task.eisenhower_quadrant
        if effective_q == EisenhowerQuadrant.Q1:
            block_candidates.append((0, "Urgente e importante (Q1)", task))
        elif due_date == tomorrow:
            block_candidates.append((1, "Prazo para amanhã", task))
        elif due_date is not None and due_date <= today:
            block_candidates.append((2, "Pendência trazida de hoje", task))
        elif task.status == TaskStatus.IN_PROGRESS:
            block_candidates.append((3, "Em andamento", task))
        elif effective_q == EisenhowerQuadrant.Q2:
            block_candidates.append((4, "Importante para agendar (Q2)", task))

    # Tempo focado hoje (Pomodoro)
    day_window_start_utc = (
        datetime(today.year, today.month, today.day, tzinfo=tz) - timedelta(days=1)
    ).astimezone(timezone.utc)
    focus_sessions = (
        db.query(PomodoroSession.completed_at, PomodoroSession.started_at, PomodoroSession.elapsed_seconds)
        .filter(
            PomodoroSession.phase == PomodoroPhase.FOCUS,
            PomodoroSession.status == PomodoroSessionStatus.COMPLETED,
            PomodoroSession.started_at >= day_window_start_utc,
        )
        .all()
    )
    focused_seconds_today = 0
    completed_cycles_today = 0
    for completed_at, started_at, elapsed_seconds in focus_sessions:
        session_local = _to_local_datetime(completed_at or started_at, tz)
        if session_local is not None and session_local.date() == today:
            completed_cycles_today += 1
            focused_seconds_today += max(0, int(elapsed_seconds or 0))
    focused_minutes_today = round(focused_seconds_today / 60) if focused_seconds_today > 0 else 0

    # Ordenação determinística Passo 1
    pending_candidates.sort(
        key=lambda item: (
            PENDING_REASON_RANK.get(item[0], 9),
            PRIORITY_RANK.get(item[1].priority, 1),
            item[1].due_at.timestamp() if item[1].due_at else float("inf"),
            item[1].id,
        )
    )
    pending_today = [
        _serialize_shutdown_task(task, reason=reason, project_info=project_map.get(task.id))
        for reason, task in pending_candidates
    ]

    # Ordenação determinística Passo 2
    inbox_candidates.sort(
        key=lambda task: (
            0 if task.due_at is not None else 1,
            task.due_at.timestamp() if task.due_at else float("inf"),
            PRIORITY_RANK.get(task.priority, 1),
            task.id,
        )
    )
    inbox_items = [
        _serialize_shutdown_task(task, reason="inbox", project_info=project_map.get(task.id))
        for task in inbox_candidates
    ]

    # Passo 3: sugestões de blocos para amanhã
    existing_tomorrow_blocks = list_time_blocks_for_date(db, tomorrow)
    already_blocked_task_ids = {
        block.task_id for block in existing_tomorrow_blocks if block.task_id is not None
    }
    busy_intervals: list[tuple[int, int]] = [
        (block.start_minute, block.end_minute) for block in existing_tomorrow_blocks
    ] + tomorrow_timed_reminders

    calibration = build_estimate_calibration(db)
    calibration_ratio = calibration.get("ratio")

    block_candidates.sort(
        key=lambda item: (
            item[0],
            PRIORITY_RANK.get(item[2].priority, 1),
            0 if (item[2].estimated_minutes or 0) > 0 else 1,
            item[2].id,
        )
    )

    suggested_blocks: list[dict[str, Any]] = []
    seen_task_ids: set[int] = set(already_blocked_task_ids)
    next_preferred_start = WORKDAY_START_MINUTE

    for _, reason_label, task in block_candidates:
        if len(suggested_blocks) >= MAX_SUGGESTED_BLOCKS:
            break
        if task.id in seen_task_ids:
            continue

        duration, calibrated = _compute_suggested_duration(
            int(task.estimated_minutes or 0),
            calibration_ratio,
        )
        slot = _find_free_slot(busy_intervals, duration, preferred_start=next_preferred_start)
        if slot is None:
            # Tenta desde o início do dia caso tenha havido um buraco menor antes
            slot = _find_free_slot(busy_intervals, duration, preferred_start=WORKDAY_START_MINUTE)
        if slot is None:
            continue

        start_minute, end_minute = slot
        busy_intervals.append((start_minute, end_minute))
        next_preferred_start = end_minute + BLOCK_GAP_MINUTES
        seen_task_ids.add(task.id)

        project_info = project_map.get(task.id)
        effective_q = getattr(task, "effective_eisenhower_quadrant", None) or task.eisenhower_quadrant
        suggested_blocks.append({
            "task_id": task.id,
            "title": task.title,
            "block_date": tomorrow,
            "start_minute": start_minute,
            "end_minute": end_minute,
            "duration_minutes": end_minute - start_minute,
            "reason": reason_label,
            "calibrated": calibrated,
            "estimated_minutes": int(task.estimated_minutes or 0),
            "effective_eisenhower_quadrant": effective_q.value if effective_q else None,
            "project_title": project_info[1] if project_info else None,
            "project_color": project_info[2] if project_info else None,
        })

    return {
        "today": today,
        "tomorrow": tomorrow,
        "completed_today": completed_today,
        "focused_minutes_today": focused_minutes_today,
        "completed_cycles_today": completed_cycles_today,
        "calibration_ratio": calibration_ratio,
        "pending_today": pending_today,
        "inbox_items": inbox_items,
        "existing_tomorrow_blocks_count": len(existing_tomorrow_blocks),
        "existing_tomorrow_blocks": [
            {
                "id": block.id,
                "display_title": block.display_title,
                "start_minute": block.start_minute,
                "end_minute": block.end_minute,
            }
            for block in existing_tomorrow_blocks
        ],
        "suggested_blocks": suggested_blocks,
    }


def apply_shutdown_blocks(
    db: Session,
    payload: DailyShutdownApplyBlocksIn,
    *,
    now: datetime | None = None,
) -> list[TimeBlockOut]:
    """Cria em lote os blocos de tempo confirmados no Passo 3 do ritual, impedindo horários sobrepostos."""
    if not payload.blocks:
        return []

    target_date = payload.block_date or (local_now(now).date() + timedelta(days=1))
    existing_blocks = list_time_blocks_for_date(db, target_date)
    planned_items: list[tuple[str, int, int, Any]] = []

    for item in payload.blocks:
        _validate_time_range(item.start_minute, item.end_minute)
        linked_task = _load_and_validate_task(db, item.task_id)
        if item.task_id is None and not item.title:
            raise HTTPException(422, "Informe um título ou vincule uma tarefa ao bloco")
        display_title = item.title or (linked_task.title if linked_task else "Bloco")

        for existing in existing_blocks:
            if _intervals_overlap(item.start_minute, item.end_minute, existing.start_minute, existing.end_minute):
                raise HTTPException(
                    422,
                    (
                        f"O horário de '{display_title}' "
                        f"({_format_minutes_hhmm(item.start_minute)}–{_format_minutes_hhmm(item.end_minute)}) "
                        f"conflita com o bloco já agendado '{existing.display_title}' "
                        f"({_format_minutes_hhmm(existing.start_minute)}–{_format_minutes_hhmm(existing.end_minute)})"
                    ),
                )

        for prev_title, prev_start, prev_end, _ in planned_items:
            if _intervals_overlap(item.start_minute, item.end_minute, prev_start, prev_end):
                raise HTTPException(
                    422,
                    (
                        f"Horários sobrepostos no fechamento: '{display_title}' "
                        f"({_format_minutes_hhmm(item.start_minute)}–{_format_minutes_hhmm(item.end_minute)}) "
                        f"conflita com '{prev_title}' "
                        f"({_format_minutes_hhmm(prev_start)}–{_format_minutes_hhmm(prev_end)})"
                    ),
                )

        planned_items.append((display_title, item.start_minute, item.end_minute, item))

    created_ids: list[int] = []
    for _, _, _, item in planned_items:
        block = TimeBlock(
            block_date=target_date,
            start_minute=item.start_minute,
            end_minute=item.end_minute,
            task_id=item.task_id,
            title=item.title,
            notes=item.notes,
        )
        db.add(block)
        db.flush()
        created_ids.append(block.id)

    db.commit()
    day_blocks = list_time_blocks_for_date(db, target_date)
    created_set = set(created_ids)
    return [block for block in day_blocks if block.id in created_set]
