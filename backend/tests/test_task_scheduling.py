from datetime import datetime
from uuid import uuid4
from zoneinfo import ZoneInfo

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from backend.app.db.session import Base
from backend.app.models.models import Category, Task, TaskPriority, TaskStatus
from backend.app.services.task_scheduling import reschedule_overdue_high_priority_tasks

test_engine = create_engine(
    "sqlite://",
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)
Base.metadata.create_all(bind=test_engine)
SessionLocal = sessionmaker(bind=test_engine, autoflush=False, autocommit=False)


def test_overdue_high_priority_task_moves_to_tomorrow_once():
    db = SessionLocal()
    category = Category(name=f"Agenda {uuid4()}", color="#64748B")
    db.add(category)
    db.flush()
    task = Task(
        title="Urgente atrasada",
        category_id=category.id,
        priority=TaskPriority.HIGH,
        status=TaskStatus.TODO,
        due_at=datetime(2026, 12, 2, 10, 0, tzinfo=ZoneInfo("America/Belem")),
    )
    db.add(task)
    db.commit()
    db.refresh(task)

    try:
        now = datetime(2026, 12, 2, 11, 0, tzinfo=ZoneInfo("America/Belem"))
        assert reschedule_overdue_high_priority_tasks(db, now) == 1
        db.refresh(task)
        assert task.due_at.date().isoformat() == "2026-12-03"
        assert task.due_at.hour == 10
        assert task.auto_rescheduled_at is not None

        assert reschedule_overdue_high_priority_tasks(db, now) == 0
        db.refresh(task)
        assert task.due_at.date().isoformat() == "2026-12-03"

        next_day = datetime(2026, 12, 3, 11, 0, tzinfo=ZoneInfo("America/Belem"))
        assert reschedule_overdue_high_priority_tasks(db, next_day) == 1
        db.refresh(task)
        assert task.due_at.date().isoformat() == "2026-12-04"
    finally:
        db.delete(task)
        db.delete(category)
        db.commit()
        db.close()


def test_non_high_or_future_tasks_are_not_rescheduled():
    db = SessionLocal()
    category = Category(name=f"Agenda {uuid4()}", color="#64748B")
    db.add(category)
    db.flush()
    now = datetime(2026, 12, 2, 11, 0, tzinfo=ZoneInfo("America/Belem"))
    medium = Task(
        title="Prioridade média atrasada",
        category_id=category.id,
        priority=TaskPriority.MEDIUM,
        status=TaskStatus.TODO,
        due_at=datetime(2026, 12, 2, 9, 0, tzinfo=ZoneInfo("America/Belem")),
    )
    future = Task(
        title="Prioridade alta futura",
        category_id=category.id,
        priority=TaskPriority.HIGH,
        status=TaskStatus.TODO,
        due_at=datetime(2026, 12, 2, 12, 0, tzinfo=ZoneInfo("America/Belem")),
    )
    db.add_all([medium, future])
    db.commit()
    db.refresh(medium)
    db.refresh(future)

    try:
        assert reschedule_overdue_high_priority_tasks(db, now) == 0
        assert medium.due_at.date().isoformat() == "2026-12-02"
        assert future.due_at.date().isoformat() == "2026-12-02"
        assert medium.auto_rescheduled_at is None
        assert future.auto_rescheduled_at is None
    finally:
        db.delete(medium)
        db.delete(future)
        db.delete(category)
        db.commit()
        db.close()


def test_all_day_high_priority_task_is_not_rescheduled_on_same_day():
    db = SessionLocal()
    category = Category(name=f"DiaTodo {uuid4()}", color="#64748B")
    db.add(category)
    db.flush()
    task = Task(
        title="Lembrete dia todo alta",
        category_id=category.id,
        priority=TaskPriority.HIGH,
        status=TaskStatus.TODO,
        due_at=datetime(2026, 12, 2, 0, 0, tzinfo=ZoneInfo("America/Belem")),
    )
    db.add(task)
    db.commit()
    db.refresh(task)

    try:
        same_day_night = datetime(2026, 12, 2, 23, 59, tzinfo=ZoneInfo("America/Belem"))
        assert reschedule_overdue_high_priority_tasks(db, same_day_night) == 0
        db.refresh(task)
        assert task.due_at.date().isoformat() == "2026-12-02"
        assert task.auto_rescheduled_at is None

        next_day_morning = datetime(2026, 12, 3, 8, 0, tzinfo=ZoneInfo("America/Belem"))
        assert reschedule_overdue_high_priority_tasks(db, next_day_morning) == 1
        db.refresh(task)
        assert task.due_at.date().isoformat() == "2026-12-04"
        assert task.due_at.hour == 0
        assert task.due_at.minute == 0
    finally:
        db.delete(task)
        db.delete(category)
        db.commit()
        db.close()
