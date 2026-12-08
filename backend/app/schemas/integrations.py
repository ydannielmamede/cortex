from typing import Literal

from pydantic import BaseModel, Field

AIProviderId = Literal["openai", "anthropic", "gemini", "custom"]


class VaultStatusOut(BaseModel):
    ready: bool
    key_source: Literal["master_key", "session_secret", "password_hash", "unconfigured"]
    dedicated_master_key: bool
    warning: str | None = None


class AIProviderStatusOut(BaseModel):
    provider: AIProviderId
    label: str
    configured: bool
    active: bool
    source: Literal["ui", "env", "none"]
    requires_base_url: bool
    base_url: str
    model: str
    suggested_models: list[str]
    timeout_seconds: float
    secret_hint: str | None = None
    docs_hint: str


class AIIntegrationsOut(BaseModel):
    active_provider: AIProviderId | None = None
    active_source: Literal["ui", "env", "none"]
    env_fallback_available: bool
    providers: list[AIProviderStatusOut]


class TelegramRuntimeStatusOut(BaseModel):
    state: Literal["running", "stopped", "error"]
    username: str | None = None
    error: str | None = None


class TelegramIntegrationOut(BaseModel):
    enabled: bool
    configured: bool
    source: Literal["ui", "env", "none"]
    secret_hint: str | None = None
    allowed_user_ids: str
    poll_timeout_seconds: int
    morning_summary_enabled: bool = True
    morning_summary_time: str = "08:00"
    reminder_alerts_enabled: bool = True
    alert_minutes_before: int = 15
    runtime: TelegramRuntimeStatusOut


class CalendarIntegrationOut(BaseModel):
    enabled: bool
    configured: bool
    secret_hint: str | None = None
    include_reminders: bool = True
    include_time_blocks: bool = True
    include_project_tasks: bool = True
    include_completed: bool = False
    alarm_minutes_before: int | None = 15


class IntegrationsOverviewOut(BaseModel):
    vault: VaultStatusOut
    ai: AIIntegrationsOut
    telegram: TelegramIntegrationOut
    calendar: CalendarIntegrationOut


class SaveAIProviderIn(BaseModel):
    current_password: str = Field(min_length=1, max_length=256)
    model: str = Field(min_length=1, max_length=120)
    api_key: str | None = Field(default=None, max_length=512)
    base_url: str | None = Field(default=None, max_length=512)
    timeout_seconds: float | None = Field(default=None, ge=5, le=180)
    activate: bool = True


class SetActiveAIProviderIn(BaseModel):
    current_password: str = Field(min_length=1, max_length=256)
    provider: Literal["openai", "anthropic", "gemini", "custom", "env"]


class DeleteIntegrationIn(BaseModel):
    current_password: str = Field(min_length=1, max_length=256)


class TestAIProviderIn(BaseModel):
    provider: AIProviderId
    model: str | None = Field(default=None, max_length=120)
    api_key: str | None = Field(default=None, max_length=512)
    base_url: str | None = Field(default=None, max_length=512)
    timeout_seconds: float | None = Field(default=None, ge=5, le=180)


class SaveTelegramIn(BaseModel):
    current_password: str = Field(min_length=1, max_length=256)
    enabled: bool = True
    bot_token: str | None = Field(default=None, max_length=512)
    allowed_user_ids: str = Field(default="", max_length=512)
    poll_timeout_seconds: int | None = Field(default=None, ge=5, le=60)
    morning_summary_enabled: bool = True
    morning_summary_time: str = Field(default="08:00", max_length=5)
    reminder_alerts_enabled: bool = True
    alert_minutes_before: int = Field(default=15, ge=0, le=60)


class TestTelegramIn(BaseModel):
    bot_token: str | None = Field(default=None, max_length=512)


class IntegrationTestResultOut(BaseModel):
    ok: bool
    message: str
    username: str | None = None


class SaveCalendarIn(BaseModel):
    current_password: str = Field(min_length=1, max_length=256)
    enabled: bool = True
    include_reminders: bool = True
    include_time_blocks: bool = True
    include_project_tasks: bool = True
    include_completed: bool = False
    alarm_minutes_before: int | None = Field(default=15, ge=1, le=1440)


class CalendarActionOut(BaseModel):
    overview: IntegrationsOverviewOut
    feed_path: str | None = None
