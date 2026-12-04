from datetime import datetime

from sqlalchemy.orm import Session

from backend.app.models.models import Category, Task, TaskStatus

ORDER_STEP = 1000.0
MIN_ORDER_GAP = 0.0001


def calculate_position(
    before_order: float | None,
    after_order: float | None,
    last_order: float | None = None,
) -> float:
    if before_order is not None and after_order is not None:
        return (before_order + after_order) / 2
    if before_order is not None:
        return before_order + ORDER_STEP
    if after_order is not None:
        return after_order - ORDER_STEP
    return last_order + ORDER_STEP if last_order is not None else ORDER_STEP


def task_column(db: Session, status: TaskStatus) -> list[Task]:
    return (
        db.query(Task)
        .filter(Task.status == status)
        .order_by(Task.ordem.asc(), Task.id.asc())
        .all()
    )


def append_task_to_column(db: Session, task: Task) -> None:
    last_task = (
        db.query(Task)
        .filter(Task.status == task.status, Task.id != task.id)
        .order_by(Task.ordem.desc(), Task.id.desc())
        .first()
    )
    task.ordem = last_task.ordem + ORDER_STEP if last_task else ORDER_STEP


def _column_neighbors(
    column: list[Task],
    task_id: int,
    antes_id: int | None,
    depois_id: int | None,
    category_id: int | None,
) -> tuple[Task | None, Task | None]:
    eligible = {
        task.id: task
        for task in column
        if task.id != task_id and (category_id is None or task.category_id == category_id)
    }
    return eligible.get(antes_id), eligible.get(depois_id)


def _recover_missing_neighbor(
    column: list[Task],
    task_id: int,
    before: Task | None,
    after: Task | None,
    antes_id: int | None,
    depois_id: int | None,
    category_id: int | None,
) -> tuple[Task | None, Task | None]:
    eligible = [
        candidate
        for candidate in column
        if candidate.id != task_id
        and (category_id is None or candidate.category_id == category_id)
    ]
    if before and not after and depois_id is not None:
        after = next((candidate for candidate in eligible if candidate.ordem > before.ordem), None)
    elif after and not before and antes_id is not None:
        before = next(
            (candidate for candidate in reversed(eligible) if candidate.ordem < after.ordem),
            None,
        )
    return before, after


def _renumber_column(column: list[Task], task_id: int) -> None:
    order = 0.0
    for candidate in column:
        if candidate.id == task_id:
            continue
        order += ORDER_STEP
        candidate.ordem = order


def move_task(
    db: Session,
    task: Task,
    status: TaskStatus,
    antes_id: int | None,
    depois_id: int | None,
    category_id: int | None = None,
) -> list[int]:
    if category_id is not None and not db.get(Category, category_id):
        raise ValueError("Categoria não encontrada")

    previous_status = task.status
    task.status = status
    if category_id is not None:
        task.category_id = category_id
    if status == TaskStatus.DONE:
        if previous_status != TaskStatus.DONE:
            task.completed_at = datetime.utcnow()
    else:
        task.completed_at = None

    db.flush()
    column = task_column(db, status)
    before, after = _column_neighbors(column, task.id, antes_id, depois_id, category_id)
    before, after = _recover_missing_neighbor(
        column,
        task.id,
        before,
        after,
        antes_id,
        depois_id,
        category_id,
    )

    if before and after and before.ordem >= after.ordem:
        before = None
        after = None

    if before and after:
        if after.ordem - before.ordem < MIN_ORDER_GAP:
            _renumber_column(column, task.id)
            db.flush()
            column = task_column(db, status)
            before, after = _column_neighbors(column, task.id, antes_id, depois_id, category_id)
            before, after = _recover_missing_neighbor(
                column,
                task.id,
                before,
                after,
                antes_id,
                depois_id,
                category_id,
            )
        task.ordem = calculate_position(before.ordem, after.ordem)
    elif before:
        task.ordem = calculate_position(before.ordem, None)
    elif after:
        task.ordem = calculate_position(None, after.ordem)
    else:
        last_task = next((candidate for candidate in reversed(column) if candidate.id != task.id), None)
        task.ordem = calculate_position(None, None, last_task.ordem if last_task else None)

    db.flush()
    return [candidate.id for candidate in task_column(db, status)]
