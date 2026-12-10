"""Serviço central de resumo, backup consistente e limpeza em lote de dados do Cortex.

Compartilhado pela API REST (/api/v1/maintenance) e pelo script CLI (scripts/clear_data.py).
Preserva sempre configurações de integrações, ajustes do Pomodoro e templates de projeto.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from pathlib import Path
import sqlite3

from sqlalchemy import delete, func, select, update
from sqlalchemy.engine.url import make_url
from sqlalchemy.orm import Session

from backend.app.models.models import (
    Category,
    PomodoroSession,
    ProjectDirectory,
    RecurrenceRule,
    RoutineAppliedDay,
    RoutineBlock,
    Subtask,
    Task,
    TaskOccurrence,
    TelegramNotificationLog,
    TimeBlock,
)

CONFIRM_PHRASE = "LIMPAR"


@dataclass(frozen=True)
class DataCleanupScope:
    reminders: bool = True
    tasks: bool = True
    time_blocks: bool = True
    projects: bool = False
    categories: bool = False
    pomodoro_sessions: bool = False

    def normalized(self) -> "DataCleanupScope":
        # Tarefas só existem dentro de projetos; apagar projetos implica apagar tarefas vinculadas.
        effective_tasks = self.tasks or self.projects
        return DataCleanupScope(
            reminders=self.reminders,
            tasks=effective_tasks,
            time_blocks=self.time_blocks,
            projects=self.projects,
            categories=self.categories,
            pomodoro_sessions=self.pomodoro_sessions,
        )

    def has_any_selected(self) -> bool:
        return any(
            (
                self.reminders,
                self.tasks,
                self.time_blocks,
                self.projects,
                self.categories,
                self.pomodoro_sessions,
            )
        )


@dataclass(frozen=True)
class DataCounts:
    reminders: int
    tasks: int
    projects: int
    directories: int
    subtasks: int
    recurrence_rules: int
    task_occurrences: int
    time_blocks: int
    categories: int
    pomodoro_sessions: int

    def as_dict(self) -> dict[str, int]:
        return {
            "reminders": self.reminders,
            "tasks": self.tasks,
            "projects": self.projects,
            "directories": self.directories,
            "subtasks": self.subtasks,
            "recurrence_rules": self.recurrence_rules,
            "task_occurrences": self.task_occurrences,
            "time_blocks": self.time_blocks,
            "categories": self.categories,
            "pomodoro_sessions": self.pomodoro_sessions,
        }


def _count(db: Session, statement) -> int:
    return int(db.execute(statement).scalar_one() or 0)


def get_data_summary(db: Session) -> DataCounts:
    return DataCounts(
        reminders=_count(
            db,
            select(func.count(Task.id)).where(Task.is_reminder.is_(True)),
        ),
        tasks=_count(
            db,
            select(func.count(Task.id)).where(
                Task.is_project.is_(False),
                Task.is_reminder.is_(False),
            ),
        ),
        projects=_count(
            db,
            select(func.count(Task.id)).where(Task.is_project.is_(True)),
        ),
        directories=_count(db, select(func.count(ProjectDirectory.id))),
        subtasks=_count(db, select(func.count(Subtask.id))),
        recurrence_rules=_count(db, select(func.count(RecurrenceRule.id))),
        task_occurrences=_count(db, select(func.count(TaskOccurrence.id))),
        time_blocks=_count(db, select(func.count(TimeBlock.id))),
        categories=_count(db, select(func.count(Category.id))),
        pomodoro_sessions=_count(db, select(func.count(PomodoroSession.id))),
    )


def _select_task_ids_to_delete(db: Session, scope: DataCleanupScope) -> tuple[list[int], list[int], list[int]]:
    reminder_ids: list[int] = []
    project_task_ids: list[int] = []
    project_ids: list[int] = []

    if scope.reminders:
        reminder_ids = list(
            db.execute(select(Task.id).where(Task.is_reminder.is_(True))).scalars().all()
        )
    if scope.tasks:
        project_task_ids = list(
            db.execute(
                select(Task.id).where(
                    Task.is_project.is_(False),
                    Task.is_reminder.is_(False),
                )
            )
            .scalars()
            .all()
        )
    if scope.projects:
        project_ids = list(
            db.execute(select(Task.id).where(Task.is_project.is_(True))).scalars().all()
        )
    return reminder_ids, project_task_ids, project_ids


def clear_cortex_data(db: Session, scope: DataCleanupScope) -> DataCounts:
    effective = scope.normalized()
    if not effective.has_any_selected():
        raise ValueError("Selecione pelo menos um tipo de dado para apagar.")

    reminder_ids, project_task_ids, project_ids = _select_task_ids_to_delete(db, effective)
    target_task_ids = [*reminder_ids, *project_task_ids, *project_ids]

    deleted_time_blocks = 0
    deleted_occurrences = 0
    deleted_rules = 0
    deleted_subtasks = 0
    deleted_directories = 0
    deleted_categories = 0
    deleted_pomodoro_sessions = 0

    try:
        if effective.pomodoro_sessions:
            deleted_pomodoro_sessions = int(
                db.execute(delete(PomodoroSession)).rowcount or 0
            )
        else:
            if target_task_ids:
                db.execute(
                    update(PomodoroSession)
                    .where(PomodoroSession.task_id.in_(target_task_ids))
                    .values(task_id=None)
                )
            if project_ids:
                db.execute(
                    update(PomodoroSession)
                    .where(PomodoroSession.project_id.in_(project_ids))
                    .values(project_id=None)
                )

        if effective.time_blocks:
            if not effective.pomodoro_sessions:
                db.execute(update(PomodoroSession).values(time_block_id=None))
            deleted_time_blocks = int(db.execute(delete(TimeBlock)).rowcount or 0)
            db.execute(delete(RoutineAppliedDay))
            db.execute(
                delete(TelegramNotificationLog).where(
                    TelegramNotificationLog.kind == "time_block_alert"
                )
            )
        elif target_task_ids:
            linked_block_ids = list(
                db.execute(
                    select(TimeBlock.id).where(TimeBlock.task_id.in_(target_task_ids))
                )
                .scalars()
                .all()
            )
            if linked_block_ids:
                if not effective.pomodoro_sessions:
                    db.execute(
                        update(PomodoroSession)
                        .where(PomodoroSession.time_block_id.in_(linked_block_ids))
                        .values(time_block_id=None)
                    )
                deleted_time_blocks = int(
                    db.execute(
                        delete(TimeBlock).where(TimeBlock.id.in_(linked_block_ids))
                    ).rowcount
                    or 0
                )

        if target_task_ids:
            rule_ids = list(
                db.execute(
                    select(RecurrenceRule.id).where(RecurrenceRule.task_id.in_(target_task_ids))
                )
                .scalars()
                .all()
            )
            if rule_ids:
                deleted_occurrences = int(
                    db.execute(
                        delete(TaskOccurrence).where(TaskOccurrence.rule_id.in_(rule_ids))
                    ).rowcount
                    or 0
                )
                deleted_rules = int(
                    db.execute(
                        delete(RecurrenceRule).where(RecurrenceRule.id.in_(rule_ids))
                    ).rowcount
                    or 0
                )

            deleted_subtasks = int(
                db.execute(
                    delete(Subtask).where(Subtask.task_id.in_(target_task_ids))
                ).rowcount
                or 0
            )

            non_project_ids = [*reminder_ids, *project_task_ids]
            if non_project_ids:
                db.execute(delete(Task).where(Task.id.in_(non_project_ids)))

            if project_ids:
                db.execute(
                    update(RoutineBlock)
                    .where(RoutineBlock.project_id.in_(project_ids))
                    .values(project_id=None, directory_id=None)
                )
                db.execute(
                    update(TimeBlock)
                    .where(TimeBlock.project_id.in_(project_ids))
                    .values(project_id=None, directory_id=None)
                )
                deleted_directories = int(
                    db.execute(
                        delete(ProjectDirectory).where(ProjectDirectory.project_id.in_(project_ids))
                    ).rowcount
                    or 0
                )
                db.execute(delete(Task).where(Task.id.in_(project_ids)))

            db.execute(
                delete(TelegramNotificationLog).where(
                    TelegramNotificationLog.kind.notin_(("morning_summary", "time_block_alert"))
                )
            )

        if effective.categories:
            db.execute(update(Task).values(category_id=None))
            deleted_categories = int(db.execute(delete(Category)).rowcount or 0)

        db.commit()
    except Exception:
        db.rollback()
        raise

    return DataCounts(
        reminders=len(reminder_ids),
        tasks=len(project_task_ids),
        projects=len(project_ids),
        directories=deleted_directories,
        subtasks=deleted_subtasks,
        recurrence_rules=deleted_rules,
        task_occurrences=deleted_occurrences,
        time_blocks=deleted_time_blocks,
        categories=deleted_categories,
        pomodoro_sessions=deleted_pomodoro_sessions,
    )


def resolve_sqlite_database_path(database_url: str) -> Path | None:
    url = make_url(database_url)
    if not url.drivername.startswith("sqlite"):
        return None
    if not url.database or url.database == ":memory:":
        return None
    return Path(url.database)


def default_backup_dir(database_path: Path) -> Path:
    docker_backup_dir = Path("/backups")
    if docker_backup_dir.is_dir():
        return docker_backup_dir
    return database_path.parent / "backups"


def create_sqlite_backup(database_url: str, backup_dir: Path | None = None) -> Path | None:
    db_path = resolve_sqlite_database_path(database_url)
    if db_path is None or not db_path.exists():
        return None

    target_dir = backup_dir or default_backup_dir(db_path)
    target_dir.mkdir(parents=True, exist_ok=True)
    destination = target_dir / f"cortex-before-clear-{datetime.now():%Y-%m-%d-%H%M%S}.db"

    source_connection = sqlite3.connect(db_path, timeout=5.0)
    destination_connection = sqlite3.connect(destination)
    try:
        source_connection.backup(destination_connection)
    finally:
        destination_connection.close()
        source_connection.close()
    return destination
