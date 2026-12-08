from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, Field, model_validator


class SubtaskPreview(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    completed: bool = False


class DateReference(BaseModel):
    expression: str | None = Field(default=None, max_length=120)
    type: Literal["past", "future", "none"] = "none"

    @model_validator(mode="after")
    def expression_matches_type(self):
        if self.type == "none" and self.expression:
            raise ValueError("Referência sem data não pode ter expressão")
        if self.type != "none" and not self.expression:
            raise ValueError("Referência temporal precisa de uma expressão")
        return self


class InvalidDatePreview(BaseModel):
    expression: str = Field(min_length=1, max_length=120)


class RecurrencePreview(BaseModel):
    frequency: Literal["daily", "weekdays", "weekly", "monthly", "every_n_days"]
    interval: int = Field(default=1, ge=1, le=365)
    weekdays: list[int] = Field(default_factory=list, max_length=7)
    day_of_month: int | None = Field(default=None, ge=1, le=31)
    start_date: date | None = None
    end_date: date | None = None

    @model_validator(mode="after")
    def validate_recurrence(self):
        if self.frequency == "weekdays" and not self.weekdays:
            self.weekdays = [1, 2, 3, 4, 5]
        if any(day < 1 or day > 7 for day in self.weekdays):
            raise ValueError("Dias da semana devem estar entre 1 e 7")
        if len(set(self.weekdays)) != len(self.weekdays):
            raise ValueError("Dias da semana não podem se repetir")
        if self.frequency == "weekly" and not self.weekdays:
            raise ValueError("Uma recorrência semanal precisa informar os dias")
        if self.frequency != "weekly" and self.weekdays and self.frequency != "weekdays":
            raise ValueError("Dias da semana só se aplicam a recorrências semanais")
        if self.frequency == "monthly" and self.day_of_month is None:
            raise ValueError("Uma recorrência mensal precisa informar o dia do mês")
        if self.frequency != "monthly" and self.day_of_month is not None:
            raise ValueError("Dia do mês só se aplica a recorrências mensais")
        if self.frequency == "weekdays" and self.interval != 1:
            raise ValueError("Recorrência por dias da semana usa intervalo 1")
        if self.start_date and self.end_date and self.end_date < self.start_date:
            raise ValueError("A repetição termina antes de começar")
        return self


class TaskPreview(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    description: str = ""
    category: str | None = Field(default=None, max_length=100)
    category_color: str | None = Field(default=None, pattern=r"^#[0-9A-Fa-f]{6}$")
    project_color: str | None = Field(default=None, pattern=r"^#[0-9A-Fa-f]{6}$")
    item_type: Literal["reminder", "task", "project"] | None = None
    is_project: bool = False
    is_reminder: bool = False
    project_name: str | None = Field(default=None, max_length=200)
    directory_name: str | None = Field(default=None, max_length=100)
    priority: str = Field(pattern=r"^(baixa|média|alta)$")
    eisenhower_quadrant: Literal["Q1", "Q2", "Q3", "Q4"] | None = None
    q2_promote_days_before: int | None = Field(default=None, ge=-1, le=90)
    due_at: datetime | None = None
    date_reference: DateReference = Field(default_factory=DateReference)
    invalid_date: InvalidDatePreview | None = None
    recurrence: RecurrencePreview | None = None
    estimated_minutes: int = Field(default=0, ge=0, le=10080)
    status: str = Field(default="A fazer", pattern=r"^(A fazer|Em andamento|Concluído)$")
    subtasks: list[SubtaskPreview] = Field(default_factory=list, max_length=50)
    needs_clarification: bool = False
    clarification_hint: str | None = Field(default=None, max_length=140)

    @model_validator(mode="after")
    def normalize_item_kind(self):
        if self.is_project or self.item_type == "project":
            if self.recurrence:
                raise ValueError("Projetos não podem ter repetição")
            self.is_project = True
            self.is_reminder = False
            self.item_type = "project"
            self.project_name = None
            self.directory_name = None
            self.eisenhower_quadrant = None
            self.q2_promote_days_before = None
            self.needs_clarification = False
            self.clarification_hint = None
        elif self.recurrence is not None:
            self.is_project = False
            self.is_reminder = True
            self.item_type = "reminder"
            self.project_name = None
            self.directory_name = None
        elif self.project_name or self.directory_name or self.item_type == "task":
            self.is_project = False
            self.is_reminder = False
            self.item_type = "task"
        else:
            self.is_project = False
            self.is_reminder = True
            self.item_type = "reminder"
        if self.eisenhower_quadrant != "Q2":
            self.q2_promote_days_before = None
        if isinstance(self.clarification_hint, str):
            self.clarification_hint = self.clarification_hint.strip() or None
        if not self.needs_clarification:
            self.clarification_hint = None
        elif not self.clarification_hint:
            self.clarification_hint = "Edite o título com a próxima ação concreta."
        return self


class DirectoryPreview(BaseModel):
    project_name: str = Field(min_length=1, max_length=200)
    name: str = Field(min_length=1, max_length=100)


class TimeBlockPreview(BaseModel):
    title: str | None = Field(default=None, max_length=200)
    task_title: str | None = Field(default=None, max_length=200)
    task_id: int | None = Field(default=None, gt=0)
    block_date: date | None = None
    date_reference: DateReference = Field(default_factory=DateReference)
    start_time: str | None = Field(default=None, pattern=r"^([01]\d|2[0-3]):[0-5]\d$")
    end_time: str | None = Field(default=None, pattern=r"^(([01]\d|2[0-3]):[0-5]\d|24:00)$")
    duration_minutes: int | None = Field(default=None, ge=15, le=1440)
    start_minute: int | None = Field(default=None, ge=0, le=1425)
    end_minute: int | None = Field(default=None, ge=15, le=1440)
    notes: str | None = Field(default=None, max_length=2000)
    invalid_time: str | None = Field(default=None, max_length=120)


class AIResponse(BaseModel):
    tasks: list[TaskPreview] = Field(default_factory=list, max_length=100)
    directories: list[DirectoryPreview] = Field(default_factory=list, max_length=50)
    time_blocks: list[TimeBlockPreview] = Field(default_factory=list, max_length=50)


class CaptureRequest(BaseModel):
    text: str = Field(min_length=1, max_length=4000)


class CapturePreviewOut(BaseModel):
    tasks: list[TaskPreview]
    directories: list[DirectoryPreview] = Field(default_factory=list)
    time_blocks: list[TimeBlockPreview] = Field(default_factory=list)


class CaptureItemResult(BaseModel):
    index: int = Field(ge=0)
    saved: bool
    error: str | None = None
    id: int | None = Field(default=None, gt=0)


class CaptureConfirmOut(BaseModel):
    saved: int = Field(ge=0)
    tasks: list[CaptureItemResult] = Field(default_factory=list)
    directories: list[CaptureItemResult] = Field(default_factory=list)
    time_blocks: list[CaptureItemResult] = Field(default_factory=list)
