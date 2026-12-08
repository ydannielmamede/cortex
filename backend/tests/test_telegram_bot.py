import asyncio
from datetime import date, datetime
import json
from types import SimpleNamespace

from fastapi.testclient import TestClient
import httpx
import pytest

import backend.app.main as main_module
from backend.app.db.session import Base, SessionLocal, engine
from backend.app.models.models import Category, ProjectDirectory, RecurrenceRule, Task, TimeBlock
from backend.app.schemas.capture import (
    AIResponse,
    CapturePreviewOut,
    DirectoryPreview,
    RecurrencePreview,
    TaskPreview,
    TimeBlockPreview,
)
from backend.app.services.ai_capture import AICaptureError
from backend.app.services.capture_preview import generate_capture_preview
from backend.app.services.telegram_bot import (
    MAX_CAPTURE_INPUT_LENGTH,
    MAX_MANUAL_TITLE_LENGTH,
    PendingPreviewStore,
    TelegramAPIError,
    TelegramBotClient,
    TelegramCaptureBot,
    build_telegram_bot_from_settings,
    format_confirm_result,
    format_preview_message,
    parse_allowed_user_ids,
)

Base.metadata.create_all(bind=engine)


class FakeTelegramClient:
    def __init__(self):
        self.sent_messages: list[dict] = []
        self.edited_messages: list[dict] = []
        self.callback_answers: list[dict] = []
        self.chat_actions: list[dict] = []

    async def send_chat_action(self, chat_id: int, action: str = "typing") -> None:
        self.chat_actions.append({"chat_id": chat_id, "action": action})

    async def send_message(self, chat_id: int, text: str, *, reply_markup=None) -> dict:
        entry = {
            "chat_id": chat_id,
            "text": text,
            "reply_markup": reply_markup,
            "message_id": 100 + len(self.sent_messages),
        }
        self.sent_messages.append(entry)
        return entry

    async def edit_message_text(self, chat_id: int, message_id: int, text: str, *, reply_markup=None) -> None:
        self.edited_messages.append(
            {
                "chat_id": chat_id,
                "message_id": message_id,
                "text": text,
                "reply_markup": reply_markup,
            }
        )

    async def answer_callback_query(self, callback_query_id: str, text: str | None = None) -> None:
        self.callback_answers.append({"callback_query_id": callback_query_id, "text": text})


def _cleanup_tasks_and_categories(titles: set[str], category_names: set[str] | None = None) -> None:
    db = SessionLocal()
    try:
        for title in titles:
            db.query(Task).filter(Task.title == title).delete(synchronize_session=False)
        for name in category_names or set():
            db.query(Category).filter(Category.name == name).delete(synchronize_session=False)
        db.commit()
    finally:
        db.close()


def test_parse_allowed_user_ids():
    assert parse_allowed_user_ids("12345") == {12345}
    assert parse_allowed_user_ids(" 12345 , 67890, invalid, -5, 0 ") == {12345, 67890}
    assert parse_allowed_user_ids("") == set()


def test_build_telegram_bot_from_settings_fail_closed():
    disabled = SimpleNamespace(telegram_bot_token="", telegram_allowed_user_ids="123")
    assert build_telegram_bot_from_settings(disabled) is None

    no_allowlist = SimpleNamespace(telegram_bot_token="fake-token", telegram_allowed_user_ids="")
    assert build_telegram_bot_from_settings(no_allowlist) is None

    valid = SimpleNamespace(
        telegram_bot_token="fake-token",
        telegram_allowed_user_ids="123,456",
        telegram_poll_timeout_seconds=10,
        telegram_preview_ttl_seconds=300,
    )
    runtime = build_telegram_bot_from_settings(valid)
    assert runtime is not None
    client, _bot = runtime
    asyncio.run(client.close())


def test_telegram_client_never_leaks_token_on_network_error():
    secret_token = "999999:SUPER_SECRET_TOKEN_XYZ"

    def failing_handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError(f"Failed connecting to {request.url}", request=request)

    async_client = httpx.AsyncClient(transport=httpx.MockTransport(failing_handler))
    client = TelegramBotClient(token=secret_token, client=async_client)

    async def run():
        try:
            with pytest.raises(TelegramAPIError) as exc_info:
                await client.get_updates()
            assert secret_token not in str(exc_info.value)
        finally:
            await async_client.aclose()

    asyncio.run(run())


def test_pending_preview_store_ttl_and_isolation():
    now = [100.0]
    store = PendingPreviewStore(ttl_seconds=60.0, clock=lambda: now[0])
    preview = CapturePreviewOut(
        tasks=[TaskPreview(title="Teste TTL", item_type="reminder", priority="média")]
    )

    entry = store.create(chat_id=10, user_id=20, preview=preview)
    assert store.pop(entry.token, chat_id=99, user_id=20) is None
    assert store.pop(entry.token, chat_id=10, user_id=99) is None

    now[0] = 200.0
    assert store.pop(entry.token, chat_id=10, user_id=20) is None


def test_unauthorized_user_is_ignored():
    fake_client = FakeTelegramClient()
    called = False

    async def fake_preview(db, text):
        nonlocal called
        called = True
        return CapturePreviewOut(tasks=[])

    bot = TelegramCaptureBot(
        fake_client,
        allowed_user_ids={111},
        preview_fn=fake_preview,
    )

    asyncio.run(
        bot.handle_update(
            {
                "update_id": 1,
                "message": {
                    "from": {"id": 999},
                    "chat": {"id": 999},
                    "text": "Pagar conta amanhã",
                },
            }
        )
    )
    assert called is False
    assert fake_client.sent_messages == []


def test_capture_preview_and_confirm_persists_once():
    title = "Telegram Test: Pagar internet"
    category_name = "TelegramCat"
    _cleanup_tasks_and_categories({title}, {category_name})

    fake_client = FakeTelegramClient()

    async def fake_ai(text, existing_names, project_context, existing_tasks=None):
        return AIResponse(
            tasks=[
                TaskPreview(
                    title=title,
                    category=category_name,
                    item_type="reminder",
                    priority="alta",
                    due_at=datetime(2026, 12, 10, 14, 30),
                )
            ]
        )

    async def preview_with_fake_ai(db, text):
        return await generate_capture_preview(db, text, capture_fn=fake_ai)

    bot = TelegramCaptureBot(
        fake_client,
        allowed_user_ids={42},
        session_factory=SessionLocal,
        preview_fn=preview_with_fake_ai,
    )

    try:
        asyncio.run(
            bot.handle_update(
                {
                    "update_id": 10,
                    "message": {
                        "from": {"id": 42},
                        "chat": {"id": 42},
                        "text": "Pagar internet dia 10 às 14h30 urgente",
                    },
                }
            )
        )

        # Prévia enviada com botões e ainda nada salvo no banco
        assert len(fake_client.sent_messages) == 1
        preview_msg = fake_client.sent_messages[0]
        assert title in preview_msg["text"]
        assert "10/12/2026 às 14:30" in preview_msg["text"]
        buttons = preview_msg["reply_markup"]["inline_keyboard"][0]
        confirm_callback = buttons[0]["callback_data"]
        assert confirm_callback.startswith("capture:confirm:")

        db = SessionLocal()
        try:
            assert db.query(Task).filter(Task.title == title).count() == 0
        finally:
            db.close()

        # Confirmar pelo botão salva no banco
        callback_update = {
            "update_id": 11,
            "callback_query": {
                "id": "cb-1",
                "from": {"id": 42},
                "data": confirm_callback,
                "message": {"message_id": preview_msg["message_id"], "chat": {"id": 42}},
            },
        }
        asyncio.run(bot.handle_update(callback_update))

        db = SessionLocal()
        try:
            saved_tasks = db.query(Task).filter(Task.title == title).all()
            assert len(saved_tasks) == 1
            assert saved_tasks[0].is_reminder is True
            assert saved_tasks[0].category is not None
            assert saved_tasks[0].category.name == category_name
        finally:
            db.close()

        assert "Salvo no Cortex (1 item(ns))" in fake_client.edited_messages[0]["text"]

        # Segundo clique no mesmo botão não duplica
        asyncio.run(bot.handle_update(callback_update))
        db = SessionLocal()
        try:
            assert db.query(Task).filter(Task.title == title).count() == 1
        finally:
            db.close()
        assert "expirou ou já foi processada" in fake_client.callback_answers[-1]["text"]
    finally:
        _cleanup_tasks_and_categories({title}, {category_name})


def test_cancel_button_discards_preview_without_saving():
    title = "Telegram Test: Não salvar"
    _cleanup_tasks_and_categories({title})
    fake_client = FakeTelegramClient()

    async def fake_preview(db, text):
        return CapturePreviewOut(
            tasks=[TaskPreview(title=title, item_type="reminder", priority="média")]
        )

    bot = TelegramCaptureBot(
        fake_client,
        allowed_user_ids={42},
        session_factory=SessionLocal,
        preview_fn=fake_preview,
    )

    try:
        asyncio.run(
            bot.handle_update(
                {
                    "update_id": 20,
                    "message": {"from": {"id": 42}, "chat": {"id": 42}, "text": "Algo"},
                }
            )
        )
        preview_msg = fake_client.sent_messages[0]
        cancel_callback = preview_msg["reply_markup"]["inline_keyboard"][0][1]["callback_data"]

        asyncio.run(
            bot.handle_update(
                {
                    "update_id": 21,
                    "callback_query": {
                        "id": "cb-cancel",
                        "from": {"id": 42},
                        "data": cancel_callback,
                        "message": {"message_id": preview_msg["message_id"], "chat": {"id": 42}},
                    },
                }
            )
        )

        assert "Captura cancelada" in fake_client.edited_messages[0]["text"]
        db = SessionLocal()
        try:
            assert db.query(Task).filter(Task.title == title).count() == 0
        finally:
            db.close()
    finally:
        _cleanup_tasks_and_categories({title})


def test_input_limit_ai_error_and_manual_fallback_command():
    title = "Telegram Test: Lembrete manual"
    _cleanup_tasks_and_categories({title})
    fake_client = FakeTelegramClient()

    async def failing_preview(db, text):
        raise AICaptureError("Serviço de IA indisponível no momento.")

    bot = TelegramCaptureBot(
        fake_client,
        allowed_user_ids={42},
        session_factory=SessionLocal,
        preview_fn=failing_preview,
    )

    try:
        # Limite de 4.000 caracteres
        asyncio.run(
            bot.handle_update(
                {
                    "update_id": 30,
                    "message": {
                        "from": {"id": 42},
                        "chat": {"id": 42},
                        "text": "a" * (MAX_CAPTURE_INPUT_LENGTH + 1),
                    },
                }
            )
        )
        assert "limite de 4000 caracteres" in fake_client.sent_messages[-1]["text"]

        # Erro da IA orienta fallback manual
        asyncio.run(
            bot.handle_update(
                {
                    "update_id": 31,
                    "message": {
                        "from": {"id": 42},
                        "chat": {"id": 42},
                        "text": "Comprar café amanhã",
                    },
                }
            )
        )
        assert "/lembrete" in fake_client.sent_messages[-1]["text"]

        # Comando /lembrete funciona sem IA e salva após confirmar
        asyncio.run(
            bot.handle_update(
                {
                    "update_id": 32,
                    "message": {
                        "from": {"id": 42},
                        "chat": {"id": 42},
                        "text": f"/lembrete {title}",
                    },
                }
            )
        )
        preview_msg = fake_client.sent_messages[-1]
        confirm_callback = preview_msg["reply_markup"]["inline_keyboard"][0][0]["callback_data"]
        asyncio.run(
            bot.handle_update(
                {
                    "update_id": 33,
                    "callback_query": {
                        "id": "cb-manual",
                        "from": {"id": 42},
                        "data": confirm_callback,
                        "message": {"message_id": preview_msg["message_id"], "chat": {"id": 42}},
                    },
                }
            )
        )

        db = SessionLocal()
        try:
            saved = db.query(Task).filter(Task.title == title).one()
            assert saved.is_reminder is True
            assert saved.due_at is not None
        finally:
            db.close()
    finally:
        _cleanup_tasks_and_categories({title})


def test_format_preview_escapes_html():
    preview = CapturePreviewOut(
        tasks=[
            TaskPreview(
                title="<script>alert('xss')</script>",
                item_type="reminder",
                priority="média",
            )
        ]
    )
    rendered = format_preview_message(preview)
    assert "<script>" not in rendered
    assert "&lt;script&gt;" in rendered


def test_group_messages_are_ignored_and_httpx_logs_redact_token():
    import logging

    from backend.app.services.telegram_bot import _RedactTelegramTokenFilter

    fake_client = FakeTelegramClient()
    bot = TelegramCaptureBot(fake_client, allowed_user_ids={42})
    asyncio.run(
        bot.handle_update(
            {
                "update_id": 50,
                "message": {
                    "from": {"id": 42},
                    "chat": {"id": -100123, "type": "group"},
                    "text": "Mensagem em grupo",
                },
            }
        )
    )
    assert fake_client.sent_messages == []

    record = logging.LogRecord(
        name="httpx",
        level=logging.INFO,
        pathname=__file__,
        lineno=1,
        msg="HTTP Request: POST %s %s",
        args=("https://api.telegram.org/bot123456:SECRET_ABC/getUpdates", '"HTTP/1.1 200 OK"'),
        exc_info=None,
    )
    _RedactTelegramTokenFilter().filter(record)
    formatted = record.getMessage()
    assert "SECRET_ABC" not in formatted
    assert "/bot<REDACTED>/getUpdates" in formatted


def test_project_directory_and_linked_task_flow_persists_hierarchy():
    project_title = "Telegram Test: Projeto Casa"
    directory_name = "Cozinha"
    empty_directory_name = "Banheiro"
    task_title = "Telegram Test: Trocar torneira"

    def cleanup():
        db = SessionLocal()
        try:
            db.query(Task).filter(Task.title.in_([task_title, project_title])).delete(
                synchronize_session=False
            )
            db.query(ProjectDirectory).filter(
                ProjectDirectory.name.in_([directory_name, empty_directory_name])
            ).delete(synchronize_session=False)
            db.commit()
        finally:
            db.close()

    cleanup()
    fake_client = FakeTelegramClient()

    async def fake_ai(text, existing_names, project_context, existing_tasks=None):
        return AIResponse(
            tasks=[
                TaskPreview(title=project_title, item_type="project", priority="média"),
                TaskPreview(
                    title=task_title,
                    item_type="task",
                    project_name=project_title,
                    directory_name=directory_name,
                    priority="alta",
                ),
            ],
            directories=[
                DirectoryPreview(project_name=project_title, name=directory_name),
                DirectoryPreview(project_name=project_title, name=empty_directory_name),
            ],
        )

    async def preview_with_fake_ai(db, text):
        return await generate_capture_preview(db, text, capture_fn=fake_ai)

    bot = TelegramCaptureBot(
        fake_client,
        allowed_user_ids={42},
        session_factory=SessionLocal,
        preview_fn=preview_with_fake_ai,
    )

    try:
        asyncio.run(
            bot.handle_update(
                {
                    "update_id": 60,
                    "message": {
                        "from": {"id": 42},
                        "chat": {"id": 42, "type": "private"},
                        "text": "Projeto Casa, seções Cozinha e Banheiro: trocar torneira urgente",
                    },
                }
            )
        )
        preview_msg = fake_client.sent_messages[0]
        assert "[Projeto]" in preview_msg["text"]
        assert "[Diretório]" in preview_msg["text"]
        assert empty_directory_name in preview_msg["text"]
        assert "[Tarefa]" in preview_msg["text"]
        assert f"{project_title} / {directory_name}" in preview_msg["text"]

        # Nada foi persistido antes da confirmação explícita
        db = SessionLocal()
        try:
            assert db.query(Task).filter(Task.title.in_([project_title, task_title])).count() == 0
            assert (
                db.query(ProjectDirectory)
                .filter(ProjectDirectory.name.in_([directory_name, empty_directory_name]))
                .count()
                == 0
            )
        finally:
            db.close()

        confirm_data = preview_msg["reply_markup"]["inline_keyboard"][0][0]["callback_data"]
        asyncio.run(
            bot.handle_update(
                {
                    "update_id": 61,
                    "callback_query": {
                        "id": "cb-proj",
                        "from": {"id": 42},
                        "data": confirm_data,
                        "message": {"message_id": preview_msg["message_id"], "chat": {"id": 42}},
                    },
                }
            )
        )

        db = SessionLocal()
        try:
            project = db.query(Task).filter(Task.title == project_title).one()
            directory = db.query(ProjectDirectory).filter(
                ProjectDirectory.project_id == project.id,
                ProjectDirectory.name == directory_name,
            ).one()
            empty_directory = db.query(ProjectDirectory).filter(
                ProjectDirectory.project_id == project.id,
                ProjectDirectory.name == empty_directory_name,
            ).one()
            task = db.query(Task).filter(Task.title == task_title).one()
            assert project.is_project is True
            assert project.due_at is None
            assert empty_directory.name == empty_directory_name
            assert task.is_reminder is False
            assert task.directory_id == directory.id
        finally:
            db.close()
    finally:
        cleanup()


def test_recurring_reminder_and_time_block_flow_persists_records():
    reminder_title = "Telegram Test: Treino semanal"
    block_title = "Telegram Test: Bloco de foco"
    target_day = date(2026, 12, 14)

    def cleanup():
        db = SessionLocal()
        try:
            tasks = db.query(Task).filter(Task.title == reminder_title).all()
            task_ids = [item.id for item in tasks]
            if task_ids:
                db.query(RecurrenceRule).filter(RecurrenceRule.task_id.in_(task_ids)).delete(
                    synchronize_session=False
                )
            db.query(TimeBlock).filter(TimeBlock.title == block_title).delete(
                synchronize_session=False
            )
            db.query(Task).filter(Task.title == reminder_title).delete(synchronize_session=False)
            db.commit()
        finally:
            db.close()

    cleanup()
    fake_client = FakeTelegramClient()

    async def fake_preview(db, text):
        return CapturePreviewOut(
            tasks=[
                TaskPreview(
                    title=reminder_title,
                    item_type="reminder",
                    priority="média",
                    due_at=datetime(2026, 12, 14, 7, 0),
                    recurrence=RecurrencePreview(
                        frequency="weekly",
                        weekdays=[1, 3, 5],
                        start_date=target_day,
                    ),
                )
            ],
            time_blocks=[
                TimeBlockPreview(
                    title=block_title,
                    block_date=target_day,
                    start_time="09:00",
                    end_time="11:00",
                )
            ],
        )

    bot = TelegramCaptureBot(
        fake_client,
        allowed_user_ids={42},
        session_factory=SessionLocal,
        preview_fn=fake_preview,
    )

    try:
        asyncio.run(
            bot.handle_update(
                {
                    "update_id": 70,
                    "message": {
                        "from": {"id": 42},
                        "chat": {"id": 42, "type": "private"},
                        "text": "Treino seg qua sex 7h e bloco de foco 9h-11h",
                    },
                }
            )
        )
        preview_msg = fake_client.sent_messages[0]
        assert "toda semana (seg, qua, sex)" in preview_msg["text"]
        assert "[Bloco]" in preview_msg["text"]
        assert "09:00–11:00" in preview_msg["text"]

        confirm_data = preview_msg["reply_markup"]["inline_keyboard"][0][0]["callback_data"]
        asyncio.run(
            bot.handle_update(
                {
                    "update_id": 71,
                    "callback_query": {
                        "id": "cb-rec",
                        "from": {"id": 42},
                        "data": confirm_data,
                        "message": {"message_id": preview_msg["message_id"], "chat": {"id": 42}},
                    },
                }
            )
        )

        db = SessionLocal()
        try:
            task = db.query(Task).filter(Task.title == reminder_title).one()
            rule = db.query(RecurrenceRule).filter(RecurrenceRule.task_id == task.id).one()
            block = db.query(TimeBlock).filter(TimeBlock.title == block_title).one()
            assert rule.weekdays == "1,3,5"
            assert block.start_minute == 9 * 60
            assert block.end_minute == 11 * 60
        finally:
            db.close()
    finally:
        cleanup()


def test_commands_edge_cases_and_cancel_invalidates_old_button():
    fake_client = FakeTelegramClient()

    async def empty_preview(db, text):
        return CapturePreviewOut(tasks=[])

    bot = TelegramCaptureBot(
        fake_client,
        allowed_user_ids={42},
        session_factory=SessionLocal,
        preview_fn=empty_preview,
    )

    def send(text=None, extra=None):
        msg = {"from": {"id": 42}, "chat": {"id": 42, "type": "private"}}
        if text is not None:
            msg["text"] = text
        if extra:
            msg.update(extra)
        asyncio.run(bot.handle_update({"update_id": 1, "message": msg}))
        return fake_client.sent_messages[-1]

    # /start e /ajuda@BotName
    assert "Cortex Bot" in send("/start")["text"]
    assert "Cortex Bot" in send("/ajuda@CortexPersonalBot")["text"]

    # Mensagem não textual (foto)
    assert "apenas mensagens de texto" in send(extra={"photo": [{"file_id": "abc"}]})["text"]

    # Comando desconhecido
    assert "Comando não reconhecido" in send("/desconhecido")["text"]

    # /lembrete vazio e muito longo
    assert "Informe o título" in send("/lembrete")["text"]
    assert f"máximo {MAX_MANUAL_TITLE_LENGTH}" in send("/lembrete " + "x" * (MAX_MANUAL_TITLE_LENGTH + 1))["text"]

    # Prévia vazia da IA
    assert "Não encontrei nenhum lembrete" in send("olá tudo bem?")["text"]

    # /cancelar sem prévias pendentes
    assert "Não há nenhuma prévia pendente" in send("/cancelar")["text"]

    # Criar prévia manual com @BotName e cancelar com /cancelar -> botão antigo expira
    preview_msg = send("/lembrete@CortexPersonalBot Comprar pão")
    old_confirm = preview_msg["reply_markup"]["inline_keyboard"][0][0]["callback_data"]
    assert "1 prévia(s) pendente(s) cancelada(s)" in send("/cancelar")["text"]

    asyncio.run(
        bot.handle_update(
            {
                "update_id": 2,
                "callback_query": {
                    "id": "cb-old",
                    "from": {"id": 42},
                    "data": old_confirm,
                    "message": {"message_id": preview_msg["message_id"], "chat": {"id": 42}},
                },
            }
        )
    )
    assert "expirou ou já foi processada" in fake_client.callback_answers[-1]["text"]


def test_callback_security_partial_errors_and_edit_fallback():
    class FlakyEditClient(FakeTelegramClient):
        async def edit_message_text(self, chat_id, message_id, text, *, reply_markup=None):
            raise TelegramAPIError("Mensagem antiga demais para editar")

    fake_client = FlakyEditClient()
    preview = CapturePreviewOut(
        tasks=[
            TaskPreview(title="Item 1", item_type="reminder", priority="média"),
            TaskPreview(title="Item 2", item_type="reminder", priority="média"),
        ]
    )

    async def fake_preview(db, text):
        return preview

    def fake_confirm(db, payload):
        return {
            "saved": 1,
            "tasks": [
                {"index": 0, "saved": True, "error": None, "id": 1},
                {"index": 1, "saved": False, "error": "Falha simulada", "id": None},
            ],
            "directories": [],
            "time_blocks": [],
        }

    bot = TelegramCaptureBot(
        fake_client,
        allowed_user_ids={42},
        session_factory=SessionLocal,
        preview_fn=fake_preview,
        confirm_fn=fake_confirm,
    )

    # Callback de usuário não autorizado é ignorado
    asyncio.run(
        bot.handle_update(
            {
                "update_id": 80,
                "callback_query": {
                    "id": "cb-intruder",
                    "from": {"id": 999},
                    "data": "capture:confirm:abc",
                    "message": {"message_id": 1, "chat": {"id": 42}},
                },
            }
        )
    )
    assert fake_client.callback_answers == []

    # Callback com ação inválida responde aviso
    asyncio.run(
        bot.handle_update(
            {
                "update_id": 81,
                "callback_query": {
                    "id": "cb-invalid",
                    "from": {"id": 42},
                    "data": "capture:delete:abc",
                    "message": {"message_id": 1, "chat": {"id": 42}},
                },
            }
        )
    )
    assert fake_client.callback_answers[-1]["text"] == "Ação inválida."

    # Confirmar com erro parcial e falha no editMessageText -> envia nova mensagem
    asyncio.run(
        bot.handle_update(
            {
                "update_id": 82,
                "message": {"from": {"id": 42}, "chat": {"id": 42}, "text": "Dois itens"},
            }
        )
    )
    preview_msg = fake_client.sent_messages[-1]
    confirm_data = preview_msg["reply_markup"]["inline_keyboard"][0][0]["callback_data"]
    asyncio.run(
        bot.handle_update(
            {
                "update_id": 83,
                "callback_query": {
                    "id": "cb-partial",
                    "from": {"id": 42},
                    "data": confirm_data,
                    "message": {"message_id": preview_msg["message_id"], "chat": {"id": 42}},
                },
            }
        )
    )
    assert "Salvo parcialmente: 1 item(ns) salvo(s), 1 erro(s)." in fake_client.sent_messages[-1]["text"]

    # Verifica também formatação pura de resultado
    rendered_ok = format_confirm_result(preview, {"saved": 2, "tasks": [], "directories": [], "time_blocks": []})
    assert "Salvo no Cortex (2 item(ns))." in rendered_ok


def test_telegram_http_client_methods_and_error_handling():
    secret_token = "123456:SECRET_HTTP_TEST_TOKEN"
    recorded: list[tuple[str, dict]] = []
    next_response = {"status": 200, "body": {"ok": True, "result": {}}}

    def handler(request: httpx.Request) -> httpx.Response:
        method = request.url.path.rsplit("/", 1)[-1]
        payload = json.loads(request.content.decode("utf-8"))
        recorded.append((method, payload))
        body = next_response["body"]
        if isinstance(body, str):
            return httpx.Response(next_response["status"], text=body)
        return httpx.Response(next_response["status"], json=body)

    async_client = httpx.AsyncClient(transport=httpx.MockTransport(handler))
    client = TelegramBotClient(token=secret_token, poll_timeout_seconds=15, client=async_client)

    async def run():
        try:
            next_response.update(status=200, body={"ok": True, "result": {"id": 1, "username": "cortex_test_bot"}})
            me = await client.get_me()
            assert me["username"] == "cortex_test_bot"

            next_response.update(status=200, body={"ok": True, "result": [{"update_id": 5}]})
            updates = await client.get_updates(offset=5)
            assert updates == [{"update_id": 5}]
            assert recorded[-1] == (
                "getUpdates",
                {"timeout": 15, "allowed_updates": ["message", "callback_query"], "offset": 5},
            )

            next_response.update(status=200, body={"ok": True, "result": {"message_id": 77}})
            sent = await client.send_message(42, "Olá", reply_markup={"inline_keyboard": []})
            assert sent["message_id"] == 77
            assert recorded[-1][0] == "sendMessage"
            assert recorded[-1][1]["parse_mode"] == "HTML"

            await client.edit_message_text(42, 77, "Editado")
            assert recorded[-1][0] == "editMessageText"

            await client.answer_callback_query("cb-1", "Feito")
            assert recorded[-1] == ("answerCallbackQuery", {"callback_query_id": "cb-1", "text": "Feito"})

            # HTTP 401 não vaza token
            next_response.update(status=401, body={"ok": False, "description": "Unauthorized"})
            with pytest.raises(TelegramAPIError) as exc_401:
                await client.get_me()
            assert secret_token not in str(exc_401.value)
            assert "401" in str(exc_401.value)

            # JSON inválido
            next_response.update(status=200, body="<html>not json</html>")
            with pytest.raises(TelegramAPIError, match="JSON inválid"):
                await client.get_me()

            # Resposta ok=False
            next_response.update(status=200, body={"ok": False, "description": "Bad Request"})
            with pytest.raises(TelegramAPIError, match="Bad Request"):
                await client.get_me()
        finally:
            await async_client.aclose()

    asyncio.run(run())


def test_polling_loop_advances_offset_recovers_from_errors_and_cancels_cleanly(monkeypatch):
    offsets_seen: list[int | None] = []
    handled_ids: list[int] = []

    class SequenceClient(FakeTelegramClient):
        def __init__(self):
            super().__init__()
            self.calls = 0

        async def get_updates(self, offset: int | None = None):
            offsets_seen.append(offset)
            self.calls += 1
            if self.calls == 1:
                raise TelegramAPIError("Falha temporária de rede")
            if self.calls == 2:
                return [{"update_id": 100}, {"update_id": 101}]
            if self.calls == 3:
                return [{"update_id": 102}]
            raise asyncio.CancelledError()

    async def fast_sleep(_seconds):
        return None

    monkeypatch.setattr("backend.app.services.telegram_bot.asyncio.sleep", fast_sleep)

    bot = TelegramCaptureBot(SequenceClient(), allowed_user_ids={42})

    async def fake_handle_update(update):
        handled_ids.append(update["update_id"])
        if update["update_id"] == 100:
            raise RuntimeError("Erro isolado em um update")

    bot.handle_update = fake_handle_update

    with pytest.raises(asyncio.CancelledError):
        asyncio.run(bot.run_forever())

    assert offsets_seen == [None, None, 102, 103]
    assert handled_ids == [100, 101, 102]


def test_fastapi_lifespan_starts_and_closes_telegram_bot(monkeypatch):
    events: list[str] = []

    class DummyClient:
        async def close(self):
            events.append("closed")

    class DummyBot:
        async def run_forever(self):
            events.append("started")
            try:
                await asyncio.sleep(60)
            except asyncio.CancelledError:
                events.append("cancelled")
                raise

    monkeypatch.setattr(
        main_module,
        "build_telegram_bot_from_settings",
        lambda _settings: (DummyClient(), DummyBot()),
    )

    with TestClient(main_module.app) as client:
        response = client.get("/api/v1/health")
        assert response.status_code == 200

    assert events == ["started", "cancelled", "closed"]
