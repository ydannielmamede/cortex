from datetime import datetime

from pydantic import BaseModel, Field


class SubtaskPreview(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    completed: bool = False


class TaskPreview(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    description: str = ""
    category: str = Field(min_length=1, max_length=100)
    is_project: bool = False
    project_name: str | None = Field(default=None, max_length=200)
    directory_name: str | None = Field(default=None, max_length=100)
    priority: str = Field(pattern=r"^(baixa|média|alta)$")
    due_at: datetime | None = None
    estimated_minutes: int = Field(default=0, ge=0, le=10080)
    status: str = Field(default="A fazer", pattern=r"^(A fazer|Em andamento|Concluído)$")
    subtasks: list[SubtaskPreview] = Field(default_factory=list, max_length=50)


class DirectoryPreview(BaseModel):
    project_name: str = Field(min_length=1, max_length=200)
    name: str = Field(min_length=1, max_length=100)


class AIResponse(BaseModel):
    tasks: list[TaskPreview] = Field(default_factory=list, max_length=100)
    directories: list[DirectoryPreview] = Field(default_factory=list, max_length=50)


class CaptureRequest(BaseModel):
    text: str = Field(min_length=1, max_length=4000)


class CapturePreviewOut(BaseModel):
    tasks: list[TaskPreview]
    directories: list[DirectoryPreview] = Field(default_factory=list)


class CaptureItemResult(BaseModel):
    index: int = Field(ge=0)
    saved: bool
    error: str | None = None
    id: int | None = Field(default=None, gt=0)


class CaptureConfirmOut(BaseModel):
    saved: int = Field(ge=0)
    tasks: list[CaptureItemResult] = Field(default_factory=list)
    directories: list[CaptureItemResult] = Field(default_factory=list)
