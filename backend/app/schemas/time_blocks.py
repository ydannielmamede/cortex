from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from backend.app.models.models import EisenhowerQuadrant, TaskPriority, TaskStatus

MIN_BLOCK_DURATION_MINUTES = 10
MINUTES_PER_DAY = 1440


def _clean_optional_text(value: str | None) -> str | None:
    if value is None:
        return None
    cleaned = value.strip()
    return cleaned or None


class TimeBlockCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    block_date: date
    start_minute: int = Field(ge=0, le=MINUTES_PER_DAY - MIN_BLOCK_DURATION_MINUTES)
    end_minute: int = Field(ge=MIN_BLOCK_DURATION_MINUTES, le=MINUTES_PER_DAY)
    task_id: int | None = None
    project_id: int | None = None
    directory_id: int | None = None
    title: str | None = Field(default=None, max_length=200)
    notes: str | None = Field(default=None, max_length=2000)
    completed: bool | None = None

    @field_validator("title", "notes")
    @classmethod
    def clean_text(cls, value: str | None) -> str | None:
        return _clean_optional_text(value)

    @model_validator(mode="after")
    def validate_block(self):
        if self.end_minute <= self.start_minute:
            raise ValueError("O horário de término deve ser posterior ao início")
        if self.end_minute - self.start_minute < MIN_BLOCK_DURATION_MINUTES:
            raise ValueError(f"A duração mínima de um bloco é de {MIN_BLOCK_DURATION_MINUTES} minutos")
        if self.task_id is None and self.project_id is None and self.directory_id is None and not self.title:
            raise ValueError("Informe um título ou vincule uma tarefa ou projeto ao bloco")
        return self


class TimeBlockUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    block_date: date | None = None
    start_minute: int | None = Field(default=None, ge=0, le=MINUTES_PER_DAY - MIN_BLOCK_DURATION_MINUTES)
    end_minute: int | None = Field(default=None, ge=MIN_BLOCK_DURATION_MINUTES, le=MINUTES_PER_DAY)
    task_id: int | None = None
    project_id: int | None = None
    directory_id: int | None = None
    title: str | None = Field(default=None, max_length=200)
    notes: str | None = Field(default=None, max_length=2000)
    completed: bool | None = None

    @field_validator("title", "notes")
    @classmethod
    def clean_text(cls, value: str | None) -> str | None:
        return _clean_optional_text(value)


class TimeBlockTaskOut(BaseModel):
    id: int
    title: str
    is_reminder: bool
    status: TaskStatus
    priority: TaskPriority
    eisenhower_quadrant: EisenhowerQuadrant | None = None
    effective_eisenhower_quadrant: EisenhowerQuadrant | None = None
    category_name: str | None = None
    category_color: str | None = None
    project_title: str | None = None
    project_color: str | None = None


class TimeBlockOut(BaseModel):
    id: int
    block_date: date
    start_minute: int
    end_minute: int
    duration_minutes: int
    task_id: int | None = None
    project_id: int | None = None
    directory_id: int | None = None
    routine_block_id: int | None = None
    routine_color: str | None = None
    routine_project_id: int | None = None
    routine_project_title: str | None = None
    routine_project_color: str | None = None
    routine_directory_id: int | None = None
    routine_directory_name: str | None = None
    title: str | None = None
    display_title: str
    notes: str | None = None
    is_completed: bool = False
    completed_at: datetime | None = None
    has_conflict: bool = False
    planned_pomodoro_cycles: int = 1
    completed_pomodoro_cycles: int = 0
    focused_minutes: int = 0
    created_at: datetime
    task: TimeBlockTaskOut | None = None
