import asyncio
from datetime import date, datetime, timedelta
from unittest.mock import AsyncMock, patch
from zoneinfo import ZoneInfo

import pytest
from fastapi.testclient import TestClient

from backend.app.api.v1.integrations import _rate_buckets
from backend.app.core.config import settings
from backend.app.db.session import Base, SessionLocal, engine
from backend.app.main import app
from backend.app.models.models import Task, TaskOccurrence, TaskStatus
from backend.app.services.telegram_bot import TelegramCaptureBot
from backend.app.services.telegram_notifications import (
    TelegramNotificationConfig,
    format_morning_summary,
    run_telegram_notification_tick,
)
from backend.tests.conftest import PASSWORD


class FakeTelegramClient:
    def __init__(self):
        self.sent: list[dict] = []
        self.edited: list[dict] = []
        self.callbacks: list[dict] = []

    async def send_message(self, chat_id: int, text: str, *, reply_markup=None):
        self.sent.append({"chat_id": chat_id, "text": text, "reply_markup": reply_markup})
        return {"message_id": len(self.sent)}

    async def edit_message_text(self, chat_id: int, message_id: int, text: str, *, reply_markup=None):
        self.edited.append(
            {"chat_id": chat_id, "message_id": message_id, "text": text, "reply_markup": reply_markup}
        )

    async def answer_callback_query(self, callback_query_id: str, text: str | None = None):
        self.callbacks.append({"id": callback_query_id, "text": text})

    async def send_chat_action(self, chat_id: int, action: str = "typing"):
        return None


@pytest.fixture
def client():
    _rate_buckets.clear()
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    with TestClient(app) as test_client:
        login = test_client.post("/api/v1/auth/login", json={"password": PASSWORD})
        assert login.status_code == 200
        yield test_client
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)


def test_morning_summary_schedule_idempotency_and_window(client):
    tz = ZoneInfo(settings.tz)
    today = date(2026, 12, 8)
    yesterday = today - timedelta(days=1)

    # Cria atrasada, lembrete hoje, projeto + tarefa em andamento e bloco de tempo
    client.post(
        "/api/v1/tasks",
        json={"title": "Boleto atrasado", "is_reminder": True, "due_at": f"{yesterday.isoformat()}T00:00:00"},
    )
    client.post(
        "/api/v1/tasks",
        json={"title": "Reunião de alinhamento", "is_reminder": True, "due_at": f"{today.isoformat()}T10:30:00"},
    )
    project = client.post("/api/v1/projects", json={"title": "Cortex"}).json()
    task_id = client.post(
        f"/api/v1/projects/{project['id']}/tasks",
        json={"title": "Escrever testes Telegram"},
    ).json()["tasks"][0]["id"]
    client.patch(f"/api/v1/tasks/{task_id}", json={"status": "Em andamento"})
    client.post(
        "/api/v1/time-blocks",
        json={
            "block_date": today.isoformat(),
            "start_minute": 14 * 60,
            "end_minute": 16 * 60,
            "task_id": task_id,
        },
    )

    fake = FakeTelegramClient()
    cfg = TelegramNotificationConfig(
        allowed_user_ids={111},
        morning_summary_enabled=True,
        morning_summary_time="08:00",
        reminder_alerts_enabled=True,
        alert_minutes_before=15,
    )

    db = SessionLocal()
    try:
        # 07:55 -> ainda antes do horário configurado (08:00)
        sent_before = asyncio.run(
            run_telegram_notification_tick(db, fake, cfg, now=datetime(2026, 12, 8, 7, 55, tzinfo=tz))
        )
        assert sent_before == 0

        # 21:00 -> fora da janela de 3h após 08:00 (não manda "Bom dia" à noite)
        sent_night = asyncio.run(
            run_telegram_notification_tick(db, fake, cfg, now=datetime(2026, 12, 8, 21, 0, tzinfo=tz))
        )
        assert sent_night == 0

        # 08:05 -> envia resumo matinal uma única vez
        sent_morning = asyncio.run(
            run_telegram_notification_tick(db, fake, cfg, now=datetime(2026, 12, 8, 8, 5, tzinfo=tz))
        )
        assert sent_morning == 1
        assert len(fake.sent) == 1
        summary_msg = fake.sent[0]["text"]
        assert "Bom dia!" in summary_msg
        assert "Boleto atrasado" in summary_msg
        assert "10:30" in summary_msg
        assert "Reunião de alinhamento" in summary_msg
        assert "14:00–16:00" in summary_msg
        assert "4 ciclos" in summary_msg
        assert "Escrever testes Telegram" in summary_msg

        # 08:10 -> idempotente, não reenvia o resumo
        sent_again = asyncio.run(
            run_telegram_notification_tick(db, fake, cfg, now=datetime(2026, 12, 8, 8, 10, tzinfo=tz))
        )
        assert sent_again == 0

        # 10:20 (10 min antes de 10:30) -> dispara alerta do lembrete com botões inline
        sent_rem = asyncio.run(
            run_telegram_notification_tick(db, fake, cfg, now=datetime(2026, 12, 8, 10, 20, tzinfo=tz))
        )
        assert sent_rem == 1
        rem_msg = fake.sent[-1]
        assert "Reunião de alinhamento" in rem_msg["text"]
        buttons = rem_msg["reply_markup"]["inline_keyboard"][0]
        assert buttons[0]["callback_data"].startswith("notify:done_task:")
        assert buttons[1]["callback_data"].startswith("notify:postpone_task:")

        # 10:22 -> não duplica alerta do lembrete
        assert asyncio.run(
            run_telegram_notification_tick(db, fake, cfg, now=datetime(2026, 12, 8, 10, 22, tzinfo=tz))
        ) == 0

        # 13:50 (10 min antes do bloco 14:00–16:00) -> dispara alerta do bloco
        sent_block = asyncio.run(
            run_telegram_notification_tick(db, fake, cfg, now=datetime(2026, 12, 8, 13, 50, tzinfo=tz))
        )
        assert sent_block == 1
        block_msg = fake.sent[-1]
        assert "14:00–16:00" in block_msg["text"]
        assert "4 ciclos de 25 min" in block_msg["text"]
        assert block_msg["reply_markup"]["inline_keyboard"][0][0]["callback_data"] == f"notify:done_task:{task_id}"
    finally:
        db.close()


def test_telegram_resumo_command_and_notification_callbacks(client):
    today = date.today()
    rem_done = client.post(
        "/api/v1/tasks",
        json={"title": "Ligar para clínica", "is_reminder": True, "due_at": f"{today.isoformat()}T11:00:00"},
    ).json()
    rem_postpone = client.post(
        "/api/v1/tasks",
        json={"title": "Enviar documentos", "is_reminder": True, "due_at": f"{today.isoformat()}T15:30:00"},
    ).json()
    rec_rem = client.post(
        "/api/v1/tasks",
        json={"title": "Alongamento", "is_reminder": True, "due_at": f"{today.isoformat()}T09:00:00"},
    ).json()
    client.post(
        f"/api/v1/recurrence/tasks/{rec_rem['id']}/rules",
        json={"kind": "daily", "interval": 1, "start_date": today.isoformat()},
    )
    occs = client.get(f"/api/v1/recurrence/occurrences?start={today.isoformat()}&end={today.isoformat()}").json()
    occ_id = int(next(o["id"] for o in occs if o.get("task_id") == rec_rem["id"]).removeprefix("occurrence-"))

    fake = FakeTelegramClient()
    bot = TelegramCaptureBot(client=fake, allowed_user_ids={999}, session_factory=SessionLocal)

    # Comando /resumo retorna o resumo do dia
    asyncio.run(bot.handle_update({
        "message": {
            "from": {"id": 999},
            "chat": {"id": 999, "type": "private"},
            "text": "/resumo",
        }
    }))
    assert len(fake.sent) == 1
    assert "Ligar para clínica" in fake.sent[0]["text"]
    assert "Alongamento" in fake.sent[0]["text"]

    # Callback: concluir lembrete
    asyncio.run(bot.handle_update({
        "callback_query": {
            "id": "cb-1",
            "from": {"id": 999},
            "message": {"chat": {"id": 999}, "message_id": 10},
            "data": f"notify:done_task:{rem_done['id']}",
        }
    }))
    assert fake.callbacks[-1]["text"] == "Tarefa concluída!"
    assert "Concluída no Cortex" in fake.edited[-1]["text"]

    # Callback: adiar lembrete para amanhã preservando horário 15:30
    asyncio.run(bot.handle_update({
        "callback_query": {
            "id": "cb-2",
            "from": {"id": 999},
            "message": {"chat": {"id": 999}, "message_id": 11},
            "data": f"notify:postpone_task:{rem_postpone['id']}",
        }
    }))
    assert "Adiada para amanhã" in fake.edited[-1]["text"]

    # Callback: concluir ocorrência recorrente
    asyncio.run(bot.handle_update({
        "callback_query": {
            "id": "cb-3",
            "from": {"id": 999},
            "message": {"chat": {"id": 999}, "message_id": 12},
            "data": f"notify:done_occ:{occ_id}",
        }
    }))
    assert fake.callbacks[-1]["text"] == "Ocorrência concluída!"

    # Usuário não autorizado é ignorado
    before_cb_count = len(fake.callbacks)
    asyncio.run(bot.handle_update({
        "callback_query": {
            "id": "cb-unauth",
            "from": {"id": 123456},
            "message": {"chat": {"id": 123456}, "message_id": 13},
            "data": f"notify:done_task:{rem_postpone['id']}",
        }
    }))
    assert len(fake.callbacks) == before_cb_count

    # Confirma estado persistido no banco
    db = SessionLocal()
    try:
        done_row = db.get(Task, rem_done["id"])
        postponed_row = db.get(Task, rem_postpone["id"])
        occ_row = db.get(TaskOccurrence, occ_id)
        assert done_row.status == TaskStatus.DONE
        assert postponed_row.due_at.date() == today + timedelta(days=1)
        assert postponed_row.due_at.hour == 15 and postponed_row.due_at.minute == 30
        assert occ_row.completed is True
    finally:
        db.close()


def test_telegram_integration_notification_settings_and_send_summary_endpoint(client):
    # Rejeita horário inválido
    bad_time = client.put(
        "/api/v1/integrations/telegram",
        json={
            "current_password": PASSWORD,
            "enabled": False,
            "bot_token": "123456:fake-bot-token",
            "allowed_user_ids": "555",
            "morning_summary_enabled": True,
            "morning_summary_time": "25:99",
            "reminder_alerts_enabled": True,
            "alert_minutes_before": 15,
        },
    )
    assert bad_time.status_code == 422

    # Salva preferências válidas (enabled=False para não abrir polling de rede no teste)
    saved = client.put(
        "/api/v1/integrations/telegram",
        json={
            "current_password": PASSWORD,
            "enabled": False,
            "bot_token": "123456:fake-bot-token",
            "allowed_user_ids": "555",
            "morning_summary_enabled": True,
            "morning_summary_time": "07:30",
            "reminder_alerts_enabled": True,
            "alert_minutes_before": 10,
        },
    )
    assert saved.status_code == 200
    tg = saved.json()["telegram"]
    assert tg["morning_summary_enabled"] is True
    assert tg["morning_summary_time"] == "07:30"
    assert tg["reminder_alerts_enabled"] is True
    assert tg["alert_minutes_before"] == 10

    # Dispara "Enviar resumo agora" simulando a Bot API do Telegram
    with patch(
        "backend.app.services.telegram_bot.TelegramBotClient.send_message",
        new_callable=AsyncMock,
    ) as mock_send:
        resp = client.post("/api/v1/integrations/telegram/send-summary")
        assert resp.status_code == 200
        assert resp.json()["ok"] is True
        mock_send.assert_awaited_once()
        sent_chat_id, sent_text = mock_send.await_args.args
        assert sent_chat_id == 555
        assert "Dia livre!" in sent_text

    # Verifica que format_morning_summary com banco vazio mostra estado limpo
    db = SessionLocal()
    try:
        assert "Dia livre!" in format_morning_summary(db)
    finally:
        db.close()
