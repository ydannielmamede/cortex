from datetime import date, datetime, timezone
from enum import Enum

from sqlalchemy import Boolean, CheckConstraint, Date, DateTime, Enum as SQLEnum, Float, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from backend.app.db.session import Base


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


class TaskStatus(str, Enum):
    TODO = "A fazer"
    IN_PROGRESS = "Em andamento"
    DONE = "Concluído"


class TaskPriority(str, Enum):
    LOW = "baixa"
    MEDIUM = "média"
    HIGH = "alta"


class EisenhowerQuadrant(str, Enum):
    Q1 = "Q1"
    Q2 = "Q2"
    Q3 = "Q3"
    Q4 = "Q4"


class PomodoroPhase(str, Enum):
    FOCUS = "focus"
    SHORT_BREAK = "short_break"
    LONG_BREAK = "long_break"


class PomodoroSessionStatus(str, Enum):
    RUNNING = "running"
    PAUSED = "paused"
    COMPLETED = "completed"
    CANCELLED = "cancelled"


class Category(Base):
    __tablename__ = "categories"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(100), unique=True, nullable=False)
    color: Mapped[str] = mapped_column(String(7), nullable=False)
    tasks: Mapped[list["Task"]] = relationship(back_populates="category")


class Task(Base):
    __tablename__ = "tasks"
    __table_args__ = (UniqueConstraint("category_id", "title", name="uq_category_task_title"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    category_id: Mapped[int | None] = mapped_column(ForeignKey("categories.id", ondelete="SET NULL"), nullable=True)
    category: Mapped[Category | None] = relationship(back_populates="tasks")
    project_color: Mapped[str | None] = mapped_column(String(7), nullable=True)
    is_project: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_reminder: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_archived: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    parent_task_id: Mapped[int | None] = mapped_column(ForeignKey("tasks.id", ondelete="SET NULL"), nullable=True)
    directory_id: Mapped[int | None] = mapped_column(ForeignKey("project_directories.id", ondelete="SET NULL"), nullable=True)
    parent_project: Mapped["Task | None"] = relationship(
        remote_side="Task.id",
        back_populates="project_tasks",
        foreign_keys=[parent_task_id],
    )
    project_tasks: Mapped[list["Task"]] = relationship(
        back_populates="parent_project",
        foreign_keys=[parent_task_id],
    )
    directory: Mapped["ProjectDirectory | None"] = relationship(
        back_populates="tasks",
        foreign_keys=[directory_id],
    )
    priority: Mapped[TaskPriority] = mapped_column(SQLEnum(TaskPriority), default=TaskPriority.MEDIUM, nullable=False)
    eisenhower_quadrant: Mapped[EisenhowerQuadrant | None] = mapped_column(
        SQLEnum(EisenhowerQuadrant, native_enum=False, length=2),
        nullable=True,
        default=None,
    )
    q2_promote_days_before: Mapped[int | None] = mapped_column(Integer, nullable=True, default=None)
    due_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    estimated_minutes: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    status: Mapped[TaskStatus] = mapped_column(SQLEnum(TaskStatus), default=TaskStatus.TODO, nullable=False)
    ordem: Mapped[float] = mapped_column(Float, default=1000, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utc_now, nullable=False)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    auto_rescheduled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    auto_promoted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    subtasks: Mapped[list["Subtask"]] = relationship(back_populates="task", cascade="all, delete-orphan")
    directories: Mapped[list["ProjectDirectory"]] = relationship(
        back_populates="project",
        cascade="all, delete-orphan",
        foreign_keys="ProjectDirectory.project_id",
    )


class ProjectDirectory(Base):
    __tablename__ = "project_directories"
    __table_args__ = (
        UniqueConstraint("project_id", "name", name="uq_project_directory_name"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    project_id: Mapped[int] = mapped_column(ForeignKey("tasks.id", ondelete="CASCADE"), nullable=False)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utc_now, nullable=False)
    project: Mapped[Task] = relationship(back_populates="directories", foreign_keys=[project_id])
    tasks: Mapped[list[Task]] = relationship(back_populates="directory", foreign_keys="Task.directory_id")


class RecurrenceRule(Base):
    __tablename__ = "recurrence_rules"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    task_id: Mapped[int] = mapped_column(ForeignKey("tasks.id", ondelete="CASCADE"), nullable=False)
    kind: Mapped[str] = mapped_column(String(20), nullable=False)
    interval: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    weekdays: Mapped[str | None] = mapped_column(String(20), nullable=True)
    start_date: Mapped[date] = mapped_column(Date, nullable=False)
    end_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    task: Mapped[Task] = relationship()
    occurrences: Mapped[list["TaskOccurrence"]] = relationship(cascade="all, delete-orphan")


class TaskOccurrence(Base):
    __tablename__ = "task_occurrences"
    __table_args__ = (UniqueConstraint("rule_id", "occurrence_date", name="uq_rule_occurrence_date"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    rule_id: Mapped[int] = mapped_column(ForeignKey("recurrence_rules.id", ondelete="CASCADE"), nullable=False)
    occurrence_date: Mapped[date] = mapped_column(Date, nullable=False)
    title_override: Mapped[str | None] = mapped_column(String(200), nullable=True)
    status_override: Mapped[str | None] = mapped_column(String(20), nullable=True)
    due_override: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    completed: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)


class Subtask(Base):
    __tablename__ = "subtasks"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    task_id: Mapped[int] = mapped_column(ForeignKey("tasks.id", ondelete="CASCADE"), nullable=False)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    completed: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    task: Mapped[Task] = relationship(back_populates="subtasks")


class TimeBlock(Base):
    __tablename__ = "time_blocks"
    __table_args__ = (
        CheckConstraint("start_minute >= 0 AND start_minute < 1440", name="ck_time_blocks_start_minute"),
        CheckConstraint("end_minute > start_minute AND end_minute <= 1440", name="ck_time_blocks_end_minute"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    block_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    start_minute: Mapped[int] = mapped_column(Integer, nullable=False)
    end_minute: Mapped[int] = mapped_column(Integer, nullable=False)
    task_id: Mapped[int | None] = mapped_column(
        ForeignKey("tasks.id", ondelete="CASCADE"),
        nullable=True,
        index=True,
    )
    project_id: Mapped[int | None] = mapped_column(
        ForeignKey("tasks.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    directory_id: Mapped[int | None] = mapped_column(
        ForeignKey("project_directories.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    routine_block_id: Mapped[int | None] = mapped_column(
        ForeignKey("routine_blocks.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    title: Mapped[str | None] = mapped_column(String(200), nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utc_now, nullable=False)
    task: Mapped[Task | None] = relationship(foreign_keys=[task_id])
    project: Mapped[Task | None] = relationship(foreign_keys=[project_id])
    directory: Mapped[ProjectDirectory | None] = relationship(foreign_keys=[directory_id])
    routine_block: Mapped["RoutineBlock | None"] = relationship()


class RoutineBlock(Base):
    __tablename__ = "routine_blocks"
    __table_args__ = (
        CheckConstraint("start_minute >= 0 AND start_minute < 1440", name="ck_routine_blocks_start_minute"),
        CheckConstraint("end_minute > start_minute AND end_minute <= 1440", name="ck_routine_blocks_end_minute"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    weekdays: Mapped[str] = mapped_column(String(20), nullable=False)
    start_minute: Mapped[int] = mapped_column(Integer, nullable=False)
    end_minute: Mapped[int] = mapped_column(Integer, nullable=False)
    color: Mapped[str | None] = mapped_column(String(7), nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    project_id: Mapped[int | None] = mapped_column(
        ForeignKey("tasks.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    directory_id: Mapped[int | None] = mapped_column(
        ForeignKey("project_directories.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utc_now, nullable=False)
    project: Mapped[Task | None] = relationship(foreign_keys=[project_id])
    directory: Mapped[ProjectDirectory | None] = relationship(foreign_keys=[directory_id])


class RoutineDayNote(Base):
    __tablename__ = "routine_day_notes"
    __table_args__ = (
        CheckConstraint("weekday >= 1 AND weekday <= 7", name="ck_routine_day_notes_weekday"),
    )

    weekday: Mapped[int] = mapped_column(Integer, primary_key=True)
    note: Mapped[str | None] = mapped_column(Text, nullable=True)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utc_now, onupdate=_utc_now, nullable=False
    )


class RoutineAppliedDay(Base):
    __tablename__ = "routine_applied_days"

    applied_date: Mapped[date] = mapped_column(Date, primary_key=True)
    applied_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utc_now, nullable=False)


class IntegrationConfig(Base):
    __tablename__ = "integration_configs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    key: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    is_enabled: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    config_json: Mapped[str] = mapped_column(Text, default="{}", nullable=False)
    encrypted_secret: Mapped[str | None] = mapped_column(Text, nullable=True)
    secret_hint: Mapped[str | None] = mapped_column(String(32), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utc_now, onupdate=_utc_now, nullable=False
    )


class PomodoroSettings(Base):
    __tablename__ = "pomodoro_settings"
    __table_args__ = (
        CheckConstraint("focus_minutes >= 1 AND focus_minutes <= 180", name="ck_pomodoro_focus_minutes"),
        CheckConstraint("short_break_minutes >= 1 AND short_break_minutes <= 60", name="ck_pomodoro_short_break"),
        CheckConstraint("long_break_minutes >= 1 AND long_break_minutes <= 90", name="ck_pomodoro_long_break"),
        CheckConstraint("cycles_before_long_break >= 1 AND cycles_before_long_break <= 12", name="ck_pomodoro_cycles"),
        CheckConstraint(
            "daily_goal_cycles IS NULL OR (daily_goal_cycles >= 1 AND daily_goal_cycles <= 24)",
            name="ck_pomodoro_daily_goal_cycles",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    focus_minutes: Mapped[int] = mapped_column(Integer, default=25, nullable=False)
    short_break_minutes: Mapped[int] = mapped_column(Integer, default=5, nullable=False)
    long_break_minutes: Mapped[int] = mapped_column(Integer, default=15, nullable=False)
    cycles_before_long_break: Mapped[int] = mapped_column(Integer, default=4, nullable=False)
    daily_goal_cycles: Mapped[int | None] = mapped_column(Integer, nullable=True, default=None)
    auto_start_breaks: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    auto_start_focus: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    sound_enabled: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utc_now, onupdate=_utc_now, nullable=False
    )


class PomodoroSession(Base):
    __tablename__ = "pomodoro_sessions"
    __table_args__ = (
        CheckConstraint("planned_seconds > 0", name="ck_pomodoro_sessions_planned_seconds"),
        CheckConstraint("elapsed_seconds >= 0", name="ck_pomodoro_sessions_elapsed_seconds"),
        CheckConstraint("cycle_index >= 1", name="ck_pomodoro_sessions_cycle_index"),
        CheckConstraint(
            "planned_cycles IS NULL OR planned_cycles >= 1",
            name="ck_pomodoro_sessions_planned_cycles",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    task_id: Mapped[int | None] = mapped_column(
        ForeignKey("tasks.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    task_title_snapshot: Mapped[str | None] = mapped_column(String(200), nullable=True)
    project_id: Mapped[int | None] = mapped_column(
        ForeignKey("tasks.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    project_title_snapshot: Mapped[str | None] = mapped_column(String(200), nullable=True)
    time_block_id: Mapped[int | None] = mapped_column(
        ForeignKey("time_blocks.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    time_block_title_snapshot: Mapped[str | None] = mapped_column(String(200), nullable=True)
    planned_cycles: Mapped[int | None] = mapped_column(Integer, nullable=True)
    phase: Mapped[PomodoroPhase] = mapped_column(
        SQLEnum(
            PomodoroPhase,
            native_enum=False,
            length=20,
            values_callable=lambda enum_cls: [member.value for member in enum_cls],
        ),
        nullable=False,
    )
    status: Mapped[PomodoroSessionStatus] = mapped_column(
        SQLEnum(
            PomodoroSessionStatus,
            native_enum=False,
            length=20,
            values_callable=lambda enum_cls: [member.value for member in enum_cls],
        ),
        nullable=False,
        index=True,
    )
    planned_seconds: Mapped[int] = mapped_column(Integer, nullable=False)
    elapsed_seconds: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    cycle_index: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utc_now, nullable=False, index=True)
    resumed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    paused_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    task: Mapped[Task | None] = relationship(foreign_keys=[task_id])
    project: Mapped[Task | None] = relationship(foreign_keys=[project_id])
    time_block: Mapped[TimeBlock | None] = relationship(foreign_keys=[time_block_id])


class TelegramNotificationLog(Base):
    __tablename__ = "telegram_notification_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    dedup_key: Mapped[str] = mapped_column(String(160), unique=True, nullable=False, index=True)
    kind: Mapped[str] = mapped_column(String(32), nullable=False)
    sent_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utc_now, nullable=False, index=True)


class ProjectTemplate(Base):
    __tablename__ = "project_templates"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(120), unique=True, nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    project_color: Mapped[str] = mapped_column(String(7), default="#6366f1", nullable=False)
    structure_json: Mapped[str] = mapped_column(Text, default="{}", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utc_now, nullable=False)
