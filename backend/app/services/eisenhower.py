from datetime import date, datetime, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.models.models import (
    EisenhowerQuadrant,
    RecurrenceRule,
    Task,
    TaskOccurrence,
    TaskPriority,
    TaskStatus,
)
from backend.app.services.task_scheduling import local_now

DEFAULT_Q2_PROMOTE_DAYS_BEFORE = 1
MANUAL_Q2_PROMOTION = -1

QUADRANT_PRIORITY_MAP: dict[EisenhowerQuadrant, TaskPriority] = {
    EisenhowerQuadrant.Q1: TaskPriority.HIGH,
    EisenhowerQuadrant.Q2: TaskPriority.MEDIUM,
    EisenhowerQuadrant.Q3: TaskPriority.MEDIUM,
    EisenhowerQuadrant.Q4: TaskPriority.LOW,
}


def priority_for_quadrant(quadrant: EisenhowerQuadrant | str | None) -> TaskPriority | None:
    if quadrant is None:
        return None
    resolved = quadrant if isinstance(quadrant, EisenhowerQuadrant) else EisenhowerQuadrant(quadrant)
    return QUADRANT_PRIORITY_MAP[resolved]


def promote_due_q2_tasks(
    db: Session,
    now: datetime | None = None,
) -> int:
    """Promove tarefas únicas em Q2 com prazo para Q1 quando entram na janela configurada."""
    current = local_now(now)
    today = current.date()
    recurring_task_ids = select(RecurrenceRule.task_id)
    candidates = db.query(Task).filter(
        Task.is_project.is_(False),
        Task.status != TaskStatus.DONE,
        Task.eisenhower_quadrant == EisenhowerQuadrant.Q2,
        Task.due_at.is_not(None),
        ~Task.id.in_(recurring_task_ids),
    ).all()

    promoted = 0
    for task in candidates:
        days_before = (
            DEFAULT_Q2_PROMOTE_DAYS_BEFORE
            if task.q2_promote_days_before is None
            else task.q2_promote_days_before
        )
        if days_before < 0:
            continue

        due_at = task.due_at
        due_date = (due_at.replace(tzinfo=None) if due_at.tzinfo else due_at).date()
        promote_on = due_date - timedelta(days=days_before)
        if today < promote_on:
            continue

        task.eisenhower_quadrant = EisenhowerQuadrant.Q1
        task.priority = TaskPriority.HIGH
        task.auto_promoted_at = current
        promoted += 1

    if promoted:
        db.commit()
    return promoted


def get_today_recurring_q2_task_ids(
    db: Session,
    today: date | None = None,
) -> set[int]:
    """Retorna IDs de tarefas recorrentes salvas em Q2 que possuem ocorrência pendente hoje."""
    target_date = today or local_now().date()
    rows = (
        db.query(RecurrenceRule.task_id, TaskOccurrence.occurrence_date, TaskOccurrence.due_override)
        .join(Task, Task.id == RecurrenceRule.task_id)
        .join(TaskOccurrence, TaskOccurrence.rule_id == RecurrenceRule.id)
        .filter(
            Task.is_project.is_(False),
            Task.status != TaskStatus.DONE,
            Task.eisenhower_quadrant == EisenhowerQuadrant.Q2,
            TaskOccurrence.completed.is_(False),
        )
        .all()
    )
    active_ids: set[int] = set()
    for task_id, occurrence_date, due_override in rows:
        effective_date = (
            (due_override.replace(tzinfo=None) if due_override.tzinfo else due_override).date()
            if due_override is not None
            else occurrence_date
        )
        if effective_date == target_date:
            active_ids.add(task_id)
    return active_ids


def attach_effective_quadrants(
    db: Session,
    tasks: list[Task],
    today: date | None = None,
) -> list[Task]:
    """Marca recorrências e impede que elas apareçam na matriz."""
    if not tasks:
        return tasks

    task_ids = [task.id for task in tasks]
    recurring_ids = set(
        db.query(RecurrenceRule.task_id)
        .filter(RecurrenceRule.task_id.in_(task_ids))
        .all()
    )
    recurring_ids = {row[0] for row in recurring_ids}

    changed = False
    for task in tasks:
        task.is_recurring = task.id in recurring_ids
        if task.is_recurring:
            if task.eisenhower_quadrant is not None:
                task.eisenhower_quadrant = None
                task.q2_promote_days_before = None
                changed = True
            task.effective_eisenhower_quadrant = None
            task.promoted_for_today = False
        else:
            task.effective_eisenhower_quadrant = task.eisenhower_quadrant
            task.promoted_for_today = False

    if changed:
        db.commit()
    return tasks
