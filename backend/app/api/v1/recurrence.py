from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from backend.app.api.deps import require_auth
from backend.app.db.session import get_db
from backend.app.models.models import RecurrenceRule, Task, TaskOccurrence
from backend.app.schemas.recurrence import OccurrenceUpdate, RecurrenceRuleIn, RecurrenceRuleOut
from backend.app.services.recurrence import generate_occurrences

router = APIRouter(prefix="/recurrence", tags=["recurrence"])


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
    if not db.get(Task, task_id):
        raise HTTPException(404, "Tarefa não encontrada")
    rule = RecurrenceRule(
        task_id=task_id,
        kind=payload.kind,
        interval=payload.interval,
        weekdays=",".join(str(day) for day in payload.weekdays) if payload.weekdays else None,
        start_date=payload.start_date,
        end_date=payload.end_date,
    )
    db.add(rule)
    db.commit()
    db.refresh(rule)
    generate_occurrences(db, rule, datetime.now().date())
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

    occurrences = db.query(TaskOccurrence).filter(
        TaskOccurrence.occurrence_date >= start_date,
        TaskOccurrence.occurrence_date <= end_date,
    ).order_by(TaskOccurrence.occurrence_date).all()

    recurring_task_ids = {
        rule.task_id
        for rule in db.query(RecurrenceRule.task_id).all()
    }
    result = []
    tasks = db.query(Task).filter(Task.due_at.is_not(None)).all()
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

    for occurrence in occurrences:
        rule = db.get(RecurrenceRule, occurrence.rule_id)
        task = db.get(Task, rule.task_id)
        result.append({
            "id": f"occurrence-{occurrence.id}",
            "rule_id": occurrence.rule_id,
            "task_id": task.id,
            "title": occurrence.title_override or task.title,
            "occurrence_date": occurrence.occurrence_date.isoformat(),
            "time": occurrence.due_override.strftime("%H:%M") if occurrence.due_override else None,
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
    return {"id": occurrence.id, "completed": occurrence.completed}


@router.patch("/rules/{rule_id}", dependencies=[Depends(require_auth)])
def edit_rule(rule_id: int, payload: RecurrenceRuleIn, db: Session = Depends(get_db)):
    rule = db.get(RecurrenceRule, rule_id)
    if not rule:
        raise HTTPException(404, "Regra não encontrada")
    for field, value in payload.model_dump(exclude={"weekdays"}).items():
        setattr(rule, field, value)
    rule.weekdays = ",".join(str(day) for day in payload.weekdays) if payload.weekdays else None
    db.commit()
    today = datetime.now().date()
    future_incomplete = db.query(TaskOccurrence).filter(
        TaskOccurrence.rule_id == rule.id,
        TaskOccurrence.occurrence_date >= today,
        TaskOccurrence.completed.is_(False),
    ).all()
    for occurrence in future_incomplete:
        db.delete(occurrence)
    db.commit()
    generate_occurrences(db, rule, today)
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
