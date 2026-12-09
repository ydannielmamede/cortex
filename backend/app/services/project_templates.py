import json
from typing import Any

from fastapi import HTTPException
from sqlalchemy import func
from sqlalchemy.orm import Session, selectinload

from backend.app.models.models import (
    ProjectDirectory,
    ProjectTemplate,
    Subtask,
    Task,
    TaskPriority,
    TaskStatus,
)
from backend.app.schemas.schemas import (
    ProjectTemplateCreate,
    ProjectTemplateDirectoryIn,
    ProjectTemplateInstantiate,
    ProjectTemplateTaskIn,
)
from backend.app.services.task_ordering import append_task_to_column


def _parse_structure(raw: str | None) -> dict[str, Any]:
    if not raw:
        return {"directories": [], "tasks": []}
    try:
        parsed = json.loads(raw)
    except ValueError:
        return {"directories": [], "tasks": []}
    if not isinstance(parsed, dict):
        return {"directories": [], "tasks": []}
    directories = parsed.get("directories") if isinstance(parsed.get("directories"), list) else []
    tasks = parsed.get("tasks") if isinstance(parsed.get("tasks"), list) else []
    return {"directories": directories, "tasks": tasks}


def _serialize_template(template: ProjectTemplate) -> dict[str, Any]:
    structure = _parse_structure(template.structure_json)
    directories = structure["directories"]
    tasks = structure["tasks"]
    total_tasks = len(tasks) + sum(len(d.get("tasks", [])) for d in directories if isinstance(d, dict))
    return {
        "id": template.id,
        "name": template.name,
        "description": template.description,
        "project_color": template.project_color,
        "directories": directories,
        "tasks": tasks,
        "total_tasks": total_tasks,
        "created_at": template.created_at,
    }


def list_project_templates(db: Session) -> list[dict[str, Any]]:
    templates = db.query(ProjectTemplate).order_by(ProjectTemplate.created_at.desc(), ProjectTemplate.id.desc()).all()
    return [_serialize_template(item) for item in templates]


def _task_model_to_blueprint(task: Task) -> dict[str, Any]:
    return {
        "title": task.title,
        "description": task.description,
        "priority": task.priority.value if isinstance(task.priority, TaskPriority) else str(task.priority or "média"),
        "estimated_minutes": int(task.estimated_minutes or 0),
        "subtasks": [sub.title for sub in task.subtasks if sub.title and sub.title.strip()],
    }


def _task_in_to_blueprint(task: ProjectTemplateTaskIn) -> dict[str, Any]:
    return {
        "title": task.title,
        "description": task.description,
        "priority": task.priority.value,
        "estimated_minutes": int(task.estimated_minutes or 0),
        "subtasks": list(task.subtasks),
    }


def _directory_in_to_blueprint(directory: ProjectTemplateDirectoryIn) -> dict[str, Any]:
    return {
        "name": directory.name,
        "tasks": [_task_in_to_blueprint(task) for task in directory.tasks],
    }


def create_project_template(db: Session, payload: ProjectTemplateCreate) -> dict[str, Any]:
    existing = (
        db.query(ProjectTemplate)
        .filter(func.lower(ProjectTemplate.name) == payload.name.casefold())
        .first()
    )
    if existing is not None:
        raise HTTPException(409, "Já existe um template de projeto com esse nome")

    description = payload.description
    project_color = payload.project_color

    if payload.source_project_id is not None:
        source_project = (
            db.query(Task)
            .options(
                selectinload(Task.project_tasks).selectinload(Task.subtasks),
                selectinload(Task.directories).selectinload(ProjectDirectory.tasks).selectinload(Task.subtasks),
            )
            .filter(Task.id == payload.source_project_id, Task.is_project.is_(True))
            .one_or_none()
        )
        if source_project is None:
            raise HTTPException(404, "Projeto de origem não encontrado")
        if description is None:
            description = source_project.description
        if "project_color" not in payload.model_fields_set and source_project.project_color:
            project_color = source_project.project_color
        directories_data = [
            {
                "name": directory.name,
                "tasks": [_task_model_to_blueprint(t) for t in directory.tasks],
            }
            for directory in source_project.directories
        ]
        tasks_data = [_task_model_to_blueprint(t) for t in source_project.project_tasks]
    else:
        directories_data = [_directory_in_to_blueprint(d) for d in payload.directories]
        tasks_data = [_task_in_to_blueprint(t) for t in payload.tasks]

    if not directories_data and not tasks_data:
        raise HTTPException(422, "Adicione pelo menos uma tarefa ou tópico ao template")

    template = ProjectTemplate(
        name=payload.name,
        description=description,
        project_color=project_color,
        structure_json=json.dumps(
            {"directories": directories_data, "tasks": tasks_data},
            ensure_ascii=False,
        ),
    )
    db.add(template)
    db.commit()
    db.refresh(template)
    return _serialize_template(template)


def _create_blueprint_task(
    db: Session,
    item: dict[str, Any],
    *,
    parent_task_id: int | None = None,
    directory_id: int | None = None,
) -> None:
    raw_priority = str(item.get("priority") or TaskPriority.MEDIUM.value)
    try:
        priority = TaskPriority(raw_priority)
    except ValueError:
        priority = TaskPriority.MEDIUM

    title = str(item.get("title") or "").strip()
    if not title:
        return
    task = Task(
        title=title[:200],
        description=item.get("description") or None,
        is_project=False,
        is_reminder=False,
        priority=priority,
        due_at=None,
        estimated_minutes=max(0, min(10080, int(item.get("estimated_minutes") or 0))),
        status=TaskStatus.TODO,
        parent_task_id=parent_task_id,
        directory_id=directory_id,
    )
    db.add(task)
    db.flush()
    append_task_to_column(db, task)

    for raw_sub in item.get("subtasks") or []:
        clean_sub = str(raw_sub or "").strip()
        if clean_sub:
            db.add(Subtask(task_id=task.id, title=clean_sub[:200], completed=False))


def instantiate_project_template(
    db: Session,
    template_id: int,
    payload: ProjectTemplateInstantiate | None = None,
) -> int:
    template = db.get(ProjectTemplate, template_id)
    if template is None:
        raise HTTPException(404, "Template não encontrado")

    structure = _parse_structure(template.structure_json)
    project_title = (payload.title if payload and payload.title else template.name).strip()
    project_description = (
        payload.description if payload and payload.description is not None else template.description
    )
    project_color = (payload.project_color if payload and payload.project_color else template.project_color)

    project = Task(
        title=project_title,
        description=project_description,
        project_color=project_color,
        priority=TaskPriority.MEDIUM,
        status=TaskStatus.TODO,
        is_project=True,
        is_reminder=False,
        due_at=None,
    )
    db.add(project)
    db.flush()

    seen_dir_names: set[str] = set()
    for dir_item in structure["directories"]:
        if not isinstance(dir_item, dict):
            continue
        dir_name = str(dir_item.get("name") or "").strip()[:100]
        if not dir_name or dir_name.casefold() in seen_dir_names:
            continue
        seen_dir_names.add(dir_name.casefold())
        directory = ProjectDirectory(project_id=project.id, name=dir_name)
        db.add(directory)
        db.flush()
        for task_item in dir_item.get("tasks") or []:
            if isinstance(task_item, dict):
                _create_blueprint_task(db, task_item, directory_id=directory.id)

    for task_item in structure["tasks"]:
        if isinstance(task_item, dict):
            _create_blueprint_task(db, task_item, parent_task_id=project.id)

    db.commit()
    return project.id


def delete_project_template(db: Session, template_id: int) -> None:
    template = db.get(ProjectTemplate, template_id)
    if template is None:
        raise HTTPException(404, "Template não encontrado")
    db.delete(template)
    db.commit()
