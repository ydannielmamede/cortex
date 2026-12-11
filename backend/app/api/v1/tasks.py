from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session, selectinload

from backend.app.api.deps import require_auth
from backend.app.db.session import get_db
from backend.app.models.models import Category, EisenhowerQuadrant, ProjectDirectory, RecurrenceRule, Subtask, Task, TaskStatus
from backend.app.schemas.schemas import (
    DailyShutdownApplyBlocksIn,
    DailyShutdownPreviewOut,
    DaySummaryOut,
    EstimateCalibrationOut,
    TaskCreate,
    TaskMove,
    TaskOut,
    TaskUpdate,
)
from backend.app.schemas.time_blocks import TimeBlockOut
from backend.app.services.analytics import build_estimate_calibration
from backend.app.services.daily_shutdown import apply_shutdown_blocks, build_daily_shutdown_preview
from backend.app.services.eisenhower import (
    MANUAL_Q2_PROMOTION,
    attach_effective_quadrants,
    priority_for_quadrant,
    promote_due_q2_tasks,
)
from backend.app.services.pomodoro import attach_task_focus_stats
from backend.app.services.project_completion import refresh_project_completion
from backend.app.services.task_ordering import append_task_to_column, move_task
from backend.app.services.task_scheduling import (
    build_day_summary,
    local_now,
    reschedule_overdue_high_priority_tasks,
    utc_now,
)

router = APIRouter(prefix="/tasks", tags=["tasks"])


def _resolve_project_id(db: Session, task: Task) -> int | None:
    if task.is_project:
        return None
    if task.directory_id:
        directory = db.get(ProjectDirectory, task.directory_id)
        return directory.project_id if directory else None
    return task.parent_task_id


def _resolve_or_create_category(
    db: Session,
    category_id: int | None,
    category_name: str | None,
    category_color: str | None,
) -> int | None:
    if category_name is not None:
        if category_id is not None:
            raise HTTPException(422, "Escolha uma categoria existente ou informe uma nova, não ambas")
        clean_name = category_name.strip()
        if not clean_name or not category_color:
            raise HTTPException(422, "Informe o nome e a cor da nova categoria")
        category = db.query(Category).filter(func.lower(Category.name) == clean_name.lower()).first()
        if not category:
            category = Category(name=clean_name, color=category_color)
            db.add(category)
            db.flush()
        return category.id
    if category_color is not None:
        raise HTTPException(422, "A cor só pode ser informada ao criar uma categoria")
    if category_id is not None and not db.get(Category, category_id):
        raise HTTPException(404, "Categoria não encontrada")
    return category_id


@router.get("", response_model=list[TaskOut], dependencies=[Depends(require_auth)])
def list_tasks(db: Session = Depends(get_db)):
    reschedule_overdue_high_priority_tasks(db)
    promote_due_q2_tasks(db)
    tasks = (
        db.query(Task)
        .options(selectinload(Task.category), selectinload(Task.subtasks))
        .order_by(Task.ordem.asc(), Task.id.asc())
        .all()
    )
    attach_effective_quadrants(db, tasks)
    return attach_task_focus_stats(db, tasks)


@router.post("", response_model=TaskOut, status_code=status.HTTP_201_CREATED, dependencies=[Depends(require_auth)])
def create_task(payload: TaskCreate, db: Session = Depends(get_db)):
    parent_task_id = payload.parent_task_id
    directory_id = payload.directory_id
    linked_project_id: int | None = None

    if directory_id is not None:
        directory = db.get(ProjectDirectory, directory_id)
        if not directory:
            raise HTTPException(404, "Diretório não encontrado")
        if parent_task_id is not None and parent_task_id != directory.project_id:
            raise HTTPException(422, "O diretório informado pertence a outro projeto")
        parent_task_id = None
        linked_project_id = directory.project_id
        is_reminder = False
    elif parent_task_id is not None:
        project = db.get(Task, parent_task_id)
        if not project or not project.is_project:
            raise HTTPException(404, "Projeto não encontrado")
        linked_project_id = project.id
        is_reminder = False
    else:
        if not payload.is_reminder:
            raise HTTPException(422, "Toda tarefa precisa pertencer a um projeto")
        is_reminder = True

    has_category_data = any(
        value is not None
        for value in (payload.category_id, payload.category_name, payload.category_color)
    )
    if linked_project_id and has_category_data:
        raise HTTPException(422, "Tarefas de projeto não aceitam categorias")
    resolved_category_id = _resolve_or_create_category(
        db,
        payload.category_id,
        payload.category_name,
        payload.category_color,
    ) if is_reminder else None

    effective_due_at = payload.due_at
    if is_reminder and effective_due_at is None:
        effective_due_at = local_now().replace(hour=0, minute=0, second=0, microsecond=0)

    effective_priority = priority_for_quadrant(payload.eisenhower_quadrant) or payload.priority
    task = Task(
        title=payload.title,
        description=payload.description,
        category_id=resolved_category_id,
        is_project=False,
        is_reminder=is_reminder,
        parent_task_id=parent_task_id,
        directory_id=directory_id,
        priority=effective_priority,
        eisenhower_quadrant=payload.eisenhower_quadrant,
        q2_promote_days_before=payload.q2_promote_days_before,
        due_at=effective_due_at,
        estimated_minutes=payload.estimated_minutes,
        status=payload.status,
        completed_at=utc_now() if payload.status == TaskStatus.DONE else None,
    )
    db.add(task)
    db.flush()
    append_task_to_column(db, task)
    if linked_project_id:
        refresh_project_completion(db, linked_project_id)
    db.commit()
    db.refresh(task)
    attach_effective_quadrants(db, [task])
    attach_task_focus_stats(db, [task])
    return task


@router.patch("/{task_id}/mover", dependencies=[Depends(require_auth)])
def move_task_endpoint(task_id: int, payload: TaskMove, db: Session = Depends(get_db)):
    task = db.get(Task, task_id)
    if not task:
        raise HTTPException(404, "Tarefa não encontrada")
    try:
        ordered_ids = move_task(
            db,
            task,
            payload.status,
            payload.antes_id,
            payload.depois_id,
        )
    except ValueError as error:
        raise HTTPException(404, str(error)) from error

    project_id = _resolve_project_id(db, task)
    if project_id:
        refresh_project_completion(db, project_id)
    db.commit()
    return {"ids": ordered_ids}


@router.get("/summary/day", response_model=DaySummaryOut, dependencies=[Depends(require_auth)])
def summary_day(db: Session = Depends(get_db)):
    return build_day_summary(db)


@router.get("/calibration", response_model=EstimateCalibrationOut, dependencies=[Depends(require_auth)])
def read_estimate_calibration(db: Session = Depends(get_db)):
    return build_estimate_calibration(db)


@router.get("/shutdown/preview", response_model=DailyShutdownPreviewOut, dependencies=[Depends(require_auth)])
def read_daily_shutdown_preview(db: Session = Depends(get_db)):
    return build_daily_shutdown_preview(db)


@router.post(
    "/shutdown/blocks",
    response_model=list[TimeBlockOut],
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_auth)],
)
def create_daily_shutdown_blocks(payload: DailyShutdownApplyBlocksIn, db: Session = Depends(get_db)):
    return apply_shutdown_blocks(db, payload)


@router.patch("/{task_id}", response_model=TaskOut, dependencies=[Depends(require_auth)])
def update_task(task_id: int, payload: TaskUpdate, db: Session = Depends(get_db)):
    task = db.get(Task, task_id)
    if not task:
        raise HTTPException(404, "Tarefa não encontrada")
    previous_project_id = _resolve_project_id(db, task)
    previous_status = task.status
    changes = payload.model_dump(exclude_unset=True)

    if changes.get("eisenhower_quadrant") is not None:
        recurring_rule = db.query(RecurrenceRule).filter(RecurrenceRule.task_id == task_id).first()
        if recurring_rule:
            raise HTTPException(422, "Lembretes recorrentes não usam a Matriz de Eisenhower")

    if "project_color" in changes and not task.is_project:
        raise HTTPException(422, "A cor só pode ser alterada em projetos")
    if task.is_project and changes.get("due_at") is not None:
        raise HTTPException(422, "Projetos não podem ter prazo")
    if task.is_project and changes.get("eisenhower_quadrant") is not None:
        raise HTTPException(422, "Projetos não usam quadrante da Matriz de Eisenhower")
    if task.is_project and changes.get("q2_promote_days_before") is not None:
        raise HTTPException(422, "Projetos não usam promoção da Matriz de Eisenhower")
    target_directory_id = changes.get("directory_id", task.directory_id)
    target_parent_task_id = changes.get("parent_task_id", task.parent_task_id)
    if changes.get("is_reminder") is True and "parent_task_id" not in changes and "directory_id" not in changes:
        target_directory_id = None
        target_parent_task_id = None
    will_be_project_task = not task.is_project and (
        target_directory_id is not None or target_parent_task_id is not None
    )
    has_category_data = any(
        changes.get(field) is not None
        for field in ("category_id", "category_name", "category_color")
    )
    if (task.is_project or will_be_project_task) and has_category_data:
        raise HTTPException(422, "Projetos e tarefas de projeto não aceitam categorias")
    if task.is_project or will_be_project_task:
        changes["category_id"] = None
        changes.pop("category_name", None)
        changes.pop("category_color", None)

    if "category_name" in changes:
        category_name = changes.pop("category_name")
        category_color = changes.pop("category_color", None)
        changes["category_id"] = _resolve_or_create_category(
            db,
            changes.get("category_id"),
            category_name,
            category_color,
        )
    elif "category_color" in changes:
        raise HTTPException(422, "A cor só pode ser informada ao criar uma categoria")
    elif "category_id" in changes and changes["category_id"] is not None:
        if not db.get(Category, changes["category_id"]):
            raise HTTPException(404, "Categoria não encontrada")

    sync_subtasks = "subtasks" in changes
    changes.pop("subtasks", None)
    if sync_subtasks:
        if payload.subtasks is None:
            raise HTTPException(422, "A lista de subtarefas não pode ser nula")
        subtasks = [subtask.model_dump() for subtask in payload.subtasks]
        supplied_ids = [subtask["id"] for subtask in subtasks if subtask["id"] is not None]
        if len(supplied_ids) != len(set(supplied_ids)):
            raise HTTPException(422, "IDs de subtarefas duplicados")
        existing_subtasks = {subtask.id: subtask for subtask in task.subtasks}
        if any(subtask_id not in existing_subtasks for subtask_id in supplied_ids):
            raise HTTPException(422, "Uma ou mais subtarefas não pertencem a esta tarefa")

    if not task.is_project:
        if "directory_id" in changes and changes["directory_id"] is not None:
            directory = db.get(ProjectDirectory, changes["directory_id"])
            if not directory:
                raise HTTPException(404, "Diretório não encontrado")
            changes["parent_task_id"] = None
            changes["is_reminder"] = False
        elif "parent_task_id" in changes and changes["parent_task_id"] is not None:
            project = db.get(Task, changes["parent_task_id"])
            if not project or not project.is_project:
                raise HTTPException(404, "Projeto não encontrado")
            if "directory_id" not in changes:
                changes["directory_id"] = None
            changes["is_reminder"] = False
        elif changes.get("is_reminder") is True:
            changes["parent_task_id"] = None
            changes["directory_id"] = None

    if "due_at" in changes:
        task.auto_rescheduled_at = None
        task.auto_promoted_at = None
    if (
        not task.is_project
        and "eisenhower_quadrant" in changes
        and changes["eisenhower_quadrant"] != task.eisenhower_quadrant
    ):
        if (
            task.auto_promoted_at is not None
            and changes["eisenhower_quadrant"] == EisenhowerQuadrant.Q2
            and "q2_promote_days_before" not in changes
        ):
            changes["q2_promote_days_before"] = MANUAL_Q2_PROMOTION
        task.auto_promoted_at = None
        mapped_priority = priority_for_quadrant(changes["eisenhower_quadrant"])
        if mapped_priority is not None:
            changes["priority"] = mapped_priority
    for field, value in changes.items():
        setattr(task, field, value)

    structural_change = any(
        key in changes for key in ("is_reminder", "parent_task_id", "directory_id", "due_at")
    )
    if not task.is_project:
        new_project_id = _resolve_project_id(db, task)
        if new_project_id:
            task.is_reminder = False
            task.category_id = None
        elif structural_change:
            if not task.is_reminder:
                raise HTTPException(422, "Toda tarefa precisa pertencer a um projeto")
            if task.due_at is None:
                raise HTTPException(422, "Um lembrete precisa ter data definida")
    else:
        new_project_id = None

    if task.status != previous_status and not task.is_project:
        db.flush()
        append_task_to_column(db, task)
    if sync_subtasks:
        retained_ids = set(supplied_ids)
        for subtask_id, subtask in existing_subtasks.items():
            if subtask_id not in retained_ids:
                db.delete(subtask)
        for subtask_data in subtasks:
            subtask_id = subtask_data.pop("id")
            if subtask_id is None:
                db.add(Subtask(task_id=task.id, **subtask_data))
            else:
                subtask = existing_subtasks[subtask_id]
                subtask.title = subtask_data["title"]
                subtask.completed = subtask_data["completed"]
    if task.status.value == "Concluído" and task.completed_at is None:
        task.completed_at = utc_now()
    elif task.status.value != "Concluído":
        task.completed_at = None

    db.flush()
    for pid in {previous_project_id, new_project_id}:
        if pid:
            refresh_project_completion(db, pid)
    db.commit()
    db.refresh(task)
    attach_effective_quadrants(db, [task])
    attach_task_focus_stats(db, [task])
    return task


@router.delete("/{task_id}", status_code=status.HTTP_204_NO_CONTENT, dependencies=[Depends(require_auth)])
def delete_task(task_id: int, db: Session = Depends(get_db)):
    task = db.get(Task, task_id)
    if not task:
        raise HTTPException(404, "Tarefa não encontrada")
    project_id = _resolve_project_id(db, task)
    db.delete(task)
    db.flush()
    if project_id:
        refresh_project_completion(db, project_id)
    db.commit()
