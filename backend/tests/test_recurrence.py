from datetime import date

from backend.app.db.session import Base, SessionLocal, engine
from backend.app.models.models import RecurrenceRule, Task
from backend.app.services.recurrence import recurrence_dates, generate_occurrences

Base.metadata.create_all(bind=engine)


def test_daily_generation():
    rule = RecurrenceRule(kind="daily", interval=1, weekdays=None, start_date=date(2026, 12, 2))
    assert recurrence_dates(rule, date(2026, 12, 2), date(2026, 12, 5)) == [
        date(2026, 12, 2), date(2026, 12, 3), date(2026, 12, 4), date(2026, 12, 5)
    ]


def test_weekday_generation():
    rule = RecurrenceRule(kind="weekdays", interval=1, weekdays="1,3,5", start_date=date(2026, 12, 1))
    dates = recurrence_dates(rule, date(2026, 12, 1), date(2026, 12, 7))
    assert dates == [date(2026, 12, 2), date(2026, 12, 4), date(2026, 12, 7)]


def test_every_n_days_generation():
    rule = RecurrenceRule(kind="every_n_days", interval=3, weekdays=None, start_date=date(2026, 12, 1))
    dates = recurrence_dates(rule, date(2026, 12, 1), date(2026, 12, 10))
    assert dates == [date(2026, 12, 1), date(2026, 12, 4), date(2026, 12, 7), date(2026, 12, 10)]


def test_monthly_generation():
    rule = RecurrenceRule(kind="monthly", interval=1, weekdays=None, start_date=date(2026, 12, 15))
    dates = recurrence_dates(rule, date(2026, 12, 15), date(2027, 2, 15))
    assert dates == [date(2026, 12, 15), date(2027, 1, 15), date(2027, 2, 15)]


def test_generation_is_idempotent():
    db = SessionLocal()
    try:
        task = Task(title="Recorrência teste idempotência", is_reminder=True)
        db.add(task)
        db.flush()
        rule = RecurrenceRule(task_id=task.id, kind="daily", interval=1, weekdays=None, start_date=date(2026, 12, 1))
        db.add(rule)
        db.commit()
        db.refresh(rule)
        first = generate_occurrences(db, rule, date(2026, 12, 1), 2)
        second = generate_occurrences(db, rule, date(2026, 12, 1), 2)
        assert first == 3
        assert second == 0
        db.rollback()
    finally:
        db.close()
