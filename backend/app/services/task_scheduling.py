from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from backend.app.core.config import settings
from backend.app.models.models import ProjectDirectory, RecurrenceRule, Task, TaskPriority, TaskStatus
from backend.app.services.dev_clock import get_effective_utc_now

_WEEKDAY_LABELS_PT = ("Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom")


def utc_now() -> datetime:
    return get_effective_utc_now()


def local_now(now: datetime | None = None) -> datetime:
    timezone_info = ZoneInfo(settings.tz)
    if now is None:
        return get_effective_utc_now().astimezone(timezone_info)
    if now.tzinfo is None:
        return now.replace(tzinfo=timezone_info)
    return now.astimezone(timezone_info)


def _to_local_date(value: datetime | None, timezone_info: ZoneInfo):
    if value is None:
        return None
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc).astimezone(timezone_info).date()
    return value.astimezone(timezone_info).date()


def _compute_current_streak(completed_by_date: dict, today) -> int:
    # Mantém a sequência ativa caso o usuário ainda não tenha concluído nada hoje,
    # mas tenha concluído ontem (evita zerar a motivação logo cedo pela manhã).
    anchor = today if completed_by_date.get(today, 0) > 0 else today - timedelta(days=1)
    streak = 0
    cursor = anchor
    while completed_by_date.get(cursor, 0) > 0:
        streak += 1
        cursor -= timedelta(days=1)
    return streak


def build_day_summary(db: Session, now: datetime | None = None) -> dict:
    current = local_now(now)
    timezone_info = current.tzinfo or ZoneInfo(settings.tz)
    today = current.date()

    tasks = (
        db.query(Task)
        .options(selectinload(Task.category))
        .filter(Task.is_project.is_(False))
        .all()
    )
    active_projects = (
        db.query(Task)
        .options(
            selectinload(Task.project_tasks),
            selectinload(Task.directories).selectinload(ProjectDirectory.tasks),
        )
        .filter(Task.is_project.is_(True), Task.is_archived.is_(False))
        .order_by(Task.created_at.desc())
        .all()
    )

    today_tasks = [task for task in tasks if task.due_at and task.due_at.date() == today]
    due_today_open = [task for task in today_tasks if task.status != TaskStatus.DONE]
    reminders_today = [task for task in due_today_open if task.is_reminder]
    overdue = [task for task in tasks if task.status != TaskStatus.DONE and task.due_at and task.due_at.date() < today]
    upcoming = [task for task in tasks if task.status != TaskStatus.DONE and task.due_at and today < task.due_at.date()]
    high_priority = [task for task in tasks if task.status != TaskStatus.DONE and task.priority == TaskPriority.HIGH]
    in_progress = [task for task in tasks if not task.is_reminder and task.status == TaskStatus.IN_PROGRESS]

    remaining_today_tasks = due_today_open + overdue
    estimated_minutes_remaining_today = sum(task.estimated_minutes for task in remaining_today_tasks)

    completed_by_date: dict = {}
    for task in tasks:
        if task.status != TaskStatus.DONE or not task.completed_at:
            continue
        completed_date = _to_local_date(task.completed_at, timezone_info)
        if completed_date is not None:
            completed_by_date[completed_date] = completed_by_date.get(completed_date, 0) + 1

    last_7_days = []
    for offset in range(6, -1, -1):
        day = today - timedelta(days=offset)
        last_7_days.append({
            "date": day.isoformat(),
            "label": "Hoje" if day == today else _WEEKDAY_LABELS_PT[day.weekday()],
            "completed": completed_by_date.get(day, 0),
        })

    last_7_days_total = sum(day["completed"] for day in last_7_days)
    previous_7_days_total = sum(
        completed_by_date.get(today - timedelta(days=offset), 0)
        for offset in range(13, 6, -1)
    )
    best_day_point = max(last_7_days, key=lambda day: (day["completed"], day["date"]))
    best_day = best_day_point if best_day_point["completed"] > 0 else None
    daily_average = round(last_7_days_total / 7, 1)
    current_streak = _compute_current_streak(completed_by_date, today)

    by_status = [
        {"status": TaskStatus.TODO.value, "count": sum(1 for t in tasks if t.status == TaskStatus.TODO)},
        {"status": TaskStatus.IN_PROGRESS.value, "count": sum(1 for t in tasks if t.status == TaskStatus.IN_PROGRESS)},
        {"status": TaskStatus.DONE.value, "count": sum(1 for t in tasks if t.status == TaskStatus.DONE)},
    ]

    category_buckets: dict[str, dict] = {}
    for task in tasks:
        if not task.is_reminder or task.status == TaskStatus.DONE:
            continue
        if task.category:
            key = f"cat:{task.category.id}"
            name = task.category.name
            color = task.category.color
        else:
            key = "none"
            name = "Sem categoria"
            color = "#64748b"
        if key not in category_buckets:
            category_buckets[key] = {"name": name, "color": color, "count": 0}
        category_buckets[key]["count"] += 1
    by_category = sorted(
        category_buckets.values(),
        key=lambda item: (-item["count"], item["name"].casefold()),
    )

    from backend.app.services.analytics import build_consistency_heatmap, build_estimate_calibration
    from backend.app.services.pomodoro import build_weekly_focus_summary

    focus_summary = build_weekly_focus_summary(db, days=7, now=now)
    calibration = build_estimate_calibration(db)
    heatmap = build_consistency_heatmap(db, days=90, now=now)
    focus_by_project_id = {
        item.project_id: item
        for item in focus_summary.by_project
        if item.project_id is not None
    }

    project_summaries = []
    for project in active_projects:
        linked = list(project.project_tasks) + [
            dir_task
            for directory in project.directories
            for dir_task in directory.tasks
        ]
        total_tasks = len(linked)
        completed_tasks = sum(1 for t in linked if t.status == TaskStatus.DONE)
        in_progress_tasks = sum(1 for t in linked if t.status == TaskStatus.IN_PROGRESS)
        overdue_tasks = sum(
            1
            for t in linked
            if t.status != TaskStatus.DONE and t.due_at and t.due_at.date() < today
        )
        progress_percent = round((completed_tasks / total_tasks) * 100) if total_tasks else 0
        project_focus = focus_by_project_id.get(project.id)
        project_summaries.append({
            "id": project.id,
            "title": project.title,
            "project_color": project.project_color or "#6366f1",
            "total_tasks": total_tasks,
            "completed_tasks": completed_tasks,
            "in_progress_tasks": in_progress_tasks,
            "overdue_tasks": overdue_tasks,
            "progress_percent": progress_percent,
            "focused_cycles_last_7_days": project_focus.completed_cycles if project_focus else 0,
            "focused_minutes_last_7_days": project_focus.focused_minutes if project_focus else 0,
        })
    project_summaries.sort(
        key=lambda item: (
            item["total_tasks"] > 0 and item["completed_tasks"] == item["total_tasks"],
            -item["overdue_tasks"],
            -item["in_progress_tasks"],
            item["title"].casefold(),
        )
    )

    return {
        "today": len(today_tasks),
        "due_today_open": len(due_today_open),
        "overdue": len(overdue),
        "upcoming": len(upcoming),
        "high_priority": len(high_priority),
        "estimated_minutes_today": sum(task.estimated_minutes for task in today_tasks),
        "estimated_minutes_remaining_today": estimated_minutes_remaining_today,
        "completed_today": completed_by_date.get(today, 0),
        "reminders_today": len(reminders_today),
        "in_progress": len(in_progress),
        "last_7_days": last_7_days,
        "weekly_rhythm": {
            "total_last_7_days": last_7_days_total,
            "previous_7_days_total": previous_7_days_total,
            "delta_vs_previous": last_7_days_total - previous_7_days_total,
            "daily_average": daily_average,
            "current_streak": current_streak,
            "best_day": best_day,
        },
        "by_status": by_status,
        "by_category": by_category,
        "projects": project_summaries,
        "focus": focus_summary.model_dump(),
        "calibration": calibration,
        "heatmap": heatmap,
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
        is_all_day = (
            due_wall_time.hour == 0
            and due_wall_time.minute == 0
            and due_wall_time.second == 0
        )
        if is_all_day:
            if due_wall_time.date() >= current_wall_time.date():
                continue
        elif due_wall_time > current_wall_time:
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
