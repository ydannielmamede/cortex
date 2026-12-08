from collections import deque
import time

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from backend.app.api.deps import require_auth
from backend.app.core.config import settings
from backend.app.core.security import verify_password
from backend.app.db.session import get_db
from backend.app.schemas.integrations import (
    AIProviderId,
    CalendarActionOut,
    DeleteIntegrationIn,
    IntegrationsOverviewOut,
    IntegrationTestResultOut,
    SaveAIProviderIn,
    SaveCalendarIn,
    SaveTelegramIn,
    SetActiveAIProviderIn,
    TestAIProviderIn,
    TestTelegramIn,
)
from backend.app.services.ai_providers import (
    AI_PROVIDER_CATALOG,
    AIProviderError,
    ResolvedAIConfig,
    test_ai_connection,
    validate_custom_base_url,
)
from backend.app.services.integrations import (
    delete_ai_provider_config,
    delete_calendar_config,
    delete_telegram_config,
    get_integrations_overview,
    resolve_ai_config_for_provider,
    resolve_telegram_config,
    reveal_calendar_feed_path,
    rotate_calendar_token,
    save_ai_provider_config,
    save_calendar_config,
    save_telegram_config,
    set_active_ai_provider,
)
from backend.app.services.secret_vault import SecretVaultError
from backend.app.services.telegram_bot import TelegramAPIError, TelegramBotClient
from backend.app.services.telegram_notifications import format_morning_summary

router = APIRouter(prefix="/integrations", tags=["integrations"], dependencies=[Depends(require_auth)])

_RATE_LIMIT_WINDOW_SECONDS = 60.0
_RATE_LIMIT_MAX_ATTEMPTS = 20
_rate_buckets: dict[str, deque[float]] = {}


def _enforce_rate_limit(request: Request, action: str) -> None:
    client_host = request.client.host if request.client else "unknown"
    bucket_key = f"{action}:{client_host}"
    now = time.monotonic()
    bucket = _rate_buckets.setdefault(bucket_key, deque())
    while bucket and (now - bucket[0]) > _RATE_LIMIT_WINDOW_SECONDS:
        bucket.popleft()
    if len(bucket) >= _RATE_LIMIT_MAX_ATTEMPTS:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Muitas tentativas em sequência. Aguarde um minuto e tente novamente.",
        )
    bucket.append(now)


def _require_step_up_password(request: Request, password: str) -> None:
    _enforce_rate_limit(request, "write")
    if not verify_password(password):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Senha atual do Cortex incorreta. Confirme sua senha para alterar integrações.",
        )


def _telegram_runtime_status(request: Request) -> dict:
    manager = getattr(request.app.state, "telegram_manager", None)
    if manager is None:
        return {"state": "stopped", "username": None, "error": None}
    return manager.status()


async def _reload_telegram_manager(request: Request) -> dict:
    manager = getattr(request.app.state, "telegram_manager", None)
    if manager is None:
        return {"state": "stopped", "username": None, "error": None}
    return await manager.reload(settings)


@router.get("", response_model=IntegrationsOverviewOut)
def get_integrations(request: Request, db: Session = Depends(get_db)):
    return get_integrations_overview(
        db,
        telegram_runtime_status=_telegram_runtime_status(request),
    )


@router.put("/ai/{provider}", response_model=IntegrationsOverviewOut)
def update_ai_provider(
    provider: AIProviderId,
    payload: SaveAIProviderIn,
    request: Request,
    db: Session = Depends(get_db),
):
    _require_step_up_password(request, payload.current_password)
    try:
        save_ai_provider_config(
            db,
            provider=provider,
            model=payload.model,
            api_key=payload.api_key,
            base_url=payload.base_url,
            timeout_seconds=payload.timeout_seconds,
            activate=payload.activate,
        )
    except (AIProviderError, SecretVaultError, ValueError) as error:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(error))

    return get_integrations_overview(
        db,
        telegram_runtime_status=_telegram_runtime_status(request),
    )


@router.post("/ai/active", response_model=IntegrationsOverviewOut)
def activate_ai_provider(
    payload: SetActiveAIProviderIn,
    request: Request,
    db: Session = Depends(get_db),
):
    _require_step_up_password(request, payload.current_password)
    try:
        set_active_ai_provider(db, payload.provider)
    except (AIProviderError, ValueError) as error:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(error))

    return get_integrations_overview(
        db,
        telegram_runtime_status=_telegram_runtime_status(request),
    )


@router.post("/ai/{provider}/delete", response_model=IntegrationsOverviewOut)
def remove_ai_provider(
    provider: AIProviderId,
    payload: DeleteIntegrationIn,
    request: Request,
    db: Session = Depends(get_db),
):
    _require_step_up_password(request, payload.current_password)
    delete_ai_provider_config(db, provider)
    return get_integrations_overview(
        db,
        telegram_runtime_status=_telegram_runtime_status(request),
    )


@router.post("/ai/test", response_model=IntegrationTestResultOut)
async def test_ai_provider(
    payload: TestAIProviderIn,
    request: Request,
    db: Session = Depends(get_db),
):
    _enforce_rate_limit(request, "test")
    catalog = AI_PROVIDER_CATALOG[payload.provider]
    try:
        saved = resolve_ai_config_for_provider(db, payload.provider)
    except SecretVaultError as error:
        return IntegrationTestResultOut(ok=False, message=str(error))

    api_key = (payload.api_key or "").strip() or (saved.api_key if saved else "")
    if not api_key:
        return IntegrationTestResultOut(
            ok=False,
            message="Informe uma chave de API ou salve uma chave antes de testar.",
        )

    model = (payload.model or "").strip() or (saved.model if saved else catalog["default_model"])
    if catalog["requires_base_url"]:
        raw_url = (payload.base_url or "").strip() or (saved.base_url if saved else "")
        try:
            base_url = validate_custom_base_url(raw_url)
        except AIProviderError as error:
            return IntegrationTestResultOut(ok=False, message=str(error))
    else:
        base_url = catalog["fixed_base_url"]

    timeout = float(
        payload.timeout_seconds
        if payload.timeout_seconds is not None
        else (saved.timeout_seconds if saved else settings.ai_timeout_seconds)
    )
    config = ResolvedAIConfig(
        provider=payload.provider,
        base_url=base_url,
        api_key=api_key,
        model=model,
        timeout_seconds=timeout,
        source="ui",
    )
    ok, message = await test_ai_connection(config)
    return IntegrationTestResultOut(ok=ok, message=message)


@router.put("/telegram", response_model=IntegrationsOverviewOut)
async def update_telegram_integration(
    payload: SaveTelegramIn,
    request: Request,
    db: Session = Depends(get_db),
):
    _require_step_up_password(request, payload.current_password)
    try:
        save_telegram_config(
            db,
            enabled=payload.enabled,
            bot_token=payload.bot_token,
            allowed_user_ids=payload.allowed_user_ids,
            poll_timeout_seconds=payload.poll_timeout_seconds,
            morning_summary_enabled=payload.morning_summary_enabled,
            morning_summary_time=payload.morning_summary_time,
            reminder_alerts_enabled=payload.reminder_alerts_enabled,
            alert_minutes_before=payload.alert_minutes_before,
        )
    except (SecretVaultError, ValueError) as error:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(error))

    runtime_status = await _reload_telegram_manager(request)
    return get_integrations_overview(db, telegram_runtime_status=runtime_status)


@router.post("/telegram/delete", response_model=IntegrationsOverviewOut)
async def remove_telegram_integration(
    payload: DeleteIntegrationIn,
    request: Request,
    db: Session = Depends(get_db),
):
    _require_step_up_password(request, payload.current_password)
    delete_telegram_config(db)
    runtime_status = await _reload_telegram_manager(request)
    return get_integrations_overview(db, telegram_runtime_status=runtime_status)


@router.post("/telegram/test", response_model=IntegrationTestResultOut)
async def test_telegram_integration(
    payload: TestTelegramIn,
    request: Request,
    db: Session = Depends(get_db),
):
    _enforce_rate_limit(request, "test")
    token = (payload.bot_token or "").strip()
    if not token:
        resolved = resolve_telegram_config(db)
        token = resolved.token
    if not token:
        return IntegrationTestResultOut(
            ok=False,
            message="Informe o token do bot do Telegram ou salve um token antes de testar.",
        )

    client = TelegramBotClient(token=token, poll_timeout_seconds=10)
    try:
        bot_info = await client.get_me()
    except TelegramAPIError as error:
        return IntegrationTestResultOut(ok=False, message=str(error))
    finally:
        await client.close()

    username = bot_info.get("username")
    first_name = bot_info.get("first_name") or "Bot"
    label = f"{first_name} (@{username})" if username else first_name
    return IntegrationTestResultOut(
        ok=True,
        message=f"Bot autenticado com sucesso no Telegram: {label}.",
        username=username,
    )


@router.post("/telegram/send-summary", response_model=IntegrationTestResultOut)
async def send_telegram_summary_now(
    request: Request,
    db: Session = Depends(get_db),
):
    _enforce_rate_limit(request, "test")
    resolved = resolve_telegram_config(db)
    if not resolved.token:
        return IntegrationTestResultOut(
            ok=False,
            message="Salve o token do bot do Telegram antes de enviar o resumo.",
        )
    if not resolved.allowed_user_ids:
        return IntegrationTestResultOut(
            ok=False,
            message="Configure pelo menos um ID numérico autorizado antes de enviar o resumo.",
        )

    summary_text = format_morning_summary(db)
    client = TelegramBotClient(token=resolved.token, poll_timeout_seconds=10)
    sent = 0
    last_error = ""
    try:
        for uid in sorted(resolved.allowed_user_ids):
            try:
                await client.send_message(uid, summary_text)
                sent += 1
            except TelegramAPIError as error:
                last_error = str(error)
    finally:
        await client.close()

    if sent == 0:
        return IntegrationTestResultOut(
            ok=False,
            message=last_error or "Não foi possível enviar o resumo no Telegram.",
        )
    return IntegrationTestResultOut(
        ok=True,
        message=f"Resumo enviado agora no Telegram ({sent} destinatário(s)).",
    )


@router.put("/calendar", response_model=CalendarActionOut)
def update_calendar_integration(
    payload: SaveCalendarIn,
    request: Request,
    db: Session = Depends(get_db),
):
    _require_step_up_password(request, payload.current_password)
    try:
        feed_path = save_calendar_config(
            db,
            enabled=payload.enabled,
            include_reminders=payload.include_reminders,
            include_time_blocks=payload.include_time_blocks,
            include_project_tasks=payload.include_project_tasks,
            include_completed=payload.include_completed,
            alarm_minutes_before=payload.alarm_minutes_before,
        )
    except (SecretVaultError, ValueError) as error:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(error))

    overview = get_integrations_overview(
        db,
        telegram_runtime_status=_telegram_runtime_status(request),
    )
    return CalendarActionOut(overview=overview, feed_path=feed_path if payload.enabled else None)


@router.post("/calendar/reveal", response_model=CalendarActionOut)
def reveal_calendar_integration_link(
    payload: DeleteIntegrationIn,
    request: Request,
    db: Session = Depends(get_db),
):
    _require_step_up_password(request, payload.current_password)
    try:
        feed_path = reveal_calendar_feed_path(db)
    except ValueError as error:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(error))

    overview = get_integrations_overview(
        db,
        telegram_runtime_status=_telegram_runtime_status(request),
    )
    return CalendarActionOut(overview=overview, feed_path=feed_path)


@router.post("/calendar/rotate", response_model=CalendarActionOut)
def rotate_calendar_integration_link(
    payload: DeleteIntegrationIn,
    request: Request,
    db: Session = Depends(get_db),
):
    _require_step_up_password(request, payload.current_password)
    try:
        feed_path = rotate_calendar_token(db)
    except (SecretVaultError, ValueError) as error:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(error))

    overview = get_integrations_overview(
        db,
        telegram_runtime_status=_telegram_runtime_status(request),
    )
    return CalendarActionOut(overview=overview, feed_path=feed_path)


@router.post("/calendar/delete", response_model=IntegrationsOverviewOut)
def remove_calendar_integration(
    payload: DeleteIntegrationIn,
    request: Request,
    db: Session = Depends(get_db),
):
    _require_step_up_password(request, payload.current_password)
    delete_calendar_config(db)
    return get_integrations_overview(
        db,
        telegram_runtime_status=_telegram_runtime_status(request),
    )
