from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator

from backend.app.models.models import PomodoroPhase, PomodoroSessionStatus, TaskStatus


def _clean_optional_text(value: str | None) -> str | None:
    if value is None:
        return None
    cleaned = value.strip()
    return cleaned or None


class PomodoroSettingsOut(BaseModel):
    focus_minutes: int
    short_break_minutes: int
    long_break_minutes: int
    cycles_before_long_break: int
    daily_goal_cycles: int | None = None
    auto_start_breaks: bool
    auto_start_focus: bool
    sound_enabled: bool


class PomodoroSettingsUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    focus_minutes: int | None = Field(default=None, ge=1, le=180)
    short_break_minutes: int | None = Field(default=None, ge=1, le=60)
    long_break_minutes: int | None = Field(default=None, ge=1, le=90)
    cycles_before_long_break: int | None = Field(default=None, ge=1, le=12)
    daily_goal_cycles: int | None = Field(default=None, ge=1, le=24)
    auto_start_breaks: bool | None = None
    auto_start_focus: bool | None = None
    sound_enabled: bool | None = None


class PomodoroStartRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    phase: PomodoroPhase | None = None
    task_id: int | None = None
    project_id: int | None = None
    time_block_id: int | None = None
    duration_minutes: int | None = Field(default=None, ge=1, le=180)
    move_task_to_in_progress: bool = True
    notes: str | None = Field(default=None, max_length=1000)

    @field_validator("notes")
    @classmethod
    def clean_notes(cls, value: str | None) -> str | None:
        return _clean_optional_text(value)


class PomodoroCompleteRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    complete_task: bool = False
    notes: str | None = Field(default=None, max_length=1000)

    @field_validator("notes")
    @classmethod
    def clean_notes(cls, value: str | None) -> str | None:
        return _clean_optional_text(value)


class PomodoroTaskRef(BaseModel):
    id: int
    title: str
    status: TaskStatus
    is_reminder: bool
    category_name: str | None = None
    category_color: str | None = None
    project_id: int | None = None
    project_title: str | None = None
    project_color: str | None = None


class PomodoroProjectRef(BaseModel):
    id: int
    title: str
    project_color: str | None = None


class PomodoroTimeBlockRef(BaseModel):
    id: int
    block_date: date
    start_minute: int
    end_minute: int
    duration_minutes: int
    display_title: str
    planned_cycles: int
    completed_cycles: int
    focused_minutes: int


class PomodoroSessionOut(BaseModel):
    id: int
    task_id: int | None = None
    task_title: str | None = None
    project_id: int | None = None
    project_title: str | None = None
    project_color: str | None = None
    time_block_id: int | None = None
    time_block_title: str | None = None
    planned_cycles: int | None = None
    block_cycle_number: int | None = None
    target_kind: str = "free"
    target_label: str | None = None
    phase: PomodoroPhase
    status: PomodoroSessionStatus
    planned_seconds: int
    elapsed_seconds: int
    remaining_seconds: int
    is_overtime: bool = False
    cycle_index: int
    started_at: datetime
    resumed_at: datetime | None = None
    paused_at: datetime | None = None
    completed_at: datetime | None = None
    ends_at: datetime | None = None
    notes: str | None = None
    task: PomodoroTaskRef | None = None
    project: PomodoroProjectRef | None = None
    time_block: PomodoroTimeBlockRef | None = None


class PomodoroFocusProjectStat(BaseModel):
    project_id: int | None = None
    kind: str
    title: str
    color: str
    completed_cycles: int = 0
    focused_seconds: int = 0
    focused_minutes: int = 0


class PomodoroFocusTaskStat(BaseModel):
    task_id: int | None = None
    title: str
    project_id: int | None = None
    project_title: str | None = None
    project_color: str | None = None
    is_reminder: bool = False
    status: TaskStatus | None = None
    estimated_minutes: int = 0
    completed_cycles: int = 0
    focused_seconds: int = 0
    focused_minutes: int = 0
    total_completed_cycles: int = 0
    total_focused_minutes: int = 0


class PomodoroWeeklyFocusSummary(BaseModel):
    days: int = 7
    completed_cycles: int = 0
    focused_seconds: int = 0
    focused_minutes: int = 0
    today_completed_cycles: int = 0
    today_focused_minutes: int = 0
    by_project: list[PomodoroFocusProjectStat] = Field(default_factory=list)
    by_task: list[PomodoroFocusTaskStat] = Field(default_factory=list)


class PomodoroTaskResetOut(BaseModel):
    task_id: int
    deleted_sessions: int


class PomodoroFreeResetOut(BaseModel):
    deleted_sessions: int


class PomodoroTodaySummary(BaseModel):
    date: str
    completed_focus_cycles: int
    completed_breaks: int
    focused_seconds: int
    focused_minutes: int
    cycle_in_set: int
    cycles_before_long_break: int
    daily_goal_cycles: int | None = None


class PomodoroStateOut(BaseModel):
    server_now: datetime
    active_session: PomodoroSessionOut | None = None
    suggested_next_phase: PomodoroPhase
    next_cycle_index: int
    settings: PomodoroSettingsOut
    today: PomodoroTodaySummary
    recent_sessions: list[PomodoroSessionOut] = Field(default_factory=list)
