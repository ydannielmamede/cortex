from datetime import date, timedelta

from sqlalchemy.orm import Session

from backend.app.models.models import RecurrenceRule, TaskOccurrence
from backend.app.schemas.recurrence import RecurrenceRuleIn


def recurrence_dates(rule: RecurrenceRule, start: date, end: date) -> list[date]:
    if rule.end_date:
        end = min(end, rule.end_date)
    start = max(start, rule.start_date)
    if start > end:
        return []

    result: list[date] = []
    current = start
    weekdays = {int(value) for value in (rule.weekdays or "").split(",") if value.strip()} if rule.weekdays else set()
    interval = max(rule.interval, 1)

    while current <= end:
        include = False
        if rule.kind == "daily":
            include = (current - rule.start_date).days % interval == 0
        elif rule.kind == "weekdays":
            include = current.isoweekday() in weekdays
        elif rule.kind == "weekly":
            if weekdays:
                start_week = rule.start_date - timedelta(days=rule.start_date.weekday())
                current_week = current - timedelta(days=current.weekday())
                week_index = (current_week - start_week).days // 7
                include = week_index % interval == 0 and current.isoweekday() in weekdays
            else:
                include = (current - rule.start_date).days % (7 * interval) == 0
        elif rule.kind == "every_n_days":
            include = (current - rule.start_date).days % interval == 0
        elif rule.kind == "monthly":
            month_index = (current.year - rule.start_date.year) * 12 + current.month - rule.start_date.month
            include = month_index % interval == 0 and current.day == rule.start_date.day
        if include:
            result.append(current)
        current += timedelta(days=1)
    return result


def generate_occurrences(
    db: Session,
    rule: RecurrenceRule,
    today: date,
    horizon_days: int = 60,
    commit: bool = True,
) -> int:
    end = today + timedelta(days=horizon_days)
    target_dates = recurrence_dates(rule, today, end)
    if not target_dates:
        return 0

    existing_dates = {
        row[0]
        for row in db.query(TaskOccurrence.occurrence_date)
        .filter(
            TaskOccurrence.rule_id == rule.id,
            TaskOccurrence.occurrence_date >= target_dates[0],
            TaskOccurrence.occurrence_date <= target_dates[-1],
        )
        .all()
    }
    created = 0
    for occurrence_date in target_dates:
        if occurrence_date in existing_dates:
            continue
        db.add(TaskOccurrence(rule_id=rule.id, occurrence_date=occurrence_date))
        created += 1
    if commit:
        db.commit()
    return created


def create_recurrence_rule(
    db: Session,
    task_id: int,
    payload: RecurrenceRuleIn,
    today: date,
    commit: bool = True,
) -> RecurrenceRule:
    rule = RecurrenceRule(
        task_id=task_id,
        kind=payload.kind,
        interval=payload.interval,
        weekdays=",".join(str(day) for day in payload.weekdays) if payload.weekdays else None,
        start_date=payload.start_date,
        end_date=payload.end_date,
    )
    db.add(rule)
    db.flush()
    generate_occurrences(db, rule, today, commit=False)
    if commit:
        db.commit()
        db.refresh(rule)
    return rule


def update_recurrence_rule(
    db: Session,
    rule: RecurrenceRule,
    payload: RecurrenceRuleIn,
    today: date,
    commit: bool = True,
) -> RecurrenceRule:
    for field, value in payload.model_dump(exclude={"weekdays"}).items():
        setattr(rule, field, value)
    rule.weekdays = ",".join(str(day) for day in payload.weekdays) if payload.weekdays else None

    db.query(TaskOccurrence).filter(
        TaskOccurrence.rule_id == rule.id,
        TaskOccurrence.occurrence_date >= today,
        TaskOccurrence.completed.is_(False),
    ).delete(synchronize_session=False)
    db.flush()
    generate_occurrences(db, rule, today, commit=False)
    if commit:
        db.commit()
        db.refresh(rule)
    return rule


def generate_all_occurrences(db: Session, today: date, horizon_days: int = 60) -> int:
    total = 0
    for rule in db.query(RecurrenceRule).all():
        total += generate_occurrences(db, rule, today, horizon_days)
    return total
