import asyncio
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from datetime import datetime
import html
import logging
import re
import secrets
import time
from typing import Any

import httpx
from sqlalchemy.orm import Session

from backend.app.db.session import SessionLocal
from backend.app.schemas.capture import CapturePreviewOut, TaskPreview
from backend.app.services.ai_capture import AICaptureError
from backend.app.services.capture_confirm import confirm_capture_preview
from backend.app.services.capture_dates import format_minutes_to_hhmm
from backend.app.services.task_scheduling import local_now
from backend.app.services.telegram_notifications import (
    DEFAULT_ALERT_MINUTES_BEFORE,
    DEFAULT_MORNING_SUMMARY_TIME,
    NOTIFY_CALLBACK_PREFIX,
    TelegramNotificationConfig,
    execute_notification_action,
    format_morning_summary,
    run_telegram_notification_tick,
)

logger = logging.getLogger(__name__)

MAX_CAPTURE_INPUT_LENGTH = 4000
MAX_TELEGRAM_MESSAGE_LENGTH = 4000
MAX_MANUAL_TITLE_LENGTH = 200
MAX_PENDING_PREVIEWS = 100
CALLBACK_PREFIX = "capture:"

_RECURRENCE_LABELS = {
    "daily": "todos os dias",
    "weekdays": "dias úteis",
    "weekly": "semanal",
    "monthly": "mensal",
    "every_n_days": "a cada intervalo de dias",
}
_WEEKDAY_SHORT = {
    1: "seg",
    2: "ter",
    3: "qua",
    4: "qui",
    5: "sex",
    6: "sáb",
    7: "dom",
}


_TELEGRAM_TOKEN_URL_PATTERN = re.compile(r"/bot[^/\s]+/")


class _RedactTelegramTokenFilter(logging.Filter):
    def filter(self, record: logging.LogRecord) -> bool:
        if isinstance(record.msg, str) and "/bot" in record.msg:
            record.msg = _TELEGRAM_TOKEN_URL_PATTERN.sub("/bot<REDACTED>/", record.msg)
        if record.args:
            if isinstance(record.args, dict):
                record.args = {
                    key: _TELEGRAM_TOKEN_URL_PATTERN.sub("/bot<REDACTED>/", val)
                    if isinstance(val, str)
                    else val
                    for key, val in record.args.items()
                }
            elif isinstance(record.args, tuple):
                record.args = tuple(
                    _TELEGRAM_TOKEN_URL_PATTERN.sub("/bot<REDACTED>/", val)
                    if isinstance(val, str)
                    else val
                    for val in record.args
                )
        return True


def _install_httpx_redaction() -> None:
    for logger_name in ("httpx", "httpcore"):
        target = logging.getLogger(logger_name)
        if not any(isinstance(f, _RedactTelegramTokenFilter) for f in target.filters):
            target.addFilter(_RedactTelegramTokenFilter())
        if target.level == logging.NOTSET or target.level < logging.WARNING:
            target.setLevel(logging.WARNING)


class TelegramAPIError(Exception):
    """Erro de comunicação com a Bot API do Telegram sem expor o token."""


def parse_allowed_user_ids(raw: str) -> set[int]:
    allowed: set[int] = set()
    for part in raw.split(","):
        cleaned = part.strip()
        if not cleaned:
            continue
        try:
            user_id = int(cleaned)
        except ValueError:
            logger.warning("Ignorando TELEGRAM_ALLOWED_USER_IDS inválido: valor não numérico")
            continue
        if user_id > 0:
            allowed.add(user_id)
    return allowed


def _truncate_message(text: str, limit: int = MAX_TELEGRAM_MESSAGE_LENGTH) -> str:
    if len(text) <= limit:
        return text
    suffix = "\n\n<i>… mensagem resumida pelo limite do Telegram.</i>"
    return text[: max(0, limit - len(suffix))] + suffix


def _format_due(due_at: datetime | None) -> str | None:
    if due_at is None:
        return None
    if due_at.hour == 0 and due_at.minute == 0:
        return due_at.strftime("%d/%m/%Y")
    return due_at.strftime("%d/%m/%Y às %H:%M")


def _format_recurrence(task: TaskPreview) -> str | None:
    rec = task.recurrence
    if rec is None:
        return None
    if rec.frequency == "weekly" and rec.weekdays:
        days = ", ".join(_WEEKDAY_SHORT.get(day, str(day)) for day in rec.weekdays)
        return f"toda semana ({days})"
    if rec.frequency == "every_n_days":
        return f"a cada {rec.interval} dia(s)"
    if rec.frequency == "monthly" and rec.day_of_month:
        return f"todo mês no dia {rec.day_of_month}"
    return _RECURRENCE_LABELS.get(rec.frequency, rec.frequency)


def _format_task_line(task: TaskPreview) -> str:
    title = html.escape(task.title)
    if task.is_project:
        return f"• <b>[Projeto]</b> {title}"

    tag = "[Lembrete]" if task.is_reminder else "[Tarefa]"
    details: list[str] = []

    if task.project_name:
        project_label = html.escape(task.project_name)
        if task.directory_name:
            project_label += f" / {html.escape(task.directory_name)}"
        details.append(f"projeto: {project_label}")

    due_text = _format_due(task.due_at)
    if due_text:
        details.append(f"data: {due_text}")

    if task.is_reminder and task.category and task.category != "Sem categoria":
        details.append(f"categoria: {html.escape(task.category)}")

    recurrence_text = _format_recurrence(task)
    if recurrence_text:
        details.append(f"repete: {recurrence_text}")

    if task.priority != "média":
        details.append(f"prioridade: {html.escape(task.priority)}")

    if task.subtasks:
        details.append(f"{len(task.subtasks)} subtarefa(s)")

    if task.invalid_date:
        details.append(f"data inválida: {html.escape(task.invalid_date.expression)}")

    if task.needs_clarification:
        details.append("título amplo (revise depois no app)")

    suffix = f"\n  <i>{' · '.join(details)}</i>" if details else ""
    return f"• <b>{tag}</b> {title}{suffix}"


def format_preview_message(preview: CapturePreviewOut) -> str:
    lines = ["<b>Prévia da captura no Cortex</b>", ""]

    for task in preview.tasks:
        lines.append(_format_task_line(task))

    for directory in preview.directories:
        dir_name = html.escape(directory.name)
        project_name = html.escape(directory.project_name)
        lines.append(f"• <b>[Diretório]</b> {dir_name} <i>(em {project_name})</i>")

    for block in preview.time_blocks:
        label = html.escape(block.title or block.task_title or "Bloco de tempo")
        start = block.start_time or (
            format_minutes_to_hhmm(block.start_minute) if block.start_minute is not None else "?"
        )
        end = block.end_time or (
            format_minutes_to_hhmm(block.end_minute) if block.end_minute is not None else "?"
        )
        day = block.block_date.strftime("%d/%m/%Y") if block.block_date else "hoje"
        lines.append(f"• <b>[Bloco]</b> {label}\n  <i>{day} · {start}–{end}</i>")

    lines.extend(["", "Confirme abaixo para salvar ou cancele para descartar."])
    return _truncate_message("\n".join(lines))


def format_confirm_result(preview: CapturePreviewOut, result: dict[str, Any]) -> str:
    saved = int(result.get("saved", 0))
    errors = [
        item.get("error")
        for group in ("tasks", "directories", "time_blocks")
        for item in result.get(group, [])
        if item.get("error")
    ]
    base = format_preview_message(preview).rsplit("\n\n", 1)[0]
    if errors:
        status_line = f"⚠️ Salvo parcialmente: {saved} item(ns) salvo(s), {len(errors)} erro(s)."
    else:
        status_line = f"✅ Salvo no Cortex ({saved} item(ns))."
    return _truncate_message(f"{base}\n\n<b>{status_line}</b>")


def _preview_keyboard(token: str) -> dict[str, Any]:
    return {
        "inline_keyboard": [
            [
                {"text": "✅ Confirmar", "callback_data": f"{CALLBACK_PREFIX}confirm:{token}"},
                {"text": "❌ Cancelar", "callback_data": f"{CALLBACK_PREFIX}cancel:{token}"},
            ]
        ]
    }


@dataclass(frozen=True)
class PendingPreview:
    token: str
    chat_id: int
    user_id: int
    preview: CapturePreviewOut
    created_at: float


class PendingPreviewStore:
    def __init__(
        self,
        ttl_seconds: float = 900.0,
        max_items: int = MAX_PENDING_PREVIEWS,
        clock: Callable[[], float] = time.monotonic,
    ):
        self._ttl_seconds = ttl_seconds
        self._max_items = max_items
        self._clock = clock
        self._items: dict[str, PendingPreview] = {}

    def prune(self) -> None:
        now = self._clock()
        expired = [
            token
            for token, entry in self._items.items()
            if (now - entry.created_at) > self._ttl_seconds
        ]
        for token in expired:
            self._items.pop(token, None)

    def create(self, chat_id: int, user_id: int, preview: CapturePreviewOut) -> PendingPreview:
        self.prune()
        if len(self._items) >= self._max_items:
            oldest_token = min(self._items, key=lambda key: self._items[key].created_at)
            self._items.pop(oldest_token, None)
        token = secrets.token_urlsafe(8)
        entry = PendingPreview(
            token=token,
            chat_id=chat_id,
            user_id=user_id,
            preview=preview,
            created_at=self._clock(),
        )
        self._items[token] = entry
        return entry

    def pop(self, token: str, *, chat_id: int, user_id: int) -> PendingPreview | None:
        self.prune()
        entry = self._items.get(token)
        if entry is None:
            return None
        if entry.chat_id != chat_id or entry.user_id != user_id:
            return None
        return self._items.pop(token, None)

    def clear_for_chat(self, chat_id: int, user_id: int) -> int:
        self.prune()
        tokens = [
            token
            for token, entry in self._items.items()
            if entry.chat_id == chat_id and entry.user_id == user_id
        ]
        for token in tokens:
            self._items.pop(token, None)
        return len(tokens)


class TelegramBotClient:
    def __init__(
        self,
        token: str,
        poll_timeout_seconds: int = 25,
        client: httpx.AsyncClient | None = None,
    ):
        _install_httpx_redaction()
        self._base_url = f"https://api.telegram.org/bot{token}"
        self._poll_timeout_seconds = max(1, int(poll_timeout_seconds))
        self._owns_client = client is None
        self._client = client or httpx.AsyncClient(
            timeout=httpx.Timeout(self._poll_timeout_seconds + 15.0, connect=10.0)
        )

    async def close(self) -> None:
        if self._owns_client:
            await self._client.aclose()

    async def _request(self, method: str, payload: dict[str, Any]) -> Any:
        url = f"{self._base_url}/{method}"
        try:
            response = await self._client.post(url, json=payload)
        except httpx.HTTPError as error:
            raise TelegramAPIError(
                f"Falha de rede ao chamar Telegram ({method}): {type(error).__name__}"
            ) from None

        if response.status_code != 200:
            raise TelegramAPIError(
                f"Telegram retornou HTTP {response.status_code} em {method}"
            )

        try:
            data = response.json()
        except ValueError:
            raise TelegramAPIError(f"Resposta JSON inválida do Telegram em {method}") from None

        if not isinstance(data, dict) or not data.get("ok"):
            description = data.get("description") if isinstance(data, dict) else "erro desconhecido"
            raise TelegramAPIError(f"Erro na API do Telegram ({method}): {description}")

        return data.get("result")

    async def get_me(self) -> dict[str, Any]:
        result = await self._request("getMe", {})
        return result if isinstance(result, dict) else {}

    async def get_updates(self, offset: int | None = None) -> list[dict[str, Any]]:
        payload: dict[str, Any] = {
            "timeout": self._poll_timeout_seconds,
            "allowed_updates": ["message", "callback_query"],
        }
        if offset is not None:
            payload["offset"] = offset
        result = await self._request("getUpdates", payload)
        return result if isinstance(result, list) else []

    async def send_chat_action(self, chat_id: int, action: str = "typing") -> None:
        try:
            await self._request("sendChatAction", {"chat_id": chat_id, "action": action})
        except TelegramAPIError:
            logger.debug("Não foi possível enviar ação de digitação ao Telegram")

    async def send_message(
        self,
        chat_id: int,
        text: str,
        *,
        reply_markup: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        payload: dict[str, Any] = {
            "chat_id": chat_id,
            "text": _truncate_message(text),
            "parse_mode": "HTML",
        }
        if reply_markup is not None:
            payload["reply_markup"] = reply_markup
        return await self._request("sendMessage", payload)

    async def edit_message_text(
        self,
        chat_id: int,
        message_id: int,
        text: str,
        *,
        reply_markup: dict[str, Any] | None = None,
    ) -> None:
        payload: dict[str, Any] = {
            "chat_id": chat_id,
            "message_id": message_id,
            "text": _truncate_message(text),
            "parse_mode": "HTML",
        }
        if reply_markup is not None:
            payload["reply_markup"] = reply_markup
        await self._request("editMessageText", payload)

    async def answer_callback_query(
        self,
        callback_query_id: str,
        text: str | None = None,
    ) -> None:
        payload: dict[str, Any] = {"callback_query_id": callback_query_id}
        if text:
            payload["text"] = text[:180]
        await self._request("answerCallbackQuery", payload)


def _help_message() -> str:
    return (
        "<b>Cortex Bot</b>\n\n"
        "Envie qualquer mensagem em texto livre para capturar lembretes, tarefas ou projetos com IA. "
        "Eu vou mostrar uma prévia com botões para você <b>Confirmar</b> ou <b>Cancelar</b> antes de salvar.\n\n"
        "<b>Comandos disponíveis:</b>\n"
        "• <code>/resumo</code> — mostra o resumo do dia (atrasadas, lembretes e agenda)\n"
        "• <code>/lembrete título</code> — cria prévia manual de lembrete para hoje (sem usar IA)\n"
        "• <code>/cancelar</code> — descarta prévias pendentes\n"
        "• <code>/ajuda</code> — mostra esta mensagem"
    )


def _build_manual_reminder_preview(raw_title: str) -> CapturePreviewOut:
    today_start = local_now().replace(hour=0, minute=0, second=0, microsecond=0)
    task = TaskPreview(
        title=raw_title,
        item_type="reminder",
        is_reminder=True,
        is_project=False,
        priority="média",
        due_at=today_start,
    )
    return CapturePreviewOut(tasks=[task])


class TelegramCaptureBot:
    def __init__(
        self,
        client: TelegramBotClient,
        allowed_user_ids: set[int],
        *,
        session_factory: Callable[[], Session] = SessionLocal,
        preview_fn: Callable[[Session, str], Awaitable[CapturePreviewOut]] | None = None,
        confirm_fn: Callable[[Session, CapturePreviewOut], dict[str, Any]] = confirm_capture_preview,
        preview_store: PendingPreviewStore | None = None,
    ):
        if preview_fn is None:
            from backend.app.services.capture_preview import generate_capture_preview

            preview_fn = generate_capture_preview
        self._client = client
        self._allowed_user_ids = set(allowed_user_ids)
        self._session_factory = session_factory
        self._preview_fn = preview_fn
        self._confirm_fn = confirm_fn
        self._preview_store = preview_store or PendingPreviewStore()

    def _is_authorized(self, user_id: Any) -> bool:
        return isinstance(user_id, int) and user_id in self._allowed_user_ids

    async def handle_update(self, update: dict[str, Any]) -> None:
        if "callback_query" in update:
            await self._handle_callback_query(update["callback_query"])
        elif "message" in update:
            await self._handle_message(update["message"])

    async def _handle_message(self, message: dict[str, Any]) -> None:
        sender = message.get("from") or {}
        user_id = sender.get("id")
        chat = message.get("chat") or {}
        chat_id = chat.get("id")
        chat_type = chat.get("type")
        if not isinstance(chat_id, int):
            return
        if chat_type is not None and chat_type != "private":
            return

        if not self._is_authorized(user_id):
            logger.warning("Telegram: mensagem ignorada de user_id não autorizado (%s)", user_id)
            return

        raw_text = message.get("text")
        if not isinstance(raw_text, str) or not raw_text.strip():
            await self._client.send_message(
                chat_id,
                "Por enquanto eu aceito apenas mensagens de texto. Envie o que deseja capturar ou use <code>/ajuda</code>.",
            )
            return

        text = raw_text.strip()
        if text.startswith("/"):
            await self._handle_command(chat_id, user_id, text)
            return

        if len(text) > MAX_CAPTURE_INPUT_LENGTH:
            await self._client.send_message(
                chat_id,
                f"A mensagem passou do limite de {MAX_CAPTURE_INPUT_LENGTH} caracteres. "
                "Divida em mensagens menores e tente novamente.",
            )
            return

        await self._handle_capture_text(chat_id, user_id, text)

    async def _handle_command(self, chat_id: int, user_id: int, text: str) -> None:
        parts = text.split(maxsplit=1)
        command = parts[0].split("@", 1)[0].lower()
        argument = parts[1].strip() if len(parts) > 1 else ""

        if command in {"/start", "/ajuda", "/help"}:
            await self._client.send_message(chat_id, _help_message())
            return

        if command in {"/resumo", "/hoje"}:
            db = self._session_factory()
            try:
                summary_text = format_morning_summary(db)
            finally:
                db.close()
            await self._client.send_message(chat_id, summary_text)
            return

        if command == "/cancelar":
            cleared = self._preview_store.clear_for_chat(chat_id, user_id)
            if cleared:
                await self._client.send_message(chat_id, f"❌ {cleared} prévia(s) pendente(s) cancelada(s).")
            else:
                await self._client.send_message(chat_id, "Não há nenhuma prévia pendente para cancelar.")
            return

        if command == "/lembrete":
            if not argument:
                await self._client.send_message(
                    chat_id,
                    "Informe o título do lembrete. Exemplo: <code>/lembrete Pagar boleto de luz</code>",
                )
                return
            if len(argument) > MAX_MANUAL_TITLE_LENGTH:
                await self._client.send_message(
                    chat_id,
                    f"O título do lembrete pode ter no máximo {MAX_MANUAL_TITLE_LENGTH} caracteres.",
                )
                return
            preview = _build_manual_reminder_preview(argument)
            pending = self._preview_store.create(chat_id, user_id, preview)
            await self._client.send_message(
                chat_id,
                format_preview_message(preview),
                reply_markup=_preview_keyboard(pending.token),
            )
            return

        await self._client.send_message(
            chat_id,
            "Comando não reconhecido. Use <code>/ajuda</code> para ver os comandos disponíveis.",
        )

    async def _handle_capture_text(self, chat_id: int, user_id: int, text: str) -> None:
        await self._client.send_chat_action(chat_id, "typing")
        db = self._session_factory()
        try:
            preview = await self._preview_fn(db, text)
        except AICaptureError as error:
            await self._client.send_message(
                chat_id,
                f"Não consegui interpretar com a IA: {html.escape(str(error))}\n\n"
                "Se preferir continuar sem IA, use <code>/lembrete título</code>.",
            )
            return
        except Exception:
            logger.exception("Erro inesperado ao gerar prévia pelo bot do Telegram")
            await self._client.send_message(
                chat_id,
                "Ocorreu um erro interno ao gerar a prévia. Tente novamente ou use <code>/lembrete título</code>.",
            )
            return
        finally:
            db.close()

        if not preview.tasks and not preview.directories and not preview.time_blocks:
            await self._client.send_message(
                chat_id,
                "Não encontrei nenhum lembrete, tarefa ou projeto acionável nessa mensagem. "
                "Tente reformular ou use <code>/lembrete título</code>.",
            )
            return

        pending = self._preview_store.create(chat_id, user_id, preview)
        await self._client.send_message(
            chat_id,
            format_preview_message(preview),
            reply_markup=_preview_keyboard(pending.token),
        )

    async def _handle_callback_query(self, callback: dict[str, Any]) -> None:
        callback_id = callback.get("id")
        sender = callback.get("from") or {}
        user_id = sender.get("id")
        message = callback.get("message") or {}
        chat = message.get("chat") or {}
        chat_id = chat.get("id")
        message_id = message.get("message_id")
        data = callback.get("data") or ""

        if not isinstance(callback_id, str) or not isinstance(chat_id, int):
            return

        if not self._is_authorized(user_id):
            logger.warning("Telegram: callback ignorado de user_id não autorizado (%s)", user_id)
            return

        if data.startswith(NOTIFY_CALLBACK_PREFIX):
            await self._handle_notification_callback(callback_id, chat_id, message_id, data)
            return

        if not data.startswith(CALLBACK_PREFIX):
            await self._client.answer_callback_query(callback_id)
            return

        parts = data[len(CALLBACK_PREFIX) :].split(":", 1)
        if len(parts) != 2 or parts[0] not in {"confirm", "cancel"}:
            await self._client.answer_callback_query(callback_id, "Ação inválida.")
            return

        action, token = parts
        pending = self._preview_store.pop(token, chat_id=chat_id, user_id=user_id)
        if pending is None:
            await self._client.answer_callback_query(
                callback_id,
                "Essa prévia expirou ou já foi processada.",
            )
            if isinstance(message_id, int):
                try:
                    await self._client.edit_message_text(
                        chat_id,
                        message_id,
                        "⌛ Essa prévia expirou ou já foi processada. Envie a mensagem novamente.",
                    )
                except TelegramAPIError:
                    pass
            return

        if action == "cancel":
            await self._client.answer_callback_query(callback_id, "Captura cancelada.")
            if isinstance(message_id, int):
                base = format_preview_message(pending.preview).rsplit("\n\n", 1)[0]
                await self._client.edit_message_text(
                    chat_id,
                    message_id,
                    f"{base}\n\n<b>❌ Captura cancelada.</b>",
                )
            return

        db = self._session_factory()
        try:
            result = self._confirm_fn(db, pending.preview)
        except Exception:
            logger.exception("Erro inesperado ao salvar captura confirmada no Telegram")
            await self._client.answer_callback_query(callback_id, "Erro ao salvar no Cortex.")
            await self._client.send_message(
                chat_id,
                "Não foi possível salvar os itens no Cortex. Tente enviar a mensagem novamente.",
            )
            return
        finally:
            db.close()

        saved = int(result.get("saved", 0))
        await self._client.answer_callback_query(
            callback_id,
            f"Salvo no Cortex ({saved} item(ns))!",
        )
        final_text = format_confirm_result(pending.preview, result)
        if isinstance(message_id, int):
            try:
                await self._client.edit_message_text(chat_id, message_id, final_text)
                return
            except TelegramAPIError:
                logger.warning("Não foi possível editar mensagem de confirmação no Telegram; enviando nova mensagem.")
        await self._client.send_message(chat_id, final_text)

    async def _handle_notification_callback(
        self,
        callback_id: str,
        chat_id: int,
        message_id: Any,
        data: str,
    ) -> None:
        parts = data[len(NOTIFY_CALLBACK_PREFIX) :].split(":", 1)
        if len(parts) != 2:
            await self._client.answer_callback_query(callback_id, "Ação inválida.")
            return
        action, raw_id = parts
        try:
            item_id = int(raw_id)
        except ValueError:
            await self._client.answer_callback_query(callback_id, "Identificador inválido.")
            return

        db = self._session_factory()
        try:
            _, toast, result_html = execute_notification_action(db, action, item_id)
        except Exception:
            logger.exception("Erro ao executar ação rápida de notificação no Telegram")
            await self._client.answer_callback_query(callback_id, "Erro ao atualizar no Cortex.")
            return
        finally:
            db.close()

        await self._client.answer_callback_query(callback_id, toast)
        if isinstance(message_id, int):
            try:
                await self._client.edit_message_text(chat_id, message_id, result_html)
                return
            except TelegramAPIError:
                logger.debug("Não foi possível editar mensagem de notificação no Telegram")
        await self._client.send_message(chat_id, result_html)

    async def run_forever(self) -> None:
        offset: int | None = None
        backoff_seconds = 2.0
        logger.info(
            "Bot do Telegram iniciado em modo long polling (%d usuário(s) autorizado(s)).",
            len(self._allowed_user_ids),
        )
        while True:
            try:
                updates = await self._client.get_updates(offset=offset)
                backoff_seconds = 2.0
                for update in updates:
                    update_id = update.get("update_id")
                    if isinstance(update_id, int):
                        offset = update_id + 1
                    try:
                        await self.handle_update(update)
                    except asyncio.CancelledError:
                        raise
                    except Exception:
                        logger.exception("Erro ao processar atualização do Telegram")
            except asyncio.CancelledError:
                raise
            except TelegramAPIError as error:
                logger.warning("%s. Tentando novamente em %.0fs.", error, backoff_seconds)
                await asyncio.sleep(backoff_seconds)
                backoff_seconds = min(backoff_seconds * 2.0, 30.0)
            except Exception:
                logger.exception("Erro inesperado no polling do Telegram")
                await asyncio.sleep(backoff_seconds)
                backoff_seconds = min(backoff_seconds * 2.0, 30.0)


def build_telegram_bot_from_settings(app_settings: Any) -> tuple[TelegramBotClient, TelegramCaptureBot] | None:
    token = (getattr(app_settings, "telegram_bot_token", "") or "").strip()
    if not token:
        return None

    allowed_ids = parse_allowed_user_ids(
        getattr(app_settings, "telegram_allowed_user_ids", "") or ""
    )
    if not allowed_ids:
        logger.warning(
            "TELEGRAM_BOT_TOKEN está configurado, mas TELEGRAM_ALLOWED_USER_IDS está vazio ou inválido. "
            "Bot do Telegram não será iniciado por segurança."
        )
        return None

    poll_timeout = int(getattr(app_settings, "telegram_poll_timeout_seconds", 25) or 25)
    preview_ttl = float(getattr(app_settings, "telegram_preview_ttl_seconds", 900) or 900)
    client = TelegramBotClient(token=token, poll_timeout_seconds=poll_timeout)
    store = PendingPreviewStore(ttl_seconds=preview_ttl)
    bot = TelegramCaptureBot(
        client=client,
        allowed_user_ids=allowed_ids,
        preview_store=store,
    )
    return client, bot


class TelegramBotManager:
    """Gerencia o ciclo de vida e hot-reload do bot Telegram sem reiniciar o servidor."""

    def __init__(
        self,
        *,
        session_factory: Callable[[], Session] = SessionLocal,
        runtime_builder: Callable[[Any], tuple[TelegramBotClient, TelegramCaptureBot] | None] = build_telegram_bot_from_settings,
    ):
        self._session_factory = session_factory
        self._runtime_builder = runtime_builder
        self._lock = asyncio.Lock()
        self._client: TelegramBotClient | None = None
        self._task: asyncio.Task | None = None
        self._notify_task: asyncio.Task | None = None
        self._state: str = "stopped"
        self._username: str | None = None
        self._error: str | None = None

    def status(self) -> dict[str, Any]:
        running = self._task is not None and not self._task.done()
        state = self._state if running else ("error" if self._error else "stopped")
        return {
            "state": state,
            "username": self._username,
            "error": self._error,
        }

    async def _stop_locked(self) -> None:
        task = self._task
        notify_task = self._notify_task
        client = self._client
        self._task = None
        self._notify_task = None
        self._client = None
        self._state = "stopped"
        self._username = None
        for running_task in (notify_task, task):
            if running_task is not None:
                running_task.cancel()
                try:
                    await running_task
                except asyncio.CancelledError:
                    pass
                except Exception:
                    logger.debug("Task anterior do Telegram encerrou com erro durante parada")
        if client is not None:
            await client.close()

    async def _run_notifications_loop(
        self,
        client: TelegramBotClient,
        config: TelegramNotificationConfig,
        interval_seconds: float = 30.0,
    ) -> None:
        while True:
            try:
                db = self._session_factory()
                try:
                    await run_telegram_notification_tick(db, client, config)
                finally:
                    db.close()
            except asyncio.CancelledError:
                raise
            except Exception:
                logger.exception("Erro no ciclo de notificações proativas do Telegram")
            await asyncio.sleep(interval_seconds)

    async def stop(self) -> None:
        async with self._lock:
            self._error = None
            await self._stop_locked()

    async def reload(self, app_settings: Any) -> dict[str, Any]:
        from types import SimpleNamespace

        from backend.app.services.integrations import resolve_telegram_config

        async with self._lock:
            await self._stop_locked()
            self._error = None

            db = self._session_factory()
            try:
                resolved = resolve_telegram_config(db)
            except Exception:
                logger.exception("Erro ao carregar configuração do bot do Telegram do banco")
                self._error = "Erro ao ler configuração do Telegram no banco."
                return self.status()
            finally:
                db.close()

            if resolved.source == "ui":
                if not resolved.enabled:
                    return self.status()
                if not resolved.token or not resolved.allowed_user_ids:
                    self._error = "Informe o token do bot e pelo menos um ID autorizado para ativar."
                    return self.status()
                effective_settings = SimpleNamespace(
                    telegram_bot_token=resolved.token,
                    telegram_allowed_user_ids=resolved.allowed_user_ids_raw,
                    telegram_poll_timeout_seconds=resolved.poll_timeout_seconds,
                    telegram_preview_ttl_seconds=resolved.preview_ttl_seconds,
                )
            else:
                effective_settings = app_settings

            runtime = self._runtime_builder(effective_settings)
            if runtime is None:
                return self.status()

            client, bot = runtime
            self._client = client
            self._task = asyncio.create_task(bot.run_forever())
            notify_config = TelegramNotificationConfig(
                allowed_user_ids=resolved.allowed_user_ids or parse_allowed_user_ids(
                    getattr(effective_settings, "telegram_allowed_user_ids", "") or ""
                ),
                morning_summary_enabled=resolved.morning_summary_enabled,
                morning_summary_time=resolved.morning_summary_time or DEFAULT_MORNING_SUMMARY_TIME,
                reminder_alerts_enabled=resolved.reminder_alerts_enabled,
                alert_minutes_before=resolved.alert_minutes_before,
            )
            if notify_config.allowed_user_ids and (
                notify_config.morning_summary_enabled or notify_config.reminder_alerts_enabled
            ):
                self._notify_task = asyncio.create_task(
                    self._run_notifications_loop(client, notify_config)
                )
            self._state = "running"
            return self.status()
