from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from backend.app.api.deps import require_auth
from backend.app.db.session import get_db
from backend.app.models.models import RecurrenceRule, Task, TaskOccurrence
from backend.app.schemas.recurrence import OccurrenceUpdate, RecurrenceRuleIn
from backend.app.services.recurrence import generate_occurrences

router = APIRouter(prefix="/recurrence", tags=["recurrence"])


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
    occurrences = db.query(TaskOccurrence).filter(
        TaskOccurrence.occurrence_date >= start_date,
        TaskOccurrence.occurrence_date <= end_date,
    ).order_by(TaskOccurrence.occurrence_date).all()
    result = []
    for occurrence in occurrences:
        rule = db.get(RecurrenceRule, occurrence.rule_id)
        task = db.get(Task, rule.task_id)
        result.append({
            "id": occurrence.id,
            "rule_id": occurrence.rule_id,
            "task_id": task.id,
            "title": occurrence.title_override or task.title,
            "occurrence_date": occurrence.occurrence_date.isoformat(),
            "completed": occurrence.completed,
            "status": occurrence.status_override or task.status.value,
        })
    return result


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
