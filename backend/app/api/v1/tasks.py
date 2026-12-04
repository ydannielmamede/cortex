from datetime import datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from backend.app.api.deps import require_auth
from backend.app.db.session import get_db
from backend.app.models.models import Category, ProjectDirectory, Subtask, Task, TaskPriority, TaskStatus
from backend.app.schemas.schemas import TaskCreate, TaskMove, TaskOut, TaskUpdate
from backend.app.services.project_completion import refresh_project_completion
from backend.app.services.task_scheduling import reschedule_overdue_high_priority_tasks
from backend.app.services.task_ordering import append_task_to_column, move_task

router = APIRouter(prefix="/tasks", tags=["tasks"])


@router.get("", response_model=list[TaskOut], dependencies=[Depends(require_auth)])
def list_tasks(db: Session = Depends(get_db)):
    reschedule_overdue_high_priority_tasks(db)
    return db.query(Task).order_by(Task.ordem.asc(), Task.id.asc()).all()


@router.post("", response_model=TaskOut, status_code=status.HTTP_201_CREATED, dependencies=[Depends(require_auth)])
def create_task(payload: TaskCreate, db: Session = Depends(get_db)):
    if not db.get(Category, payload.category_id):
        raise HTTPException(404, "Categoria não encontrada")
    task = Task(**payload.model_dump())
    db.add(task)
    db.flush()
    append_task_to_column(db, task)
    db.commit()
    db.refresh(task)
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
            payload.category_id,
        )
    except ValueError as error:
        raise HTTPException(404, str(error)) from error

    project_id = None
    if not task.is_project:
        project_id = task.parent_task_id
        if task.directory_id:
            directory = db.get(ProjectDirectory, task.directory_id)
            project_id = directory.project_id if directory else None
    if project_id:
        refresh_project_completion(db, project_id)
    db.commit()
    return {"ids": ordered_ids}


@router.get("/summary/day", dependencies=[Depends(require_auth)])
def summary_day(db: Session = Depends(get_db)):
    now = datetime.utcnow()
    today = now.date()
    tasks = db.query(Task).all()
    today_tasks = [task for task in tasks if task.due_at and task.due_at.date() == today]
    overdue = [task for task in tasks if task.status != TaskStatus.DONE and task.due_at and task.due_at.date() < today]
    upcoming = [task for task in tasks if task.status != TaskStatus.DONE and task.due_at and today < task.due_at.date()]
    high_priority = [task for task in tasks if task.status != TaskStatus.DONE and task.priority == TaskPriority.HIGH]
    return {
        "today": len(today_tasks),
        "overdue": len(overdue),
        "upcoming": len(upcoming),
        "high_priority": len(high_priority),
        "estimated_minutes_today": sum(task.estimated_minutes for task in today_tasks),
    }


@router.patch("/{task_id}", response_model=TaskOut, dependencies=[Depends(require_auth)])
def update_task(task_id: int, payload: TaskUpdate, db: Session = Depends(get_db)):
    task = db.get(Task, task_id)
    if not task:
        raise HTTPException(404, "Tarefa não encontrada")
    project_id = None
    previous_status = task.status
    if not task.is_project:
        project_id = task.parent_task_id
        if task.directory_id:
            directory = db.get(ProjectDirectory, task.directory_id)
            project_id = directory.project_id if directory else None
    changes = payload.model_dump(exclude_unset=True)
    if "category_name" in changes:
        if changes.get("category_id") is not None:
            raise HTTPException(422, "Escolha uma categoria existente ou informe uma nova, não ambas")
        category_name = changes.pop("category_name").strip()
        category_color = changes.pop("category_color", None)
        if not category_name or not category_color:
            raise HTTPException(422, "Informe o nome e a cor da nova categoria")
        category = db.query(Category).filter(Category.name == category_name).first()
        if not category:
            category = Category(name=category_name, color=category_color)
            db.add(category)
            db.flush()
        changes["category_id"] = category.id
    elif "category_color" in changes:
        raise HTTPException(422, "A cor só pode ser informada ao criar uma categoria")
    if "category_id" in changes and (changes["category_id"] is None or not db.get(Category, changes["category_id"])):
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

    if "due_at" in changes:
        task.auto_rescheduled_at = None
    for field, value in changes.items():
        setattr(task, field, value)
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
        task.completed_at = datetime.utcnow()
    elif task.status.value != "Concluído":
        task.completed_at = None
    if project_id:
        refresh_project_completion(db, project_id)
    db.commit()
    db.refresh(task)
    return task


@router.delete("/{task_id}", status_code=status.HTTP_204_NO_CONTENT, dependencies=[Depends(require_auth)])
def delete_task(task_id: int, db: Session = Depends(get_db)):
    task = db.get(Task, task_id)
    if not task:
        raise HTTPException(404, "Tarefa não encontrada")
    project_id = None
    if not task.is_project:
        project_id = task.parent_task_id
        if task.directory_id:
            directory = db.get(ProjectDirectory, task.directory_id)
            project_id = directory.project_id if directory else None
    db.delete(task)
    db.flush()
    if project_id:
        refresh_project_completion(db, project_id)
    db.commit()
