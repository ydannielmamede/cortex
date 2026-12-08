from dataclasses import dataclass
import json
import logging
import secrets
from typing import Any

from sqlalchemy.orm import Session

from backend.app.core.config import settings
from backend.app.models.models import IntegrationConfig
from backend.app.services.ai_providers import (
    AI_PROVIDER_CATALOG,
    AIProviderError,
    ResolvedAIConfig,
    validate_custom_base_url,
)
from backend.app.services.secret_vault import (
    SecretVaultError,
    decrypt_secret,
    encrypt_secret,
    mask_secret_hint,
    vault_status,
)
from backend.app.services.telegram_bot import parse_allowed_user_ids
from backend.app.services.telegram_notifications import (
    DEFAULT_ALERT_MINUTES_BEFORE,
    DEFAULT_MORNING_SUMMARY_TIME,
    validate_hhmm,
)

logger = logging.getLogger(__name__)

AI_ACTIVE_KEY = "ai_active"
TELEGRAM_BOT_KEY = "telegram_bot"
CALENDAR_ICS_KEY = "calendar_ics"


def _ai_provider_key(provider: str) -> str:
    if provider not in AI_PROVIDER_CATALOG:
        raise AIProviderError(f"Provedor de IA desconhecido: {provider}")
    return f"ai_{provider}"


def _load_json(raw: str | None) -> dict[str, Any]:
    if not raw:
        return {}
    try:
        parsed = json.loads(raw)
    except ValueError:
        return {}
    return parsed if isinstance(parsed, dict) else {}


def _get_record(db: Session, key: str) -> IntegrationConfig | None:
    return db.query(IntegrationConfig).filter(IntegrationConfig.key == key).first()


def _upsert_record(db: Session, key: str) -> IntegrationConfig:
    record = _get_record(db, key)
    if record is None:
        record = IntegrationConfig(key=key, is_enabled=False, config_json="{}")
        db.add(record)
        db.flush()
    return record


@dataclass(frozen=True)
class ResolvedTelegramConfig:
    enabled: bool
    token: str
    allowed_user_ids: set[int]
    allowed_user_ids_raw: str
    poll_timeout_seconds: int
    preview_ttl_seconds: float
    source: str  # "ui" | "env" | "none"
    morning_summary_enabled: bool = True
    morning_summary_time: str = DEFAULT_MORNING_SUMMARY_TIME
    reminder_alerts_enabled: bool = True
    alert_minutes_before: int = DEFAULT_ALERT_MINUTES_BEFORE


@dataclass(frozen=True)
class ResolvedCalendarConfig:
    enabled: bool
    configured: bool
    token: str
    include_reminders: bool
    include_time_blocks: bool
    include_project_tasks: bool
    include_completed: bool
    alarm_minutes_before: int | None


def resolve_ai_config_for_provider(db: Session | None, provider: str) -> ResolvedAIConfig | None:
    if provider not in AI_PROVIDER_CATALOG:
        return None
    if db is not None:
        key = _ai_provider_key(provider)
        record = _get_record(db, key)
        if record and record.encrypted_secret:
            meta = _load_json(record.config_json)
            api_key = decrypt_secret(record.encrypted_secret, key)
            catalog = AI_PROVIDER_CATALOG[provider]
            base_url = catalog["fixed_base_url"] or str(meta.get("base_url") or "")
            model = str(meta.get("model") or catalog["default_model"]).strip()
            timeout = float(meta.get("timeout_seconds") or settings.ai_timeout_seconds)
            if base_url and model:
                return ResolvedAIConfig(
                    provider=provider,
                    base_url=base_url,
                    api_key=api_key,
                    model=model,
                    timeout_seconds=timeout,
                    source="ui",
                )
    if provider == "custom" and settings.ai_base_url and settings.ai_api_key:
        return ResolvedAIConfig(
            provider="custom",
            base_url=settings.ai_base_url,
            api_key=settings.ai_api_key,
            model=settings.ai_model,
            timeout_seconds=float(settings.ai_timeout_seconds),
            source="env",
        )
    return None


def resolve_active_ai_config(db: Session | None = None) -> ResolvedAIConfig | None:
    if db is not None:
        active_record = _get_record(db, AI_ACTIVE_KEY)
        if active_record:
            active_provider = str(_load_json(active_record.config_json).get("provider") or "").strip()
            if active_provider in AI_PROVIDER_CATALOG:
                resolved = resolve_ai_config_for_provider(db, active_provider)
                if resolved is not None:
                    return resolved

    if settings.ai_base_url and settings.ai_api_key:
        return ResolvedAIConfig(
            provider="custom",
            base_url=settings.ai_base_url,
            api_key=settings.ai_api_key,
            model=settings.ai_model,
            timeout_seconds=float(settings.ai_timeout_seconds),
            source="env",
        )
    return None


def resolve_telegram_config(db: Session | None = None) -> ResolvedTelegramConfig:
    env_token = (settings.telegram_bot_token or "").strip()
    env_allowed_raw = (settings.telegram_allowed_user_ids or "").strip()
    env_allowed = parse_allowed_user_ids(env_allowed_raw)

    if db is not None:
        record = _get_record(db, TELEGRAM_BOT_KEY)
        if record is not None:
            meta = _load_json(record.config_json)
            allowed_raw = str(meta.get("allowed_user_ids") or "").strip()
            allowed_ids = parse_allowed_user_ids(allowed_raw)
            poll_timeout = int(meta.get("poll_timeout_seconds") or settings.telegram_poll_timeout_seconds)
            token = ""
            if record.encrypted_secret:
                try:
                    token = decrypt_secret(record.encrypted_secret, TELEGRAM_BOT_KEY)
                except SecretVaultError:
                    logger.warning("Não foi possível decifrar o token do bot do Telegram salvo no cofre.")
                    token = ""
            elif env_token:
                token = env_token

            morning_enabled = bool(meta.get("morning_summary_enabled", True))
            morning_time = str(meta.get("morning_summary_time") or DEFAULT_MORNING_SUMMARY_TIME).strip()
            alerts_enabled = bool(meta.get("reminder_alerts_enabled", True))
            raw_alert_lead = meta.get("alert_minutes_before", DEFAULT_ALERT_MINUTES_BEFORE)
            alert_lead = int(raw_alert_lead) if raw_alert_lead is not None else DEFAULT_ALERT_MINUTES_BEFORE

            return ResolvedTelegramConfig(
                enabled=bool(record.is_enabled),
                token=token,
                allowed_user_ids=allowed_ids,
                allowed_user_ids_raw=allowed_raw,
                poll_timeout_seconds=poll_timeout,
                preview_ttl_seconds=float(settings.telegram_preview_ttl_seconds),
                source="ui",
                morning_summary_enabled=morning_enabled,
                morning_summary_time=morning_time,
                reminder_alerts_enabled=alerts_enabled,
                alert_minutes_before=alert_lead,
            )

    if env_token:
        return ResolvedTelegramConfig(
            enabled=bool(env_allowed),
            token=env_token,
            allowed_user_ids=env_allowed,
            allowed_user_ids_raw=env_allowed_raw,
            poll_timeout_seconds=int(settings.telegram_poll_timeout_seconds),
            preview_ttl_seconds=float(settings.telegram_preview_ttl_seconds),
            source="env",
        )

    return ResolvedTelegramConfig(
        enabled=False,
        token="",
        allowed_user_ids=set(),
        allowed_user_ids_raw="",
        poll_timeout_seconds=int(settings.telegram_poll_timeout_seconds),
        preview_ttl_seconds=float(settings.telegram_preview_ttl_seconds),
        source="none",
    )


def save_ai_provider_config(
    db: Session,
    *,
    provider: str,
    model: str,
    api_key: str | None = None,
    base_url: str | None = None,
    timeout_seconds: float | None = None,
    activate: bool = True,
) -> None:
    key = _ai_provider_key(provider)
    catalog = AI_PROVIDER_CATALOG[provider]
    clean_model = model.strip()
    if not clean_model or len(clean_model) > 120:
        raise AIProviderError("Informe um nome de modelo válido.")

    resolved_base_url: str | None = catalog["fixed_base_url"]
    if catalog["requires_base_url"]:
        resolved_base_url = validate_custom_base_url(base_url or "")

    clean_timeout = float(timeout_seconds if timeout_seconds is not None else settings.ai_timeout_seconds)
    if clean_timeout < 5 or clean_timeout > 180:
        raise AIProviderError("O timeout deve ficar entre 5 e 180 segundos.")

    record = _upsert_record(db, key)
    cleaned_key = (api_key or "").strip()
    if cleaned_key:
        record.encrypted_secret = encrypt_secret(cleaned_key, key)
        record.secret_hint = mask_secret_hint(cleaned_key)
    elif not record.encrypted_secret:
        raise AIProviderError("Informe a chave de API para conectar este provedor.")

    record.is_enabled = True
    meta: dict[str, Any] = {
        "model": clean_model,
        "timeout_seconds": clean_timeout,
    }
    if catalog["requires_base_url"]:
        meta["base_url"] = resolved_base_url
    record.config_json = json.dumps(meta, ensure_ascii=False)

    if activate:
        active_record = _upsert_record(db, AI_ACTIVE_KEY)
        active_record.is_enabled = True
        active_record.config_json = json.dumps({"provider": provider}, ensure_ascii=False)

    db.commit()


def set_active_ai_provider(db: Session, provider: str) -> None:
    if provider == "env":
        active_record = _get_record(db, AI_ACTIVE_KEY)
        if active_record is not None:
            db.delete(active_record)
            db.commit()
        return

    key = _ai_provider_key(provider)
    record = _get_record(db, key)
    if not record or not record.encrypted_secret:
        if provider == "custom" and settings.ai_base_url and settings.ai_api_key:
            active_record = _get_record(db, AI_ACTIVE_KEY)
            if active_record is not None:
                db.delete(active_record)
                db.commit()
            return
        raise AIProviderError("Salve uma chave de API neste provedor antes de ativá-lo.")

    active_record = _upsert_record(db, AI_ACTIVE_KEY)
    active_record.is_enabled = True
    active_record.config_json = json.dumps({"provider": provider}, ensure_ascii=False)
    db.commit()


def delete_ai_provider_config(db: Session, provider: str) -> None:
    key = _ai_provider_key(provider)
    record = _get_record(db, key)
    if record is not None:
        db.delete(record)

    active_record = _get_record(db, AI_ACTIVE_KEY)
    if active_record is not None:
        current = _load_json(active_record.config_json).get("provider")
        if current == provider:
            db.delete(active_record)
    db.commit()


def save_telegram_config(
    db: Session,
    *,
    enabled: bool,
    allowed_user_ids: str,
    bot_token: str | None = None,
    poll_timeout_seconds: int | None = None,
    morning_summary_enabled: bool = True,
    morning_summary_time: str = DEFAULT_MORNING_SUMMARY_TIME,
    reminder_alerts_enabled: bool = True,
    alert_minutes_before: int = DEFAULT_ALERT_MINUTES_BEFORE,
) -> None:
    cleaned_allowed = allowed_user_ids.strip()
    parsed_ids = parse_allowed_user_ids(cleaned_allowed)
    if enabled and not parsed_ids:
        raise ValueError("Informe pelo menos um ID numérico válido em IDs autorizados do Telegram.")

    timeout = int(poll_timeout_seconds if poll_timeout_seconds is not None else settings.telegram_poll_timeout_seconds)
    if timeout < 5 or timeout > 60:
        raise ValueError("O timeout de polling do Telegram deve ficar entre 5 e 60 segundos.")

    clean_morning_time = validate_hhmm(morning_summary_time)
    clean_alert_lead = int(alert_minutes_before)
    if clean_alert_lead < 0 or clean_alert_lead > 60:
        raise ValueError("A antecedência do alerta deve ficar entre 0 e 60 minutos.")

    record = _upsert_record(db, TELEGRAM_BOT_KEY)
    cleaned_token = (bot_token or "").strip()
    if cleaned_token:
        record.encrypted_secret = encrypt_secret(cleaned_token, TELEGRAM_BOT_KEY)
        record.secret_hint = mask_secret_hint(cleaned_token)
    elif enabled and not record.encrypted_secret and not (settings.telegram_bot_token or "").strip():
        raise ValueError("Informe o token do bot do Telegram gerado pelo @BotFather.")

    record.is_enabled = bool(enabled)
    normalized_ids = ", ".join(str(uid) for uid in sorted(parsed_ids))
    record.config_json = json.dumps(
        {
            "allowed_user_ids": normalized_ids,
            "poll_timeout_seconds": timeout,
            "morning_summary_enabled": bool(morning_summary_enabled),
            "morning_summary_time": clean_morning_time,
            "reminder_alerts_enabled": bool(reminder_alerts_enabled),
            "alert_minutes_before": clean_alert_lead,
        },
        ensure_ascii=False,
    )
    db.commit()


def delete_telegram_config(db: Session) -> None:
    record = _get_record(db, TELEGRAM_BOT_KEY)
    if record is not None:
        db.delete(record)
        db.commit()


def _calendar_feed_path(token: str) -> str:
    return f"/api/v1/calendar/feed/{token}.ics"


def resolve_calendar_config(db: Session) -> ResolvedCalendarConfig:
    record = _get_record(db, CALENDAR_ICS_KEY)
    if record is None:
        return ResolvedCalendarConfig(
            enabled=False,
            configured=False,
            token="",
            include_reminders=True,
            include_time_blocks=True,
            include_project_tasks=True,
            include_completed=False,
            alarm_minutes_before=15,
        )

    meta = _load_json(record.config_json)
    token = ""
    if record.encrypted_secret:
        try:
            token = decrypt_secret(record.encrypted_secret, CALENDAR_ICS_KEY)
        except SecretVaultError:
            logger.warning("Não foi possível decifrar o token do feed de calendário salvo no cofre.")
            token = ""

    raw_alarm = meta.get("alarm_minutes_before", 15)
    alarm_minutes = int(raw_alarm) if raw_alarm is not None else None

    return ResolvedCalendarConfig(
        enabled=bool(record.is_enabled) and bool(token),
        configured=bool(token),
        token=token,
        include_reminders=bool(meta.get("include_reminders", True)),
        include_time_blocks=bool(meta.get("include_time_blocks", True)),
        include_project_tasks=bool(meta.get("include_project_tasks", True)),
        include_completed=bool(meta.get("include_completed", False)),
        alarm_minutes_before=alarm_minutes,
    )


def save_calendar_config(
    db: Session,
    *,
    enabled: bool,
    include_reminders: bool = True,
    include_time_blocks: bool = True,
    include_project_tasks: bool = True,
    include_completed: bool = False,
    alarm_minutes_before: int | None = 15,
) -> str:
    if enabled and not (include_reminders or include_time_blocks or include_project_tasks):
        raise ValueError("Selecione pelo menos um tipo de item para exportar no calendário.")
    if alarm_minutes_before is not None and (alarm_minutes_before < 1 or alarm_minutes_before > 1440):
        raise ValueError("O alarme deve ficar entre 1 e 1440 minutos antes do evento.")

    record = _upsert_record(db, CALENDAR_ICS_KEY)
    token = ""
    if record.encrypted_secret:
        try:
            token = decrypt_secret(record.encrypted_secret, CALENDAR_ICS_KEY)
        except SecretVaultError:
            token = ""
    if not token:
        token = secrets.token_urlsafe(32)
        record.encrypted_secret = encrypt_secret(token, CALENDAR_ICS_KEY)
        record.secret_hint = mask_secret_hint(token)

    record.is_enabled = bool(enabled)
    record.config_json = json.dumps(
        {
            "include_reminders": bool(include_reminders),
            "include_time_blocks": bool(include_time_blocks),
            "include_project_tasks": bool(include_project_tasks),
            "include_completed": bool(include_completed),
            "alarm_minutes_before": alarm_minutes_before,
        },
        ensure_ascii=False,
    )
    db.commit()
    return _calendar_feed_path(token)


def rotate_calendar_token(db: Session) -> str:
    record = _get_record(db, CALENDAR_ICS_KEY)
    if record is None:
        raise ValueError("Configure o calendário .ics antes de rotacionar o link.")
    new_token = secrets.token_urlsafe(32)
    record.encrypted_secret = encrypt_secret(new_token, CALENDAR_ICS_KEY)
    record.secret_hint = mask_secret_hint(new_token)
    db.commit()
    return _calendar_feed_path(new_token)


def reveal_calendar_feed_path(db: Session) -> str:
    resolved = resolve_calendar_config(db)
    if not resolved.configured or not resolved.token:
        raise ValueError("O calendário .ics ainda não foi configurado.")
    return _calendar_feed_path(resolved.token)


def delete_calendar_config(db: Session) -> None:
    record = _get_record(db, CALENDAR_ICS_KEY)
    if record is not None:
        db.delete(record)
        db.commit()


def get_integrations_overview(
    db: Session,
    *,
    telegram_runtime_status: dict[str, Any] | None = None,
) -> dict[str, Any]:
    active_record = _get_record(db, AI_ACTIVE_KEY)
    ui_active_provider = (
        str(_load_json(active_record.config_json).get("provider") or "").strip()
        if active_record
        else ""
    )
    env_ai_configured = bool(settings.ai_base_url and settings.ai_api_key)

    active_provider: str | None = None
    active_source = "none"
    providers_out: list[dict[str, Any]] = []

    for provider_id, catalog in AI_PROVIDER_CATALOG.items():
        key = _ai_provider_key(provider_id)
        record = _get_record(db, key)
        meta = _load_json(record.config_json) if record else {}
        has_ui_secret = bool(record and record.encrypted_secret)

        if has_ui_secret:
            source = "ui"
            configured = True
            secret_hint = record.secret_hint or "••••"
            model = str(meta.get("model") or catalog["default_model"])
            base_url = catalog["fixed_base_url"] or str(meta.get("base_url") or "")
            timeout_seconds = float(meta.get("timeout_seconds") or settings.ai_timeout_seconds)
        elif provider_id == "custom" and env_ai_configured:
            source = "env"
            configured = True
            secret_hint = mask_secret_hint(settings.ai_api_key)
            model = settings.ai_model
            base_url = settings.ai_base_url
            timeout_seconds = float(settings.ai_timeout_seconds)
        else:
            source = "none"
            configured = False
            secret_hint = None
            model = catalog["default_model"]
            base_url = catalog["fixed_base_url"] or ""
            timeout_seconds = float(settings.ai_timeout_seconds)

        is_active = False
        if ui_active_provider == provider_id and has_ui_secret:
            is_active = True
            active_provider = provider_id
            active_source = "ui"
        elif not ui_active_provider and provider_id == "custom" and env_ai_configured:
            is_active = True
            active_provider = "custom"
            active_source = "env"

        providers_out.append(
            {
                "provider": provider_id,
                "label": catalog["label"],
                "configured": configured,
                "active": is_active,
                "source": source,
                "requires_base_url": catalog["requires_base_url"],
                "base_url": base_url,
                "model": model,
                "suggested_models": catalog["suggested_models"],
                "timeout_seconds": timeout_seconds,
                "secret_hint": secret_hint,
                "docs_hint": catalog["docs_hint"],
            }
        )

    tg_record = _get_record(db, TELEGRAM_BOT_KEY)
    env_tg_token = (settings.telegram_bot_token or "").strip()
    env_tg_allowed = (settings.telegram_allowed_user_ids or "").strip()
    if tg_record is not None:
        tg_meta = _load_json(tg_record.config_json)
        tg_has_secret = bool(tg_record.encrypted_secret) or bool(env_tg_token)
        tg_hint = (
            tg_record.secret_hint
            if tg_record.encrypted_secret
            else (mask_secret_hint(env_tg_token) if env_tg_token else None)
        )
        telegram_out = {
            "enabled": bool(tg_record.is_enabled),
            "configured": tg_has_secret,
            "source": "ui",
            "secret_hint": tg_hint,
            "allowed_user_ids": str(tg_meta.get("allowed_user_ids") or ""),
            "poll_timeout_seconds": int(
                tg_meta.get("poll_timeout_seconds") or settings.telegram_poll_timeout_seconds
            ),
            "morning_summary_enabled": bool(tg_meta.get("morning_summary_enabled", True)),
            "morning_summary_time": str(tg_meta.get("morning_summary_time") or DEFAULT_MORNING_SUMMARY_TIME),
            "reminder_alerts_enabled": bool(tg_meta.get("reminder_alerts_enabled", True)),
            "alert_minutes_before": int(
                tg_meta.get("alert_minutes_before")
                if tg_meta.get("alert_minutes_before") is not None
                else DEFAULT_ALERT_MINUTES_BEFORE
            ),
            "runtime": telegram_runtime_status or {"state": "stopped", "username": None, "error": None},
        }
    elif env_tg_token:
        telegram_out = {
            "enabled": bool(parse_allowed_user_ids(env_tg_allowed)),
            "configured": True,
            "source": "env",
            "secret_hint": mask_secret_hint(env_tg_token),
            "allowed_user_ids": env_tg_allowed,
            "poll_timeout_seconds": int(settings.telegram_poll_timeout_seconds),
            "morning_summary_enabled": True,
            "morning_summary_time": DEFAULT_MORNING_SUMMARY_TIME,
            "reminder_alerts_enabled": True,
            "alert_minutes_before": DEFAULT_ALERT_MINUTES_BEFORE,
            "runtime": telegram_runtime_status or {"state": "stopped", "username": None, "error": None},
        }
    else:
        telegram_out = {
            "enabled": False,
            "configured": False,
            "source": "none",
            "secret_hint": None,
            "allowed_user_ids": "",
            "poll_timeout_seconds": int(settings.telegram_poll_timeout_seconds),
            "morning_summary_enabled": True,
            "morning_summary_time": DEFAULT_MORNING_SUMMARY_TIME,
            "reminder_alerts_enabled": True,
            "alert_minutes_before": DEFAULT_ALERT_MINUTES_BEFORE,
            "runtime": telegram_runtime_status or {"state": "stopped", "username": None, "error": None},
        }

    cal_record = _get_record(db, CALENDAR_ICS_KEY)
    if cal_record is not None:
        cal_meta = _load_json(cal_record.config_json)
        raw_alarm = cal_meta.get("alarm_minutes_before", 15)
        calendar_out = {
            "enabled": bool(cal_record.is_enabled) and bool(cal_record.encrypted_secret),
            "configured": bool(cal_record.encrypted_secret),
            "secret_hint": cal_record.secret_hint if cal_record.encrypted_secret else None,
            "include_reminders": bool(cal_meta.get("include_reminders", True)),
            "include_time_blocks": bool(cal_meta.get("include_time_blocks", True)),
            "include_project_tasks": bool(cal_meta.get("include_project_tasks", True)),
            "include_completed": bool(cal_meta.get("include_completed", False)),
            "alarm_minutes_before": int(raw_alarm) if raw_alarm is not None else None,
        }
    else:
        calendar_out = {
            "enabled": False,
            "configured": False,
            "secret_hint": None,
            "include_reminders": True,
            "include_time_blocks": True,
            "include_project_tasks": True,
            "include_completed": False,
            "alarm_minutes_before": 15,
        }

    return {
        "vault": vault_status(),
        "ai": {
            "active_provider": active_provider,
            "active_source": active_source,
            "env_fallback_available": env_ai_configured,
            "providers": providers_out,
        },
        "telegram": telegram_out,
        "calendar": calendar_out,
    }
