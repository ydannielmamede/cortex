from datetime import date, timedelta

from fastapi import HTTPException
from sqlalchemy.orm import Session, selectinload

from backend.app.models.models import (
    ProjectDirectory,
    RoutineAppliedDay,
    RoutineBlock,
    RoutineDayNote,
    Task,
    TimeBlock,
)
from backend.app.schemas.routine import (
    RoutineApplyOut,
    RoutineBlockCreate,
    RoutineBlockOut,
    RoutineBlockUpdate,
    RoutineDayNoteOut,
    RoutineDayNoteUpdate,
    RoutineOverviewOut,
    RoutineSyncFutureOut,
)
from backend.app.schemas.time_blocks import MIN_BLOCK_DURATION_MINUTES, MINUTES_PER_DAY

DEFAULT_ROUTINE_HORIZON_DAYS = 14


def parse_weekdays(raw: str | None) -> list[int]:
    if not raw:
        return []
    days = []
    for token in raw.split(","):
        cleaned = token.strip()
        if cleaned.isdigit():
            day = int(cleaned)
            if 1 <= day <= 7:
                days.append(day)
    return sorted(set(days))


def format_weekdays(weekdays: list[int]) -> str:
    return ",".join(str(day) for day in sorted(set(weekdays)))


def _validate_range(start_minute: int, end_minute: int) -> None:
    if start_minute < 0 or start_minute >= MINUTES_PER_DAY:
        raise HTTPException(422, "Horário de início inválido")
    if end_minute <= start_minute or end_minute > MINUTES_PER_DAY:
        raise HTTPException(422, "O horário de término deve ser posterior ao início")
    if end_minute - start_minute < MIN_BLOCK_DURATION_MINUTES:
        raise HTTPException(422, f"A duração mínima de um bloco é de {MIN_BLOCK_DURATION_MINUTES} minutos")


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


def _serialize_routine_block(block: RoutineBlock) -> RoutineBlockOut:
    return RoutineBlockOut(
        id=block.id,
        title=block.title,
        weekdays=parse_weekdays(block.weekdays),
        start_minute=block.start_minute,
        end_minute=block.end_minute,
        duration_minutes=block.end_minute - block.start_minute,
        color=block.color,
        notes=block.notes,
        project_id=block.project_id,
        project_title=block.project.title if block.project else None,
        project_color=block.project.project_color if block.project else None,
        directory_id=block.directory_id,
        directory_name=block.directory.name if block.directory else None,
        is_active=block.is_active,
        created_at=block.created_at,
    )


def _load_routine_block(db: Session, block_id: int) -> RoutineBlock:
    block = (
        db.query(RoutineBlock)
        .options(selectinload(RoutineBlock.project), selectinload(RoutineBlock.directory))
        .filter(RoutineBlock.id == block_id)
        .first()
    )
    if not block:
        raise HTTPException(404, "Bloco de rotina não encontrado")
    return block


def list_routine_overview(db: Session) -> RoutineOverviewOut:
    blocks = (
        db.query(RoutineBlock)
        .options(selectinload(RoutineBlock.project), selectinload(RoutineBlock.directory))
        .order_by(RoutineBlock.start_minute.asc(), RoutineBlock.end_minute.asc(), RoutineBlock.id.asc())
        .all()
    )
    notes_by_weekday = {
        row.weekday: row.note
        for row in db.query(RoutineDayNote).all()
    }
    day_notes = [
        RoutineDayNoteOut(weekday=weekday, note=notes_by_weekday.get(weekday))
        for weekday in range(1, 8)
    ]
    return RoutineOverviewOut(
        blocks=[_serialize_routine_block(block) for block in blocks],
        day_notes=day_notes,
    )


def create_routine_block(db: Session, payload: RoutineBlockCreate) -> RoutineBlockOut:
    _validate_range(payload.start_minute, payload.end_minute)
    project_id, directory_id = _validate_project_and_directory(db, payload.project_id, payload.directory_id)
    block = RoutineBlock(
        title=payload.title,
        weekdays=format_weekdays(payload.weekdays),
        start_minute=payload.start_minute,
        end_minute=payload.end_minute,
        color=payload.color,
        notes=payload.notes,
        project_id=project_id,
        directory_id=directory_id,
        is_active=payload.is_active,
    )
    db.add(block)
    db.commit()
    return _serialize_routine_block(_load_routine_block(db, block.id))


def update_routine_block(db: Session, block_id: int, payload: RoutineBlockUpdate) -> RoutineBlockOut:
    block = db.get(RoutineBlock, block_id)
    if not block:
        raise HTTPException(404, "Bloco de rotina não encontrado")

    fields = payload.model_fields_set
    next_title = payload.title if "title" in fields and payload.title is not None else block.title
    next_weekdays = (
        format_weekdays(payload.weekdays)
        if "weekdays" in fields and payload.weekdays is not None
        else block.weekdays
    )
    next_start = (
        payload.start_minute
        if "start_minute" in fields and payload.start_minute is not None
        else block.start_minute
    )
    next_end = (
        payload.end_minute
        if "end_minute" in fields and payload.end_minute is not None
        else block.end_minute
    )
    next_color = payload.color if "color" in fields else block.color
    next_notes = payload.notes if "notes" in fields else block.notes
    next_project_id = payload.project_id if "project_id" in fields else block.project_id
    if "directory_id" in fields:
        next_directory_id = payload.directory_id
    elif "project_id" in fields and next_project_id != block.project_id:
        next_directory_id = None
    else:
        next_directory_id = block.directory_id
    next_active = (
        payload.is_active
        if "is_active" in fields and payload.is_active is not None
        else block.is_active
    )

    _validate_range(next_start, next_end)
    next_project_id, next_directory_id = _validate_project_and_directory(
        db, next_project_id, next_directory_id
    )
    block.title = next_title
    block.weekdays = next_weekdays
    block.start_minute = next_start
    block.end_minute = next_end
    block.color = next_color
    block.notes = next_notes
    block.project_id = next_project_id
    block.directory_id = next_directory_id
    block.is_active = next_active
    db.commit()
    return _serialize_routine_block(_load_routine_block(db, block.id))


def delete_routine_block(db: Session, block_id: int, remove_future_from: date | None = None) -> None:
    block = db.get(RoutineBlock, block_id)
    if not block:
        raise HTTPException(404, "Bloco de rotina não encontrado")
    if remove_future_from is not None:
        (
            db.query(TimeBlock)
            .filter(
                TimeBlock.routine_block_id == block_id,
                TimeBlock.block_date >= remove_future_from,
                TimeBlock.task_id.is_(None),
            )
            .delete(synchronize_session=False)
        )
    db.delete(block)
    db.commit()


def upsert_day_note(db: Session, weekday: int, payload: RoutineDayNoteUpdate) -> RoutineDayNoteOut:
    if weekday < 1 or weekday > 7:
        raise HTTPException(422, "Dia da semana inválido (use 1 a 7)")
    existing = db.get(RoutineDayNote, weekday)
    if payload.note is None:
        if existing is not None:
            db.delete(existing)
            db.commit()
        return RoutineDayNoteOut(weekday=weekday, note=None)

    if existing is None:
        existing = RoutineDayNote(weekday=weekday, note=payload.note)
        db.add(existing)
    else:
        existing.note = payload.note
    db.commit()
    return RoutineDayNoteOut(weekday=weekday, note=existing.note)


def _active_blocks_by_weekday(db: Session) -> dict[int, list[RoutineBlock]]:
    blocks = (
        db.query(RoutineBlock)
        .filter(RoutineBlock.is_active.is_(True))
        .order_by(RoutineBlock.start_minute.asc(), RoutineBlock.end_minute.asc(), RoutineBlock.id.asc())
        .all()
    )
    grouped: dict[int, list[RoutineBlock]] = {day: [] for day in range(1, 8)}
    for block in blocks:
        for weekday in parse_weekdays(block.weekdays):
            grouped[weekday].append(block)
    return grouped


def apply_routine_horizon(
    db: Session,
    start_date: date,
    horizon_days: int = DEFAULT_ROUTINE_HORIZON_DAYS,
    *,
    force: bool = False,
    commit: bool = True,
) -> RoutineApplyOut:
    blocks_by_weekday = _active_blocks_by_weekday(db)
    if not any(blocks_by_weekday.values()):
        return RoutineApplyOut(applied_dates=0, created_blocks=0)

    target_dates = [start_date + timedelta(days=offset) for offset in range(horizon_days + 1)]
    end_date = target_dates[-1]

    applied_dates_set = {
        row[0]
        for row in db.query(RoutineAppliedDay.applied_date)
        .filter(
            RoutineAppliedDay.applied_date >= start_date,
            RoutineAppliedDay.applied_date <= end_date,
        )
        .all()
    }

    existing_links = {
        (row[0], row[1])
        for row in db.query(TimeBlock.block_date, TimeBlock.routine_block_id)
        .filter(
            TimeBlock.block_date >= start_date,
            TimeBlock.block_date <= end_date,
            TimeBlock.routine_block_id.is_not(None),
        )
        .all()
    }

    applied_count = 0
    created_count = 0

    for current_date in target_dates:
        weekday_blocks = blocks_by_weekday.get(current_date.isoweekday(), [])
        if not weekday_blocks:
            continue
        if not force and current_date in applied_dates_set:
            continue

        day_created = 0
        for routine_block in weekday_blocks:
            if (current_date, routine_block.id) in existing_links:
                continue
            db.add(
                TimeBlock(
                    block_date=current_date,
                    start_minute=routine_block.start_minute,
                    end_minute=routine_block.end_minute,
                    routine_block_id=routine_block.id,
                    title=routine_block.title,
                    notes=routine_block.notes,
                )
            )
            existing_links.add((current_date, routine_block.id))
            day_created += 1

        if current_date not in applied_dates_set:
            db.add(RoutineAppliedDay(applied_date=current_date))
            applied_dates_set.add(current_date)
            applied_count += 1
        elif day_created > 0:
            applied_count += 1

        created_count += day_created

    if commit:
        db.commit()
    return RoutineApplyOut(applied_dates=applied_count, created_blocks=created_count)


def sync_future_routine_blocks(
    db: Session,
    from_date: date,
    horizon_days: int = DEFAULT_ROUTINE_HORIZON_DAYS,
    *,
    commit: bool = True,
) -> RoutineSyncFutureOut:
    """Synchronizes future routine-linked time blocks from `from_date` onward.

    Preserves past dates and preserves any block that was manually linked to a task.
    """
    end_date = from_date + timedelta(days=horizon_days)
    all_routine_blocks = {block.id: block for block in db.query(RoutineBlock).all()}
    routine_weekdays = {
        block_id: set(parse_weekdays(block.weekdays))
        for block_id, block in all_routine_blocks.items()
    }

    existing_future = (
        db.query(TimeBlock)
        .filter(
            TimeBlock.block_date >= from_date,
            TimeBlock.routine_block_id.is_not(None),
        )
        .all()
    )

    updated_count = 0
    removed_count = 0
    for block in existing_future:
        if block.task_id is not None:
            continue
        template = all_routine_blocks.get(block.routine_block_id)
        weekday = block.block_date.isoweekday()
        if template is None or not template.is_active or weekday not in routine_weekdays.get(template.id, set()):
            db.delete(block)
            removed_count += 1
            continue

        changed = (
            block.title != template.title
            or block.start_minute != template.start_minute
            or block.end_minute != template.end_minute
            or block.notes != template.notes
        )
        if changed:
            block.title = template.title
            block.start_minute = template.start_minute
            block.end_minute = template.end_minute
            block.notes = template.notes
            updated_count += 1

    db.flush()
    apply_result = apply_routine_horizon(
        db,
        from_date,
        horizon_days=horizon_days,
        force=True,
        commit=False,
    )
    if commit:
        db.commit()
    return RoutineSyncFutureOut(
        updated_blocks=updated_count,
        created_blocks=apply_result.created_blocks,
        removed_blocks=removed_count,
    )
