from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator

from backend.app.models.models import TaskPriority, TaskStatus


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
    due_at: datetime | None
    estimated_minutes: int
    status: TaskStatus
    ordem: float
    created_at: datetime
    completed_at: datetime | None
    auto_rescheduled_at: datetime | None = None
    subtasks: list[SubtaskOut] = Field(default_factory=list)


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
    due_at: datetime | None
    estimated_minutes: int
    status: TaskStatus
    directory_id: int | None = None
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
    tasks: list[ProjectTaskOut] = Field(default_factory=list, validation_alias="project_tasks")
    directories: list[ProjectDirectoryOut] = Field(default_factory=list)


class LoginRequest(BaseModel):
    password: str = Field(min_length=1)
