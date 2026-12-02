from datetime import date, datetime, timedelta

from sqlalchemy import and_
from sqlalchemy.orm import Session

from backend.app.models.models import RecurrenceRule, TaskOccurrence


def recurrence_dates(rule: RecurrenceRule, start: date, end: date) -> list[date]:
    if rule.end_date:
        end = min(end, rule.end_date)
    start = max(start, rule.start_date)
    if start > end:
        return []

    result: list[date] = []
    current = start
    weekdays = {int(value) for value in (rule.weekdays or "").split(",") if value.strip()} if rule.weekdays else set()

    while current <= end:
        include = False
        if rule.kind == "daily":
            include = (current - rule.start_date).days >= 0
        elif rule.kind == "weekdays":
            include = current.isoweekday() in weekdays
        elif rule.kind == "weekly":
            include = (current - rule.start_date).days % (7 * max(rule.interval, 1)) == 0
        elif rule.kind == "every_n_days":
            include = (current - rule.start_date).days % max(rule.interval, 1) == 0
        elif rule.kind == "monthly":
            include = current.day == rule.start_date.day
        if include:
            result.append(current)
        current += timedelta(days=1)
    return result


def generate_occurrences(db: Session, rule: RecurrenceRule, today: date, horizon_days: int = 60) -> int:
    end = today + timedelta(days=horizon_days)
    created = 0
    for occurrence_date in recurrence_dates(rule, today, end):
        existing = db.query(TaskOccurrence).filter(
            and_(TaskOccurrence.rule_id == rule.id, TaskOccurrence.occurrence_date == occurrence_date)
        ).first()
        if existing:
            continue
        db.add(TaskOccurrence(rule_id=rule.id, occurrence_date=occurrence_date))
        created += 1
    db.commit()
    return created


def generate_all_occurrences(db: Session, today: date, horizon_days: int = 60) -> int:
    total = 0
    for rule in db.query(RecurrenceRule).all():
        total += generate_occurrences(db, rule, today, horizon_days)
    return total
