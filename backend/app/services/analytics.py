from datetime import date, datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from sqlalchemy import func
from sqlalchemy.orm import Session

from backend.app.core.config import settings
from backend.app.models.models import (
    PomodoroPhase,
    PomodoroSession,
    PomodoroSessionStatus,
    Task,
    TaskStatus,
)
from backend.app.services.task_scheduling import local_now

MIN_CALIBRATION_SAMPLES = 2


def _to_local_date(value: datetime | None, tz: ZoneInfo) -> date | None:
    if value is None:
        return None
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc).astimezone(tz).date()
    return value.astimezone(tz).date()


def build_estimate_calibration(db: Session) -> dict:
    """Compara tempo estimado x tempo focado real nas tarefas para calibrar futuras estimativas."""
    rows = (
        db.query(
            PomodoroSession.task_id,
            func.coalesce(func.sum(PomodoroSession.elapsed_seconds), 0),
        )
        .filter(
            PomodoroSession.task_id.is_not(None),
            PomodoroSession.phase == PomodoroPhase.FOCUS,
            PomodoroSession.status == PomodoroSessionStatus.COMPLETED,
        )
        .group_by(PomodoroSession.task_id)
        .all()
    )
    focused_minutes_by_task: dict[int, int] = {}
    for task_id, total_seconds in rows:
        if task_id is None:
            continue
        minutes = round(int(total_seconds or 0) / 60)
        if minutes > 0:
            focused_minutes_by_task[int(task_id)] = minutes

    if not focused_minutes_by_task:
        return {
            "sample_size": 0,
            "total_estimated_minutes": 0,
            "total_actual_minutes": 0,
            "ratio": None,
            "status": "insufficient_data",
            "examples": [],
        }

    tasks = (
        db.query(Task)
        .filter(
            Task.id.in_(focused_minutes_by_task.keys()),
            Task.is_project.is_(False),
            Task.estimated_minutes > 0,
        )
        .order_by(Task.completed_at.desc(), Task.created_at.desc(), Task.id.desc())
        .all()
    )

    if not tasks:
        return {
            "sample_size": 0,
            "total_estimated_minutes": 0,
            "total_actual_minutes": 0,
            "ratio": None,
            "status": "insufficient_data",
            "examples": [],
        }

    total_estimated = sum(task.estimated_minutes for task in tasks)
    total_actual = sum(focused_minutes_by_task[task.id] for task in tasks)
    sample_size = len(tasks)

    examples = [
        {
            "task_id": task.id,
            "title": task.title,
            "estimated_minutes": task.estimated_minutes,
            "actual_minutes": focused_minutes_by_task[task.id],
            "ratio": round(focused_minutes_by_task[task.id] / task.estimated_minutes, 2),
        }
        for task in tasks[:5]
    ]

    if sample_size < MIN_CALIBRATION_SAMPLES or total_estimated <= 0:
        return {
            "sample_size": sample_size,
            "total_estimated_minutes": total_estimated,
            "total_actual_minutes": total_actual,
            "ratio": None,
            "status": "insufficient_data",
            "examples": examples,
        }

    ratio = round(total_actual / total_estimated, 2)
    if ratio >= 1.15:
        status = "underestimating"
    elif ratio <= 0.85:
        status = "overestimating"
    else:
        status = "accurate"

    return {
        "sample_size": sample_size,
        "total_estimated_minutes": total_estimated,
        "total_actual_minutes": total_actual,
        "ratio": ratio,
        "status": status,
        "examples": examples,
    }


def _score_to_level(score: float, max_score: float) -> int:
    if score <= 0:
        return 0
    # Usa um teto mínimo de 8.0 para evitar que 1 tarefa solta apareça no nível máximo (4).
    reference = max(8.0, max_score)
    normalized = score / reference
    if normalized <= 0.25:
        return 1
    if normalized <= 0.5:
        return 2
    if normalized <= 0.78:
        return 3
    return 4


def build_consistency_heatmap(
    db: Session,
    *,
    days: int = 90,
    now: datetime | None = None,
) -> dict:
    """Gera o mapa de calor de consistência (tarefas concluídas + minutos focados) nos últimos N dias."""
    clamped_days = max(7, min(365, int(days)))
    current = local_now(now)
    tz = current.tzinfo or ZoneInfo(settings.tz)
    today = current.date()
    start_day = today - timedelta(days=clamped_days - 1)
    window_start_utc = (
        datetime(start_day.year, start_day.month, start_day.day, tzinfo=tz) - timedelta(days=1)
    ).astimezone(timezone.utc)

    completed_tasks = (
        db.query(Task.completed_at)
        .filter(
            Task.is_project.is_(False),
            Task.status == TaskStatus.DONE,
            Task.completed_at.is_not(None),
            Task.completed_at >= window_start_utc,
        )
        .all()
    )
    completed_by_date: dict[date, int] = {}
    for (completed_at,) in completed_tasks:
        local_day = _to_local_date(completed_at, tz)
        if local_day is not None and start_day <= local_day <= today:
            completed_by_date[local_day] = completed_by_date.get(local_day, 0) + 1

    focus_sessions = (
        db.query(PomodoroSession.completed_at, PomodoroSession.started_at, PomodoroSession.elapsed_seconds)
        .filter(
            PomodoroSession.phase == PomodoroPhase.FOCUS,
            PomodoroSession.status == PomodoroSessionStatus.COMPLETED,
            PomodoroSession.started_at >= window_start_utc,
        )
        .all()
    )
    focused_seconds_by_date: dict[date, int] = {}
    for completed_at, started_at, elapsed_seconds in focus_sessions:
        local_day = _to_local_date(completed_at or started_at, tz)
        if local_day is not None and start_day <= local_day <= today:
            focused_seconds_by_date[local_day] = focused_seconds_by_date.get(local_day, 0) + max(
                0, int(elapsed_seconds or 0)
            )

    raw_points: list[tuple[date, int, int, float]] = []
    for offset in range(clamped_days):
        day = start_day + timedelta(days=offset)
        completed = completed_by_date.get(day, 0)
        focused_min = round(focused_seconds_by_date.get(day, 0) / 60) if focused_seconds_by_date.get(day, 0) > 0 else 0
        score = completed * 2.0 + (focused_min / 25.0)
        raw_points.append((day, completed, focused_min, score))

    max_score = max((point[3] for point in raw_points), default=0.0)
    points = []
    active_days = 0
    total_completed = 0
    total_focused_minutes = 0
    longest_streak = 0
    current_run = 0

    for day, completed, focused_min, score in raw_points:
        level = _score_to_level(score, max_score)
        if level > 0:
            active_days += 1
            current_run += 1
            longest_streak = max(longest_streak, current_run)
        else:
            current_run = 0
        total_completed += completed
        total_focused_minutes += focused_min
        points.append({
            "date": day.isoformat(),
            "weekday": day.weekday(),  # 0=Seg .. 6=Dom
            "completed_tasks": completed,
            "focused_minutes": focused_min,
            "level": level,
        })

    return {
        "days": clamped_days,
        "active_days": active_days,
        "total_completed": total_completed,
        "total_focused_minutes": total_focused_minutes,
        "longest_streak": longest_streak,
        "points": points,
    }
