from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.core.config import settings
from backend.app.models.models import RecurrenceRule, Task, TaskPriority, TaskStatus


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def local_now(now: datetime | None = None) -> datetime:
    timezone_info = ZoneInfo(settings.tz)
    if now is None:
        return datetime.now(timezone_info)
    if now.tzinfo is None:
        return now.replace(tzinfo=timezone_info)
    return now.astimezone(timezone_info)


def build_day_summary(db: Session, now: datetime | None = None) -> dict[str, int]:
    today = local_now(now).date()
    tasks = db.query(Task).filter(Task.is_project.is_(False)).all()
    today_tasks = [task for task in tasks if task.due_at and task.due_at.date() == today]
    overdue = [task for task in tasks if task.status != TaskStatus.DONE and task.due_at and task.due_at.date() < today]
    upcoming = [task for task in tasks if task.status != TaskStatus.DONE and task.due_at and today < task.due_at.date()]
    high_priority = [task for task in tasks if task.status != TaskStatus.DONE and task.priority == TaskPriority.HIGH]
    return {
        "today": len(today_tasks),
        "overdue": len(overdue),
        "upcoming": len(upcoming),
        "high_priority": len(high_priority),
        "estimated_minutes_today": sum(task.estimated_minutes for task in today_tasks),
    }


def reschedule_overdue_high_priority_tasks(
    db: Session,
    now: datetime | None = None,
) -> int:
    current = local_now(now)
    current_wall_time = current.replace(tzinfo=None)
    recurring_task_ids = select(RecurrenceRule.task_id)
    candidates = db.query(Task).filter(
        Task.priority == TaskPriority.HIGH,
        Task.status != TaskStatus.DONE,
        Task.due_at.is_not(None),
        ~Task.id.in_(recurring_task_ids),
    ).all()

    rescheduled = 0
    for task in candidates:
        due_at = task.due_at
        due_wall_time = due_at.replace(tzinfo=None) if due_at.tzinfo else due_at
        if due_wall_time > current_wall_time:
            continue

        tomorrow = current.date() + timedelta(days=1)
        task.due_at = datetime.combine(
            tomorrow,
            due_at.timetz().replace(tzinfo=None) if due_at.tzinfo else due_at.time(),
            tzinfo=current.tzinfo,
        )
        task.auto_rescheduled_at = current
        rescheduled += 1

    if rescheduled:
        db.commit()
    return rescheduled
