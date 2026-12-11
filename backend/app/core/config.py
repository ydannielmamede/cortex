from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "sqlite:///./data/cortex.db"
    auth_password_hash: str = ""
    session_secret_key: str = ""
    cortex_master_key: str = ""
    cookie_secure: bool = False
    tz: str = "America/Belem"
    ai_base_url: str = ""
    ai_api_key: str = ""
    ai_model: str = "gpt-oss-120b"
    ai_timeout_seconds: float = 60.0
    telegram_bot_token: str = ""
    telegram_allowed_user_ids: str = ""
    telegram_poll_timeout_seconds: int = 25
    telegram_preview_ttl_seconds: int = 900
    dev_clock_enabled: bool = False


settings = Settings()
