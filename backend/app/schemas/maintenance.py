from pydantic import BaseModel, Field


class DataCountsOut(BaseModel):
    reminders: int = 0
    tasks: int = 0
    projects: int = 0
    directories: int = 0
    subtasks: int = 0
    recurrence_rules: int = 0
    task_occurrences: int = 0
    time_blocks: int = 0
    categories: int = 0
    pomodoro_sessions: int = 0


class DataCleanupSummaryOut(BaseModel):
    counts: DataCountsOut
    confirm_phrase: str


class ClearDataIn(BaseModel):
    current_password: str = Field(min_length=1, max_length=256)
    confirm_phrase: str = Field(min_length=1, max_length=64)
    reminders: bool = True
    tasks: bool = True
    time_blocks: bool = True
    projects: bool = False
    categories: bool = False
    pomodoro_sessions: bool = False


class ClearDataOut(BaseModel):
    deleted: DataCountsOut
    remaining: DataCountsOut
