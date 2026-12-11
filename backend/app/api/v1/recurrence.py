import logging
from datetime import datetime, time, timedelta

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import and_, or_
from sqlalchemy.orm import Session

from backend.app.api.deps import require_auth
from backend.app.db.session import get_db
from backend.app.models.models import RecurrenceRule, Task, TaskOccurrence
from backend.app.schemas.recurrence import OccurrenceUpdate, RecurrenceRuleIn, RecurrenceRuleOut
from backend.app.services.recurrence import create_recurrence_rule, update_recurrence_rule
from backend.app.services.task_scheduling import local_now

router = APIRouter(prefix="/recurrence", tags=["recurrence"])
logger = logging.getLogger(__name__)


def recurrence_rule_out(rule: RecurrenceRule) -> RecurrenceRuleOut:
    return RecurrenceRuleOut(
        id=rule.id,
        task_id=rule.task_id,
        kind=rule.kind,
        interval=rule.interval,
        weekdays=[int(day) for day in (rule.weekdays or "").split(",") if day],
        start_date=rule.start_date,
        end_date=rule.end_date,
    )


@router.get(
    "/tasks/{task_id}/rules",
    response_model=RecurrenceRuleOut | None,
    dependencies=[Depends(require_auth)],
)
@router.get(
    "/tasks/{task_id}/rule",
    response_model=RecurrenceRuleOut | None,
    dependencies=[Depends(require_auth)],
)
def get_task_rule(task_id: int, db: Session = Depends(get_db)):
    if not db.get(Task, task_id):
        raise HTTPException(404, "Tarefa não encontrada")
    rule = (
        db.query(RecurrenceRule)
        .filter(RecurrenceRule.task_id == task_id)
        .order_by(RecurrenceRule.id.desc())
        .first()
    )
    return recurrence_rule_out(rule) if rule else None


@router.post("/tasks/{task_id}/rules", dependencies=[Depends(require_auth)])
def create_rule(task_id: int, payload: RecurrenceRuleIn, db: Session = Depends(get_db)):
    task = db.get(Task, task_id)
    if not task:
        raise HTTPException(404, "Tarefa não encontrada")
    if task.is_project or not task.is_reminder:
        raise HTTPException(422, "Apenas lembretes podem ter recorrência")
    task.eisenhower_quadrant = None
    task.effective_eisenhower_quadrant = None
    task.promoted_for_today = False
    task.q2_promote_days_before = None
    rule = create_recurrence_rule(db, task_id, payload, local_now().date())
    return {"id": rule.id, "task_id": task_id, "kind": rule.kind}


@router.get("/occurrences", dependencies=[Depends(require_auth)])
def list_occurrences(start: str, end: str, db: Session = Depends(get_db)):
    try:
        start_date = datetime.strptime(start, "%Y-%m-%d").date()
        end_date = datetime.strptime(end, "%Y-%m-%d").date()
    except ValueError:
        raise HTTPException(422, "Datas devem usar YYYY-MM-DD")
    if end_date < start_date:
        raise HTTPException(422, "A data final não pode ser anterior à data inicial")

    range_start = datetime.combine(start_date, time.min)
    range_end = datetime.combine(end_date + timedelta(days=1), time.min)
    occurrences = db.query(TaskOccurrence).filter(
        or_(
            and_(
                TaskOccurrence.due_override.is_(None),
                TaskOccurrence.occurrence_date >= start_date,
                TaskOccurrence.occurrence_date <= end_date,
            ),
            and_(
                TaskOccurrence.due_override.is_not(None),
                TaskOccurrence.due_override >= range_start,
                TaskOccurrence.due_override < range_end,
            ),
        )
    ).order_by(TaskOccurrence.occurrence_date).all()

    rules_by_id = {rule.id: rule for rule in db.query(RecurrenceRule).all()}
    recurring_task_ids = {rule.task_id for rule in rules_by_id.values()}

    result = []
    tasks = db.query(Task).filter(
        Task.is_project.is_(False),
        Task.is_reminder.is_(True),
        Task.due_at.is_not(None),
    ).all()
    for task in tasks:
        if task.id in recurring_task_ids or task.due_at.date() < start_date or task.due_at.date() > end_date:
            continue
        result.append({
            "id": f"task-{task.id}",
            "task_id": task.id,
            "title": task.title,
            "occurrence_date": task.due_at.date().isoformat(),
            "time": task.due_at.strftime("%H:%M") if task.due_at.hour or task.due_at.minute else None,
            "completed": task.status.value == "Concluído",
            "status": task.status.value,
        })

    occurrence_task_ids = {
        rules_by_id[occurrence.rule_id].task_id
        for occurrence in occurrences
        if occurrence.rule_id in rules_by_id
    }
    tasks_by_id = (
        {task.id: task for task in db.query(Task).filter(Task.id.in_(occurrence_task_ids)).all()}
        if occurrence_task_ids
        else {}
    )

    for occurrence in occurrences:
        rule = rules_by_id.get(occurrence.rule_id)
        if not rule:
            logger.warning(
                "Ignoring recurrence occurrence %s with missing rule %s",
                occurrence.id,
                occurrence.rule_id,
            )
            continue
        task = tasks_by_id.get(rule.task_id)
        if not task or task.is_project:
            logger.warning(
                "Ignoring recurrence occurrence %s with missing task %s",
                occurrence.id,
                rule.task_id,
            )
            continue
        effective_due = occurrence.due_override or task.due_at
        result.append({
            "id": f"occurrence-{occurrence.id}",
            "rule_id": occurrence.rule_id,
            "task_id": task.id,
            "title": occurrence.title_override or task.title,
            "occurrence_date": (occurrence.due_override.date() if occurrence.due_override else occurrence.occurrence_date).isoformat(),
            "time": effective_due.strftime("%H:%M") if effective_due and (effective_due.hour or effective_due.minute) else None,
            "completed": occurrence.completed,
            "status": occurrence.status_override or task.status.value,
        })
    return sorted(result, key=lambda item: (item["occurrence_date"], item["time"] or "", item["title"].casefold()))


@router.patch("/occurrences/{occurrence_id}", dependencies=[Depends(require_auth)])
def update_occurrence(occurrence_id: int, payload: OccurrenceUpdate, db: Session = Depends(get_db)):
    occurrence = db.get(TaskOccurrence, occurrence_id)
    if not occurrence:
        raise HTTPException(404, "Ocorrência não encontrada")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(occurrence, field, value)
    db.commit()
    db.refresh(occurrence)
    return {
        "id": occurrence.id,
        "completed": occurrence.completed,
        "occurrence_date": (occurrence.due_override.date() if occurrence.due_override else occurrence.occurrence_date).isoformat(),
        "time": occurrence.due_override.strftime("%H:%M") if occurrence.due_override and (occurrence.due_override.hour or occurrence.due_override.minute) else None,
    }


@router.patch("/rules/{rule_id}", dependencies=[Depends(require_auth)])
def edit_rule(rule_id: int, payload: RecurrenceRuleIn, db: Session = Depends(get_db)):
    rule = db.get(RecurrenceRule, rule_id)
    if not rule:
        raise HTTPException(404, "Regra não encontrada")
    update_recurrence_rule(db, rule, payload, local_now().date())
    return {"id": rule.id, "task_id": rule.task_id, "kind": rule.kind}


@router.delete(
    "/rules/{rule_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[Depends(require_auth)],
)
def delete_rule(rule_id: int, db: Session = Depends(get_db)):
    rule = db.get(RecurrenceRule, rule_id)
    if not rule:
        raise HTTPException(404, "Regra não encontrada")
    db.query(TaskOccurrence).filter(TaskOccurrence.rule_id == rule.id).delete(synchronize_session=False)
    db.delete(rule)
    db.commit()
