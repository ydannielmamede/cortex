import logging

from sqlalchemy.orm import Session, selectinload

from backend.app.models.models import (
    Category,
    EisenhowerQuadrant,
    ProjectDirectory,
    Subtask,
    Task,
    TaskPriority,
    TaskStatus,
    TimeBlock,
)
from backend.app.schemas.capture import CapturePreviewOut
from backend.app.schemas.recurrence import RecurrenceRuleIn
from backend.app.schemas.time_blocks import TimeBlockCreate
from backend.app.services.capture_dates import parse_time_to_minutes
from backend.app.services.eisenhower import priority_for_quadrant
from backend.app.services.project_completion import refresh_project_completion
from backend.app.services.project_matcher import (
    match_directory_name,
    match_project_name,
    match_structure_name,
    pick_category_color,
)
from backend.app.services.recurrence import create_recurrence_rule
from backend.app.services.task_ordering import append_task_to_column
from backend.app.services.task_scheduling import local_now, utc_now

logger = logging.getLogger(__name__)


def _description_for(preview) -> str | None:
    description = preview.description or ""
    invalid_expression = preview.invalid_date.expression if preview.invalid_date else ""
    if invalid_expression and invalid_expression.casefold() not in description.casefold():
        warning = f"Data informada pela IA (inválida): {invalid_expression}"
        description = f"{description}\n\n{warning}".strip()
    return description or None


def _fail_result(result: dict, error: Exception, context: str) -> None:
    logger.error(
        "Capture confirmation failed for %s: %s",
        context,
        error,
        exc_info=(type(error), error, error.__traceback__),
    )
    result["error"] = "Não foi possível salvar este item. Tente novamente."


def confirm_capture_preview(db: Session, payload: CapturePreviewOut) -> dict:
    projects = {
        project.title.casefold(): project
        for project in db.query(Task)
        .options(selectinload(Task.directories))
        .filter(Task.is_project.is_(True), Task.is_archived.is_(False))
        .all()
    }
    task_results = [{"index": index, "saved": False, "error": None} for index in range(len(payload.tasks))]
    directory_results = [{"index": index, "saved": False, "error": None} for index in range(len(payload.directories))]
    time_block_results = [{"index": index, "saved": False, "error": None} for index in range(len(payload.time_blocks))]
    linked_project_ids: set[int] = set()
    created_tasks_by_title: dict[str, Task] = {}
    saved = 0

    def get_category(name: str | None, color: str | None = None) -> Category | None:
        if not name or name.strip().casefold() in {"", "sem categoria", "nenhuma"}:
            return None
        clean_name = name.strip()
        category = db.query(Category).filter(Category.name.ilike(clean_name)).first()
        if not category:
            category = Category(name=clean_name, color=color or pick_category_color(clean_name))
            db.add(category)
            db.flush()
        return category

    def find_project(raw_name: str | None) -> Task | None:
        if not raw_name or not raw_name.strip():
            return None
        direct = projects.get(raw_name.strip().casefold())
        if direct:
            return direct
        canonical_names = [proj.title for proj in projects.values()]
        matched = match_project_name(raw_name, canonical_names)
        return projects.get(matched.casefold()) if matched else None

    for index, preview in enumerate(payload.tasks):
        if not preview.is_project:
            continue
        try:
            with db.begin_nested():
                project = Task(
                    title=preview.title,
                    description=_description_for(preview),
                    project_color=preview.project_color or "#6366f1",
                    is_project=True,
                    is_reminder=False,
                    priority=TaskPriority(preview.priority),
                    due_at=None,
                    estimated_minutes=0,
                    status=TaskStatus(preview.status),
                    completed_at=utc_now() if preview.status == "Concluído" else None,
                )
                db.add(project)
                db.flush()
                append_task_to_column(db, project)
            projects[project.title.casefold()] = project
            task_results[index]["saved"] = True
            task_results[index]["id"] = project.id
            saved += 1
        except Exception as error:
            _fail_result(task_results[index], error, f"project index={index}")

    directory_map: dict[tuple[int, str], ProjectDirectory] = {}
    for index, directory_preview in enumerate(payload.directories):
        try:
            project = find_project(directory_preview.project_name)
            if not project:
                raise ValueError(f"Projeto não encontrado: {directory_preview.project_name}")
            name = directory_preview.name.strip()
            if not name:
                raise ValueError("O diretório precisa ter um nome")
            matched_existing_dir = match_directory_name(
                name, [item.name for item in project.directories]
            )
            canonical_dir_name = matched_existing_dir or name
            key = (project.id, canonical_dir_name.casefold())
            directory = directory_map.get(key) or next(
                (item for item in project.directories if item.name.casefold() == key[1]),
                None,
            )
            if not directory:
                with db.begin_nested():
                    directory = ProjectDirectory(project_id=project.id, name=canonical_dir_name)
                    db.add(directory)
                    db.flush()
                project.directories.append(directory)
            directory_map[key] = directory
            directory_results[index]["saved"] = True
        except Exception as error:
            _fail_result(directory_results[index], error, f"directory index={index}")

    now_local = local_now()
    today_start = now_local.replace(hour=0, minute=0, second=0, microsecond=0)
    today_date = now_local.date()

    for index, preview in enumerate(payload.tasks):
        if preview.is_project:
            continue
        try:
            project = find_project(preview.project_name)
            if preview.project_name and not project:
                raise ValueError(f"Projeto não encontrado: {preview.project_name}")
            directory = None
            canonical_dir_name = None
            if preview.directory_name:
                if not project:
                    raise ValueError("Uma tarefa em diretório precisa estar vinculada a um projeto")
                directory_name = preview.directory_name.strip()
                if not directory_name:
                    raise ValueError("O diretório precisa ter um nome")
                known_dir_names = [item.name for item in project.directories] + [
                    item.name for (proj_id, _), item in directory_map.items() if proj_id == project.id
                ]
                matched_dir = match_directory_name(directory_name, known_dir_names)
                canonical_dir_name = matched_dir or directory_name
                directory_key = (project.id, canonical_dir_name.casefold())
                directory = directory_map.get(directory_key)
                if not directory:
                    directory = next(
                        (item for item in project.directories if item.name.casefold() == directory_key[1]),
                        None,
                    )

            with db.begin_nested():
                is_reminder = project is None
                category = get_category(preview.category, preview.category_color) if is_reminder else None
                if canonical_dir_name and not directory:
                    directory = ProjectDirectory(project_id=project.id, name=canonical_dir_name)
                    db.add(directory)
                    db.flush()
                    created_directory = directory
                else:
                    created_directory = None
                effective_due_at = preview.due_at
                if is_reminder and effective_due_at is None:
                    effective_due_at = today_start
                resolved_quadrant = (
                    EisenhowerQuadrant(preview.eisenhower_quadrant)
                    if preview.eisenhower_quadrant and preview.recurrence is None
                    else None
                )
                effective_priority = priority_for_quadrant(resolved_quadrant) or TaskPriority(preview.priority)
                effective_q2_promote = (
                    preview.q2_promote_days_before
                    if resolved_quadrant == EisenhowerQuadrant.Q2
                    else None
                )
                task = Task(
                    title=preview.title,
                    description=_description_for(preview),
                    category_id=category.id if category else None,
                    is_project=False,
                    is_reminder=is_reminder,
                    priority=effective_priority,
                    eisenhower_quadrant=resolved_quadrant,
                    q2_promote_days_before=effective_q2_promote,
                    due_at=effective_due_at,
                    estimated_minutes=preview.estimated_minutes,
                    status=TaskStatus(preview.status),
                    completed_at=utc_now() if preview.status == "Concluído" else None,
                    parent_task_id=project.id if project and not directory else None,
                    directory_id=directory.id if directory else None,
                )
                db.add(task)
                db.flush()
                append_task_to_column(db, task)
                for subtask in preview.subtasks:
                    db.add(Subtask(task_id=task.id, title=subtask.title, completed=subtask.completed))
                if preview.recurrence and is_reminder:
                    recurrence = preview.recurrence
                    start_date = recurrence.start_date or (effective_due_at.date() if effective_due_at else None)
                    if not start_date:
                        raise ValueError("A repetição precisa ter uma data de início.")
                    recurrence_payload = RecurrenceRuleIn(
                        kind=recurrence.frequency,
                        interval=recurrence.interval,
                        weekdays=recurrence.weekdays,
                        start_date=start_date,
                        end_date=recurrence.end_date,
                    )
                    create_recurrence_rule(db, task.id, recurrence_payload, today_date, commit=False)
                if project:
                    linked_project_ids.add(project.id)
            if project and created_directory:
                project.directories.append(created_directory)
                directory_map[(project.id, canonical_dir_name.casefold())] = created_directory
            created_tasks_by_title[task.title.casefold()] = task
            task_results[index]["saved"] = True
            task_results[index]["id"] = task.id
            saved += 1
        except Exception as error:
            _fail_result(task_results[index], error, f"task index={index}")

    if payload.time_blocks:
        existing_linkable_tasks = (
            db.query(Task)
            .filter(Task.is_project.is_(False), Task.is_archived.is_(False))
            .all()
        )
        existing_tasks_by_id = {item.id: item for item in existing_linkable_tasks}
        existing_tasks_by_title = {item.title.casefold(): item for item in existing_linkable_tasks}

        def resolve_block_task_id(block_preview) -> int | None:
            if block_preview.task_id is not None:
                matched = existing_tasks_by_id.get(block_preview.task_id)
                if matched:
                    return matched.id
                raise ValueError(f"Tarefa vinculada não encontrada: {block_preview.task_id}")
            if not block_preview.task_title:
                return None
            clean_title = block_preview.task_title.strip()
            if not clean_title:
                return None
            created_match = created_tasks_by_title.get(clean_title.casefold())
            if created_match:
                return created_match.id
            created_fuzzy = match_structure_name(
                clean_title,
                [item.title for item in created_tasks_by_title.values()],
            )
            if created_fuzzy:
                return created_tasks_by_title[created_fuzzy.casefold()].id
            existing_match = existing_tasks_by_title.get(clean_title.casefold())
            if existing_match:
                return existing_match.id
            existing_fuzzy = match_structure_name(
                clean_title,
                [item.title for item in existing_linkable_tasks],
            )
            if existing_fuzzy:
                return existing_tasks_by_title[existing_fuzzy.casefold()].id
            return None

        for index, block_preview in enumerate(payload.time_blocks):
            try:
                block_date = block_preview.block_date or today_date
                start_minute = (
                    block_preview.start_minute
                    if block_preview.start_minute is not None
                    else parse_time_to_minutes(block_preview.start_time)
                )
                end_minute = (
                    block_preview.end_minute
                    if block_preview.end_minute is not None
                    else parse_time_to_minutes(block_preview.end_time, allow_midnight_end=True)
                )
                if start_minute is None or end_minute is None:
                    raise ValueError("Informe um horário de início e fim válidos para o bloco")
                resolved_task_id = resolve_block_task_id(block_preview)
                resolved_title = (
                    block_preview.title
                    or (None if resolved_task_id is not None else block_preview.task_title)
                )
                validated = TimeBlockCreate(
                    block_date=block_date,
                    start_minute=start_minute,
                    end_minute=end_minute,
                    task_id=resolved_task_id,
                    title=resolved_title,
                    notes=block_preview.notes,
                )
                with db.begin_nested():
                    block = TimeBlock(
                        block_date=validated.block_date,
                        start_minute=validated.start_minute,
                        end_minute=validated.end_minute,
                        task_id=validated.task_id,
                        title=validated.title,
                        notes=validated.notes,
                    )
                    db.add(block)
                    db.flush()
                time_block_results[index]["saved"] = True
                time_block_results[index]["id"] = block.id
                saved += 1
            except Exception as error:
                _fail_result(time_block_results[index], error, f"time_block index={index}")

    for project_id in linked_project_ids:
        refresh_project_completion(db, project_id)
    db.commit()
    return {
        "saved": saved,
        "tasks": task_results,
        "directories": directory_results,
        "time_blocks": time_block_results,
    }
