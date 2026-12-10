from datetime import date, datetime
import re

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from backend.app.schemas.time_blocks import MIN_BLOCK_DURATION_MINUTES, MINUTES_PER_DAY

HEX_COLOR_PATTERN = re.compile(r"^#[0-9A-Fa-f]{6}$")


def _clean_optional_text(value: str | None) -> str | None:
    if value is None:
        return None
    cleaned = value.strip()
    return cleaned or None


def _clean_weekdays(values: list[int]) -> list[int]:
    if not values:
        raise ValueError("Selecione pelo menos um dia da semana")
    normalized = sorted(set(values))
    if any(day < 1 or day > 7 for day in normalized):
        raise ValueError("Dias da semana devem estar entre 1 (segunda) e 7 (domingo)")
    return normalized


def _clean_color(value: str | None) -> str | None:
    cleaned = _clean_optional_text(value)
    if cleaned is None:
        return None
    if not HEX_COLOR_PATTERN.match(cleaned):
        raise ValueError("Informe uma cor hexadecimal válida (ex.: #6366F1)")
    return cleaned.upper()


class RoutineBlockCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str = Field(min_length=1, max_length=200)
    weekdays: list[int]
    start_minute: int = Field(ge=0, le=MINUTES_PER_DAY - MIN_BLOCK_DURATION_MINUTES)
    end_minute: int = Field(ge=MIN_BLOCK_DURATION_MINUTES, le=MINUTES_PER_DAY)
    color: str | None = Field(default=None, max_length=7)
    notes: str | None = Field(default=None, max_length=2000)
    project_id: int | None = None
    directory_id: int | None = None
    is_active: bool = True

    @field_validator("title")
    @classmethod
    def clean_title(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Informe o título do bloco da rotina")
        return cleaned

    @field_validator("weekdays")
    @classmethod
    def validate_weekdays(cls, values: list[int]) -> list[int]:
        return _clean_weekdays(values)

    @field_validator("color")
    @classmethod
    def validate_color(cls, value: str | None) -> str | None:
        return _clean_color(value)

    @field_validator("notes")
    @classmethod
    def clean_notes(cls, value: str | None) -> str | None:
        return _clean_optional_text(value)

    @model_validator(mode="after")
    def validate_range(self):
        if self.end_minute <= self.start_minute:
            raise ValueError("O horário de término deve ser posterior ao início")
        if self.end_minute - self.start_minute < MIN_BLOCK_DURATION_MINUTES:
            raise ValueError(f"A duração mínima de um bloco é de {MIN_BLOCK_DURATION_MINUTES} minutos")
        return self


class RoutineBlockUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str | None = Field(default=None, min_length=1, max_length=200)
    weekdays: list[int] | None = None
    start_minute: int | None = Field(default=None, ge=0, le=MINUTES_PER_DAY - MIN_BLOCK_DURATION_MINUTES)
    end_minute: int | None = Field(default=None, ge=MIN_BLOCK_DURATION_MINUTES, le=MINUTES_PER_DAY)
    color: str | None = Field(default=None, max_length=7)
    notes: str | None = Field(default=None, max_length=2000)
    project_id: int | None = None
    directory_id: int | None = None
    is_active: bool | None = None

    @field_validator("title")
    @classmethod
    def clean_title(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Informe o título do bloco da rotina")
        return cleaned

    @field_validator("weekdays")
    @classmethod
    def validate_weekdays(cls, values: list[int] | None) -> list[int] | None:
        if values is None:
            return None
        return _clean_weekdays(values)

    @field_validator("color")
    @classmethod
    def validate_color(cls, value: str | None) -> str | None:
        return _clean_color(value)

    @field_validator("notes")
    @classmethod
    def clean_notes(cls, value: str | None) -> str | None:
        return _clean_optional_text(value)


class RoutineBlockOut(BaseModel):
    id: int
    title: str
    weekdays: list[int]
    start_minute: int
    end_minute: int
    duration_minutes: int
    color: str | None = None
    notes: str | None = None
    project_id: int | None = None
    project_title: str | None = None
    project_color: str | None = None
    directory_id: int | None = None
    directory_name: str | None = None
    is_active: bool
    created_at: datetime


class RoutineDayNoteUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    note: str | None = Field(default=None, max_length=2000)

    @field_validator("note")
    @classmethod
    def clean_note(cls, value: str | None) -> str | None:
        return _clean_optional_text(value)


class RoutineDayNoteOut(BaseModel):
    weekday: int
    note: str | None = None


class RoutineOverviewOut(BaseModel):
    blocks: list[RoutineBlockOut]
    day_notes: list[RoutineDayNoteOut]


class RoutineApplyIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    target_date: date | None = None
    horizon_days: int = Field(default=0, ge=0, le=60)
    force: bool = True


class RoutineApplyOut(BaseModel):
    applied_dates: int
    created_blocks: int


class RoutineSyncFutureIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    from_date: date | None = None
    horizon_days: int = Field(default=14, ge=0, le=60)


class RoutineSyncFutureOut(BaseModel):
    updated_blocks: int
    created_blocks: int
    removed_blocks: int
