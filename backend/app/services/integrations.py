from dataclasses import dataclass
import json
import logging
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

logger = logging.getLogger(__name__)

AI_ACTIVE_KEY = "ai_active"
TELEGRAM_BOT_KEY = "telegram_bot"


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

            return ResolvedTelegramConfig(
                enabled=bool(record.is_enabled),
                token=token,
                allowed_user_ids=allowed_ids,
                allowed_user_ids_raw=allowed_raw,
                poll_timeout_seconds=poll_timeout,
                preview_ttl_seconds=float(settings.telegram_preview_ttl_seconds),
                source="ui",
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
) -> None:
    cleaned_allowed = allowed_user_ids.strip()
    parsed_ids = parse_allowed_user_ids(cleaned_allowed)
    if enabled and not parsed_ids:
        raise ValueError("Informe pelo menos um ID numérico válido em IDs autorizados do Telegram.")

    timeout = int(poll_timeout_seconds if poll_timeout_seconds is not None else settings.telegram_poll_timeout_seconds)
    if timeout < 5 or timeout > 60:
        raise ValueError("O timeout de polling do Telegram deve ficar entre 5 e 60 segundos.")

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
        },
        ensure_ascii=False,
    )
    db.commit()


def delete_telegram_config(db: Session) -> None:
    record = _get_record(db, TELEGRAM_BOT_KEY)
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
            "runtime": telegram_runtime_status or {"state": "stopped", "username": None, "error": None},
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
    }
