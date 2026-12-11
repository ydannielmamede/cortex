from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from backend.app.models.models import EisenhowerQuadrant, TaskPriority, TaskStatus
from backend.app.schemas.pomodoro import PomodoroWeeklyFocusSummary


def _strip_required_text(value: str) -> str:
    cleaned = value.strip()
    if not cleaned:
        raise ValueError("O campo não pode ficar vazio")
    return cleaned


def _strip_optional_text(value: str | None) -> str | None:
    if value is None:
        return None
    return _strip_required_text(value)


class CategoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    color: str


class CategoryCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    color: str = Field(pattern=r"^#[0-9A-Fa-f]{6}$")

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str) -> str:
        return _strip_required_text(value)


class TaskCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    description: str | None = None
    category_id: int | None = None
    category_name: str | None = Field(default=None, min_length=1, max_length=100)
    category_color: str | None = Field(default=None, pattern=r"^#[0-9A-Fa-f]{6}$")
    is_reminder: bool = True
    parent_task_id: int | None = None
    directory_id: int | None = None
    priority: TaskPriority = TaskPriority.MEDIUM
    eisenhower_quadrant: EisenhowerQuadrant | None = None
    q2_promote_days_before: int | None = Field(default=None, ge=-1, le=90)
    due_at: datetime | None = None
    estimated_minutes: int = Field(default=0, ge=0, le=10080)
    status: TaskStatus = TaskStatus.TODO

    @field_validator("title")
    @classmethod
    def validate_title(cls, value: str) -> str:
        return _strip_required_text(value)


class SubtaskUpdate(BaseModel):
    id: int | None = Field(default=None, gt=0)
    title: str = Field(min_length=1, max_length=200)
    completed: bool = False

    @field_validator("title")
    @classmethod
    def validate_title(cls, value: str) -> str:
        return _strip_required_text(value)


class TaskUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = None
    category_id: int | None = None
    category_name: str | None = Field(default=None, min_length=1, max_length=100)
    category_color: str | None = Field(default=None, pattern=r"^#[0-9A-Fa-f]{6}$")
    project_color: str | None = Field(default=None, pattern=r"^#[0-9A-Fa-f]{6}$")
    is_reminder: bool | None = None
    parent_task_id: int | None = None
    directory_id: int | None = None
    priority: TaskPriority | None = None
    eisenhower_quadrant: EisenhowerQuadrant | None = None
    q2_promote_days_before: int | None = Field(default=None, ge=-1, le=90)
    due_at: datetime | None = None
    estimated_minutes: int | None = Field(default=None, ge=0, le=10080)
    status: TaskStatus | None = None
    subtasks: list[SubtaskUpdate] | None = None

    @field_validator("title")
    @classmethod
    def validate_title(cls, value: str | None) -> str | None:
        return _strip_optional_text(value)


class TaskMove(BaseModel):
    model_config = ConfigDict(extra="forbid")

    status: TaskStatus
    antes_id: int | None = Field(default=None, gt=0)
    depois_id: int | None = Field(default=None, gt=0)


class SubtaskOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    title: str
    completed: bool


class TaskOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    title: str
    description: str | None
    category: CategoryOut | None = None
    project_color: str | None = None
    is_project: bool = False
    is_reminder: bool = False
    parent_task_id: int | None = None
    directory_id: int | None = None
    priority: TaskPriority
    eisenhower_quadrant: EisenhowerQuadrant | None = None
    q2_promote_days_before: int | None = None
    due_at: datetime | None
    estimated_minutes: int
    status: TaskStatus
    ordem: float
    created_at: datetime
    completed_at: datetime | None
    auto_rescheduled_at: datetime | None = None
    auto_promoted_at: datetime | None = None
    effective_eisenhower_quadrant: EisenhowerQuadrant | None = None
    promoted_for_today: bool = False
    is_recurring: bool = False
    focused_cycles: int = 0
    focused_minutes: int = 0
    subtasks: list[SubtaskOut] = Field(default_factory=list)

    @model_validator(mode="after")
    def sync_effective_quadrant(self):
        if self.effective_eisenhower_quadrant is None:
            self.effective_eisenhower_quadrant = self.eisenhower_quadrant
        return self


class ProjectCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str = Field(min_length=1, max_length=200)
    description: str | None = None
    project_color: str = Field(default="#6366f1", pattern=r"^#[0-9A-Fa-f]{6}$")
    priority: TaskPriority = TaskPriority.MEDIUM

    @field_validator("title")
    @classmethod
    def validate_title(cls, value: str) -> str:
        return _strip_required_text(value)


class ProjectArchiveUpdate(BaseModel):
    is_archived: bool


class ProjectTaskCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str = Field(min_length=1, max_length=200)
    description: str | None = None
    priority: TaskPriority = TaskPriority.MEDIUM
    eisenhower_quadrant: EisenhowerQuadrant | None = None
    q2_promote_days_before: int | None = Field(default=None, ge=-1, le=90)
    due_at: datetime | None = None
    estimated_minutes: int = Field(default=0, ge=0, le=10080)

    @field_validator("title")
    @classmethod
    def validate_title(cls, value: str) -> str:
        return _strip_required_text(value)


class ProjectTaskMove(BaseModel):
    directory_id: int | None


class ProjectTaskOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    title: str
    description: str | None
    is_reminder: bool = False
    priority: TaskPriority
    eisenhower_quadrant: EisenhowerQuadrant | None = None
    q2_promote_days_before: int | None = None
    auto_promoted_at: datetime | None = None
    due_at: datetime | None
    estimated_minutes: int
    status: TaskStatus
    directory_id: int | None = None
    focused_cycles: int = 0
    focused_minutes: int = 0
    subtasks: list[SubtaskOut] = Field(default_factory=list)


class ProjectDirectoryCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str) -> str:
        return _strip_required_text(value)


class ProjectDirectoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    project_id: int
    name: str
    tasks: list[ProjectTaskOut] = Field(default_factory=list)


class ProjectOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    title: str
    description: str | None
    project_color: str | None = None
    is_project: bool
    is_archived: bool
    priority: TaskPriority
    due_at: datetime | None
    status: TaskStatus
    created_at: datetime
    focused_cycles: int = 0
    focused_minutes: int = 0
    focused_minutes_last_7_days: int = 0
    tasks: list[ProjectTaskOut] = Field(default_factory=list, validation_alias="project_tasks")
    directories: list[ProjectDirectoryOut] = Field(default_factory=list)


class LoginRequest(BaseModel):
    password: str = Field(min_length=1)


class SummaryDayPoint(BaseModel):
    date: str
    label: str
    completed: int


class SummaryStatusCount(BaseModel):
    status: str
    count: int


class SummaryCategoryCount(BaseModel):
    name: str
    color: str
    count: int


class SummaryProjectItem(BaseModel):
    id: int
    title: str
    project_color: str
    total_tasks: int
    completed_tasks: int
    in_progress_tasks: int
    overdue_tasks: int
    progress_percent: int
    focused_cycles_last_7_days: int = 0
    focused_minutes_last_7_days: int = 0


class SummaryWeeklyRhythm(BaseModel):
    total_last_7_days: int = 0
    previous_7_days_total: int = 0
    delta_vs_previous: int = 0
    daily_average: float = 0.0
    current_streak: int = 0
    best_day: SummaryDayPoint | None = None


class EstimateCalibrationExample(BaseModel):
    task_id: int
    title: str
    estimated_minutes: int
    actual_minutes: int
    ratio: float


class EstimateCalibrationOut(BaseModel):
    sample_size: int = 0
    total_estimated_minutes: int = 0
    total_actual_minutes: int = 0
    ratio: float | None = None
    status: str = "insufficient_data"
    examples: list[EstimateCalibrationExample] = Field(default_factory=list)


class ConsistencyHeatmapDay(BaseModel):
    date: str
    weekday: int
    completed_tasks: int = 0
    focused_minutes: int = 0
    level: int = 0


class ConsistencyHeatmapOut(BaseModel):
    days: int = 90
    active_days: int = 0
    total_completed: int = 0
    total_focused_minutes: int = 0
    longest_streak: int = 0
    points: list[ConsistencyHeatmapDay] = Field(default_factory=list)


class ProjectTemplateTaskIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str = Field(min_length=1, max_length=200)
    description: str | None = None
    priority: TaskPriority = TaskPriority.MEDIUM
    estimated_minutes: int = Field(default=0, ge=0, le=10080)
    subtasks: list[str] = Field(default_factory=list)

    @field_validator("title")
    @classmethod
    def validate_title(cls, value: str) -> str:
        return _strip_required_text(value)

    @field_validator("subtasks")
    @classmethod
    def validate_subtasks(cls, values: list[str]) -> list[str]:
        return [item.strip()[:200] for item in values if isinstance(item, str) and item.strip()]


class ProjectTemplateDirectoryIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str = Field(min_length=1, max_length=100)
    tasks: list[ProjectTemplateTaskIn] = Field(default_factory=list)

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str) -> str:
        return _strip_required_text(value)


class ProjectTemplateCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str = Field(min_length=1, max_length=120)
    description: str | None = None
    project_color: str = Field(default="#6366f1", pattern=r"^#[0-9A-Fa-f]{6}$")
    source_project_id: int | None = None
    directories: list[ProjectTemplateDirectoryIn] = Field(default_factory=list)
    tasks: list[ProjectTemplateTaskIn] = Field(default_factory=list)

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str) -> str:
        return _strip_required_text(value)


class ProjectTemplateInstantiate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = None
    project_color: str | None = Field(default=None, pattern=r"^#[0-9A-Fa-f]{6}$")

    @field_validator("title")
    @classmethod
    def validate_title(cls, value: str | None) -> str | None:
        return _strip_optional_text(value)


class ProjectTemplateOut(BaseModel):
    id: int
    name: str
    description: str | None = None
    project_color: str
    directories: list[ProjectTemplateDirectoryIn] = Field(default_factory=list)
    tasks: list[ProjectTemplateTaskIn] = Field(default_factory=list)
    total_tasks: int = 0
    created_at: datetime


class DaySummaryOut(BaseModel):
    today: int
    due_today_open: int = 0
    overdue: int
    upcoming: int
    high_priority: int
    estimated_minutes_today: int
    estimated_minutes_remaining_today: int = 0
    completed_today: int
    reminders_today: int
    in_progress: int
    last_7_days: list[SummaryDayPoint] = Field(default_factory=list)
    weekly_rhythm: SummaryWeeklyRhythm = Field(default_factory=SummaryWeeklyRhythm)
    by_status: list[SummaryStatusCount] = Field(default_factory=list)
    by_category: list[SummaryCategoryCount] = Field(default_factory=list)
    projects: list[SummaryProjectItem] = Field(default_factory=list)
    focus: PomodoroWeeklyFocusSummary = Field(default_factory=PomodoroWeeklyFocusSummary)
    calibration: EstimateCalibrationOut = Field(default_factory=EstimateCalibrationOut)
    heatmap: ConsistencyHeatmapOut = Field(default_factory=ConsistencyHeatmapOut)


class DailyShutdownTaskOut(BaseModel):
    id: int
    title: str
    is_reminder: bool = False
    status: str
    priority: str
    eisenhower_quadrant: str | None = None
    effective_eisenhower_quadrant: str | None = None
    due_at: datetime | None = None
    estimated_minutes: int = 0
    reason: str | None = None
    category_name: str | None = None
    category_color: str | None = None
    project_id: int | None = None
    project_title: str | None = None
    project_color: str | None = None


class DailyShutdownSuggestedBlockOut(BaseModel):
    task_id: int
    title: str
    block_date: date
    start_minute: int
    end_minute: int
    duration_minutes: int
    reason: str
    calibrated: bool = False
    estimated_minutes: int = 0
    effective_eisenhower_quadrant: str | None = None
    project_title: str | None = None
    project_color: str | None = None


class DailyShutdownExistingBlockOut(BaseModel):
    id: int
    display_title: str
    start_minute: int
    end_minute: int


class DailyShutdownPreviewOut(BaseModel):
    today: date
    tomorrow: date
    completed_today: int = 0
    focused_minutes_today: int = 0
    completed_cycles_today: int = 0
    calibration_ratio: float | None = None
    pending_today: list[DailyShutdownTaskOut] = Field(default_factory=list)
    inbox_items: list[DailyShutdownTaskOut] = Field(default_factory=list)
    existing_tomorrow_blocks_count: int = 0
    existing_tomorrow_blocks: list[DailyShutdownExistingBlockOut] = Field(default_factory=list)
    suggested_blocks: list[DailyShutdownSuggestedBlockOut] = Field(default_factory=list)


class DailyShutdownBlockIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    task_id: int | None = None
    title: str | None = Field(default=None, max_length=200)
    start_minute: int = Field(ge=0, lt=1440)
    end_minute: int = Field(gt=0, le=1440)
    notes: str | None = Field(default=None, max_length=500)

    @field_validator("title", "notes")
    @classmethod
    def clean_optional_text(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class DailyShutdownApplyBlocksIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    block_date: date | None = None
    blocks: list[DailyShutdownBlockIn] = Field(default_factory=list, max_length=12)
