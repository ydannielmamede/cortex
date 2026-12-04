from datetime import date, datetime

from pydantic import BaseModel, Field, model_validator


class RecurrenceRuleIn(BaseModel):
    kind: str = Field(pattern=r"^(daily|weekdays|weekly|monthly|every_n_days)$")
    interval: int = Field(default=1, ge=1, le=365)
    weekdays: list[int] = Field(default_factory=list, max_length=7)
    start_date: date
    end_date: date | None = None

    @model_validator(mode="after")
    def validate_dates_and_weekdays(self):
        if self.end_date and self.end_date < self.start_date:
            raise ValueError("end_date não pode ser anterior a start_date")
        if self.kind == "weekdays" and not self.weekdays:
            raise ValueError("Dias da semana são obrigatórios")
        if any(day < 1 or day > 7 for day in self.weekdays):
            raise ValueError("Dias da semana devem estar entre 1 e 7")
        return self


class RecurrenceRuleOut(BaseModel):
    id: int
    task_id: int
    kind: str
    interval: int
    weekdays: list[int]
    start_date: date
    end_date: date | None


class OccurrenceOut(BaseModel):
    id: int
    rule_id: int
    occurrence_date: date
    title_override: str | None
    status_override: str | None
    due_override: object | None = None
    completed: bool


class OccurrenceUpdate(BaseModel):
    title_override: str | None = None
    status_override: str | None = Field(default=None, pattern=r"^(A fazer|Em andamento|Concluído)?$")
    completed: bool | None = None
    due_override: datetime | None = None
