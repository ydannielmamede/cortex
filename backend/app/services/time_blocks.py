from datetime import date, datetime, timezone

from fastapi import HTTPException
from sqlalchemy.orm import Session, selectinload

from backend.app.models.models import ProjectDirectory, RoutineBlock, Task, TaskStatus, TimeBlock
from backend.app.schemas.time_blocks import (
    MIN_BLOCK_DURATION_MINUTES,
    MINUTES_PER_DAY,
    TimeBlockCreate,
    TimeBlockOut,
    TimeBlockTaskOut,
    TimeBlockUpdate,
)
from backend.app.services.eisenhower import attach_effective_quadrants
from backend.app.services.pomodoro import (
    calculate_time_block_pomodoro_plan,
    get_or_create_settings,
    get_time_block_focus_totals,
)


def _blocks_overlap(left: TimeBlock, right: TimeBlock) -> bool:
    return left.start_minute < right.end_minute and right.start_minute < left.end_minute


def _validate_time_range(start_minute: int, end_minute: int) -> None:
    if start_minute < 0 or start_minute >= MINUTES_PER_DAY:
        raise HTTPException(422, "Horário de início inválido")
    if end_minute <= start_minute or end_minute > MINUTES_PER_DAY:
        raise HTTPException(422, "O horário de término deve ser posterior ao início")
    if end_minute - start_minute < MIN_BLOCK_DURATION_MINUTES:
        raise HTTPException(422, f"A duração mínima de um bloco é de {MIN_BLOCK_DURATION_MINUTES} minutos")


def _load_and_validate_task(db: Session, task_id: int | None) -> Task | None:
    if task_id is None:
        return None
    task = (
        db.query(Task)
        .options(selectinload(Task.category))
        .filter(Task.id == task_id)
        .first()
    )
    if not task:
        raise HTTPException(404, "Tarefa não encontrada")
    if task.is_project:
        raise HTTPException(
            422,
            "Projetos não podem ser vinculados diretamente via task_id; use project_id ou vincule uma tarefa do projeto",
        )
    return task


def _validate_project_and_directory(
    db: Session,
    project_id: int | None,
    directory_id: int | None,
) -> tuple[int | None, int | None]:
    resolved_project_id = project_id
    if directory_id is not None:
        directory = db.get(ProjectDirectory, directory_id)
        if directory is None:
            raise HTTPException(404, "Seção do projeto não encontrada")
        if resolved_project_id is not None and resolved_project_id != directory.project_id:
            raise HTTPException(422, "A seção informada não pertence ao projeto selecionado")
        resolved_project_id = directory.project_id

    if resolved_project_id is not None:
        project = db.get(Task, resolved_project_id)
        if project is None:
            raise HTTPException(404, "Projeto não encontrado")
        if not project.is_project:
            raise HTTPException(422, "O item informado em project_id não é um projeto")

    return resolved_project_id, directory_id


def _resolve_project_map(db: Session, tasks: list[Task]) -> dict[int, Task]:
    directory_ids = {task.directory_id for task in tasks if task.directory_id is not None}
    directory_project_ids: dict[int, int] = {}
    if directory_ids:
        directories = (
            db.query(ProjectDirectory)
            .filter(ProjectDirectory.id.in_(directory_ids))
            .all()
        )
        directory_project_ids = {directory.id: directory.project_id for directory in directories}

    project_ids: set[int] = set()
    task_to_project_id: dict[int, int] = {}
    for task in tasks:
        project_id = (
            directory_project_ids.get(task.directory_id)
            if task.directory_id is not None
            else task.parent_task_id
        )
        if project_id is not None:
            project_ids.add(project_id)
            task_to_project_id[task.id] = project_id

    if not project_ids:
        return {}

    projects = db.query(Task).filter(Task.id.in_(project_ids)).all()
    projects_by_id = {project.id: project for project in projects}
    return {
        task_id: projects_by_id[project_id]
        for task_id, project_id in task_to_project_id.items()
        if project_id in projects_by_id
    }


def _serialize_blocks(db: Session, blocks: list[TimeBlock]) -> list[TimeBlockOut]:
    linked_tasks = [block.task for block in blocks if block.task is not None]
    if linked_tasks:
        attach_effective_quadrants(db, linked_tasks)
    project_map = _resolve_project_map(db, linked_tasks)
    pomodoro_settings = get_or_create_settings(db) if blocks else None
    block_focus_totals = get_time_block_focus_totals(db, [block.id for block in blocks]) if blocks else {}

    conflict_ids: set[int] = set()
    for index, current in enumerate(blocks):
        for other in blocks[index + 1:]:
            if current.block_date == other.block_date and _blocks_overlap(current, other):
                conflict_ids.add(current.id)
                conflict_ids.add(other.id)

    serialized: list[TimeBlockOut] = []
    for block in blocks:
        task_out = None
        if block.task is not None:
            task = block.task
            project = project_map.get(task.id)
            effective_quadrant = getattr(task, "effective_eisenhower_quadrant", None) or task.eisenhower_quadrant
            task_out = TimeBlockTaskOut(
                id=task.id,
                title=task.title,
                is_reminder=task.is_reminder,
                status=task.status,
                priority=task.priority,
                eisenhower_quadrant=task.eisenhower_quadrant,
                effective_eisenhower_quadrant=effective_quadrant,
                category_name=task.category.name if task.category else None,
                category_color=task.category.color if task.category else None,
                project_title=project.title if project else None,
                project_color=project.project_color if project else None,
            )

        routine_block = block.routine_block
        effective_project = block.project or (routine_block.project if routine_block else None)
        if block.project is not None:
            effective_directory = block.directory
        else:
            effective_directory = block.directory or (routine_block.directory if routine_block else None)

        display_title = (
            block.title
            or (block.task.title if block.task else None)
            or (effective_directory.name if effective_directory else None)
            or (effective_project.title if effective_project else None)
            or "Bloco sem título"
        )
        duration_minutes = block.end_minute - block.start_minute
        planned_cycles = (
            calculate_time_block_pomodoro_plan(duration_minutes, pomodoro_settings)[0]
            if pomodoro_settings is not None
            else 1
        )
        completed_cycles, focused_minutes = block_focus_totals.get(block.id, (0, 0))
        is_completed = (
            block.task.status == TaskStatus.DONE
            if block.task is not None
            else block.completed_at is not None
        )
        serialized.append(
            TimeBlockOut(
                id=block.id,
                block_date=block.block_date,
                start_minute=block.start_minute,
                end_minute=block.end_minute,
                duration_minutes=duration_minutes,
                task_id=block.task_id,
                project_id=block.project_id,
                directory_id=block.directory_id,
                routine_block_id=block.routine_block_id,
                routine_color=routine_block.color if routine_block else None,
                routine_project_id=effective_project.id if effective_project else None,
                routine_project_title=effective_project.title if effective_project else None,
                routine_project_color=effective_project.project_color if effective_project else None,
                routine_directory_id=effective_directory.id if effective_directory else None,
                routine_directory_name=effective_directory.name if effective_directory else None,
                title=block.title,
                display_title=display_title,
                notes=block.notes,
                is_completed=is_completed,
                completed_at=block.completed_at,
                has_conflict=block.id in conflict_ids,
                planned_pomodoro_cycles=planned_cycles,
                completed_pomodoro_cycles=completed_cycles,
                focused_minutes=focused_minutes,
                created_at=block.created_at,
                task=task_out,
            )
        )
    return serialized


def list_time_blocks_for_date(db: Session, target_date: date) -> list[TimeBlockOut]:
    blocks = (
        db.query(TimeBlock)
        .options(
            selectinload(TimeBlock.task).selectinload(Task.category),
            selectinload(TimeBlock.project),
            selectinload(TimeBlock.directory),
            selectinload(TimeBlock.routine_block).selectinload(RoutineBlock.project),
            selectinload(TimeBlock.routine_block).selectinload(RoutineBlock.directory),
        )
        .filter(TimeBlock.block_date == target_date)
        .order_by(TimeBlock.start_minute.asc(), TimeBlock.end_minute.asc(), TimeBlock.id.asc())
        .all()
    )
    return _serialize_blocks(db, blocks)


def create_time_block(db: Session, payload: TimeBlockCreate) -> TimeBlockOut:
    _validate_time_range(payload.start_minute, payload.end_minute)
    _load_and_validate_task(db, payload.task_id)
    project_id, directory_id = _validate_project_and_directory(db, payload.project_id, payload.directory_id)

    block = TimeBlock(
        block_date=payload.block_date,
        start_minute=payload.start_minute,
        end_minute=payload.end_minute,
        task_id=payload.task_id,
        project_id=project_id,
        directory_id=directory_id,
        title=payload.title,
        notes=payload.notes,
    )
    db.add(block)
    db.commit()
    db.refresh(block)

    day_blocks = list_time_blocks_for_date(db, block.block_date)
    return next(item for item in day_blocks if item.id == block.id)


def update_time_block(db: Session, block_id: int, payload: TimeBlockUpdate) -> TimeBlockOut:
    block = db.get(TimeBlock, block_id)
    if not block:
        raise HTTPException(404, "Bloco de tempo não encontrado")

    fields = payload.model_fields_set
    next_date = payload.block_date if "block_date" in fields and payload.block_date is not None else block.block_date
    next_start = payload.start_minute if "start_minute" in fields and payload.start_minute is not None else block.start_minute
    next_end = payload.end_minute if "end_minute" in fields and payload.end_minute is not None else block.end_minute
    next_task_id = payload.task_id if "task_id" in fields else block.task_id
    next_project_id = payload.project_id if "project_id" in fields else block.project_id
    if "directory_id" in fields:
        next_directory_id = payload.directory_id
    elif "project_id" in fields and next_project_id != block.project_id:
        next_directory_id = None
    else:
        next_directory_id = block.directory_id
    next_title = payload.title if "title" in fields else block.title
    next_notes = payload.notes if "notes" in fields else block.notes

    _validate_time_range(next_start, next_end)
    if "project_id" in fields or "directory_id" in fields:
        next_project_id, next_directory_id = _validate_project_and_directory(
            db, next_project_id, next_directory_id
        )
    if next_task_id is None and next_project_id is None and next_directory_id is None and not next_title:
        raise HTTPException(422, "Informe um título ou vincule uma tarefa ou projeto ao bloco")
    if "task_id" in fields:
        _load_and_validate_task(db, next_task_id)

    block.block_date = next_date
    block.start_minute = next_start
    block.end_minute = next_end
    block.task_id = next_task_id
    block.project_id = next_project_id
    block.directory_id = next_directory_id
    block.title = next_title
    block.notes = next_notes
    if "completed" in fields and payload.completed is not None:
        block.completed_at = datetime.now(timezone.utc) if payload.completed else None
    db.commit()

    day_blocks = list_time_blocks_for_date(db, block.block_date)
    return next(item for item in day_blocks if item.id == block.id)


def delete_time_block(db: Session, block_id: int) -> None:
    block = db.get(TimeBlock, block_id)
    if not block:
        raise HTTPException(404, "Bloco de tempo não encontrado")
    db.delete(block)
    db.commit()
