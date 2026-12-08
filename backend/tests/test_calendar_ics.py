from datetime import date, datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

from backend.app.api.v1.calendar import _feed_rate_buckets
from backend.app.api.v1.integrations import _rate_buckets
from backend.app.db.session import Base, engine
from backend.app.main import app
from backend.app.services.calendar_ics import escape_ics_text, fold_ics_line
from backend.tests.conftest import PASSWORD


@pytest.fixture
def client():
    _rate_buckets.clear()
    _feed_rate_buckets.clear()
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    with TestClient(app) as test_client:
        login = test_client.post("/api/v1/auth/login", json={"password": PASSWORD})
        assert login.status_code == 200
        yield test_client


def _unfold_ics(raw: str) -> str:
    return raw.replace("\r\n ", "")


def test_ics_escape_and_utf8_folding():
    escaped = escape_ics_text("Reunião; cliente, A\\B\nLinha 2")
    assert escaped == "Reunião\\; cliente\\, A\\\\B\\nLinha 2"

    long_line = "SUMMARY:" + ("Ação urgente de revisão técnica com acentuação " * 4)
    folded = fold_ics_line(long_line)
    parts = folded.split("\r\n")
    assert len(parts) > 1
    assert all(len(part.encode("utf-8")) <= 75 for part in parts)
    assert all(part.startswith(" ") for part in parts[1:])
    assert _unfold_ics(folded) == long_line


def test_calendar_integration_lifecycle_security_and_etag(client):
    # Sem configuração -> feed retorna 404
    assert client.get("/api/v1/calendar/feed/token-invalido.ics").status_code == 404

    # Senha errada é rejeitada com 403
    wrong = client.put(
        "/api/v1/integrations/calendar",
        json={"current_password": "wrong", "enabled": True},
    )
    assert wrong.status_code == 403

    # Rejeita habilitar sem nenhum tipo selecionado
    empty_selection = client.put(
        "/api/v1/integrations/calendar",
        json={
            "current_password": PASSWORD,
            "enabled": True,
            "include_reminders": False,
            "include_time_blocks": False,
            "include_project_tasks": False,
        },
    )
    assert empty_selection.status_code == 422

    # Ativa e gera link privado
    created = client.put(
        "/api/v1/integrations/calendar",
        json={
            "current_password": PASSWORD,
            "enabled": True,
            "include_reminders": True,
            "include_time_blocks": True,
            "include_project_tasks": True,
            "include_completed": False,
            "alarm_minutes_before": 15,
        },
    )
    assert created.status_code == 200
    data = created.json()
    feed_path = data["feed_path"]
    assert feed_path.startswith("/api/v1/calendar/feed/")
    assert feed_path.endswith(".ics")
    assert data["overview"]["calendar"]["enabled"] is True
    assert data["overview"]["calendar"]["configured"] is True
    assert data["overview"]["calendar"]["secret_hint"] is not None

    # GET sem cookie de sessão funciona apenas com o token secreto
    with TestClient(app) as anon:
        first_resp = anon.get(feed_path)
        assert first_resp.status_code == 200
        assert first_resp.headers["content-type"].startswith("text/calendar")
        assert "BEGIN:VCALENDAR\r\n" in first_resp.text
        assert "END:VCALENDAR\r\n" in first_resp.text
        etag = first_resp.headers["etag"]
        assert etag

        # Cache condicional retorna 304 Not Modified
        cached = anon.get(feed_path, headers={"If-None-Match": etag})
        assert cached.status_code == 304

        # Token errado retorna 404
        assert anon.get("/api/v1/calendar/feed/outro-token.ics").status_code == 404

    # Reveal retorna o mesmo link após confirmar senha
    revealed = client.post("/api/v1/integrations/calendar/reveal", json={"current_password": PASSWORD})
    assert revealed.status_code == 200
    assert revealed.json()["feed_path"] == feed_path

    # Rotate invalida o link antigo e gera um novo
    rotated = client.post("/api/v1/integrations/calendar/rotate", json={"current_password": PASSWORD})
    assert rotated.status_code == 200
    new_feed_path = rotated.json()["feed_path"]
    assert new_feed_path != feed_path
    assert client.get(feed_path).status_code == 404
    assert client.get(new_feed_path).status_code == 200

    # Pausar (enabled=False) desabilita o feed sem apagar o token
    paused = client.put(
        "/api/v1/integrations/calendar",
        json={"current_password": PASSWORD, "enabled": False},
    )
    assert paused.status_code == 200
    assert paused.json()["overview"]["calendar"]["enabled"] is False
    assert paused.json()["overview"]["calendar"]["configured"] is True
    assert client.get(new_feed_path).status_code == 404

    # Remover exclui a configuração do cofre
    deleted = client.post("/api/v1/integrations/calendar/delete", json={"current_password": PASSWORD})
    assert deleted.status_code == 200
    assert deleted.json()["calendar"]["configured"] is False
    assert client.post("/api/v1/integrations/calendar/reveal", json={"current_password": PASSWORD}).status_code == 404


def test_calendar_ics_exports_reminders_recurrences_blocks_and_project_tasks(client):
    today = date.today()
    tomorrow = today + timedelta(days=1)

    # 1. Lembrete de dia inteiro (hoje)
    all_day_rem = client.post(
        "/api/v1/tasks",
        json={
            "title": "Pagar internet",
            "is_reminder": True,
            "due_at": f"{today.isoformat()}T00:00:00",
            "category_name": "Finanças",
            "category_color": "#10B981",
        },
    ).json()

    # 2. Lembrete com horário (amanhã às 10:30, 45 min)
    timed_rem = client.post(
        "/api/v1/tasks",
        json={
            "title": "Consulta médica",
            "is_reminder": True,
            "due_at": f"{tomorrow.isoformat()}T10:30:00",
            "estimated_minutes": 45,
        },
    ).json()

    # 3. Lembrete recorrente diário com ocorrência editada e concluída
    rec_rem = client.post(
        "/api/v1/tasks",
        json={
            "title": "Tomar vitamina",
            "is_reminder": True,
            "due_at": f"{today.isoformat()}T08:00:00",
        },
    ).json()
    rule = client.post(
        f"/api/v1/recurrence/tasks/{rec_rem['id']}/rules",
        json={
            "kind": "daily",
            "interval": 1,
            "start_date": today.isoformat(),
            "end_date": (today + timedelta(days=2)).isoformat(),
        },
    ).json()
    occurrences = client.get(
        f"/api/v1/recurrence/occurrences?start={today.isoformat()}&end={(today + timedelta(days=2)).isoformat()}"
    ).json()
    first_occ = next(o for o in occurrences if o.get("rule_id") == rule["id"] and o["occurrence_date"] == today.isoformat())
    second_occ = next(o for o in occurrences if o.get("rule_id") == rule["id"] and o["occurrence_date"] == tomorrow.isoformat())
    first_occ_id = int(first_occ["id"].removeprefix("occurrence-"))
    second_occ_id = int(second_occ["id"].removeprefix("occurrence-"))
    assert client.patch(f"/api/v1/recurrence/occurrences/{first_occ_id}", json={"completed": True}).status_code == 200
    assert client.patch(
        f"/api/v1/recurrence/occurrences/{second_occ_id}",
        json={"title_override": "Tomar vitamina D"},
    ).status_code == 200

    # 4. Projeto + tarefa com prazo + bloco de tempo (14h–16h -> 4 ciclos)
    project = client.post(
        "/api/v1/projects",
        json={"title": "Cortex", "project_color": "#4F46E5"},
    ).json()
    proj_task = client.post(
        f"/api/v1/projects/{project['id']}/tasks",
        json={
            "title": "Publicar feed ICS",
            "due_at": f"{tomorrow.isoformat()}T00:00:00",
        },
    ).json()["tasks"][0]
    block = client.post(
        "/api/v1/time-blocks",
        json={
            "block_date": today.isoformat(),
            "start_minute": 14 * 60,
            "end_minute": 16 * 60,
            "task_id": proj_task["id"],
            "notes": "Focar sem interrupções",
        },
    ).json()

    # Ativa feed (sem concluídos)
    feed_path = client.put(
        "/api/v1/integrations/calendar",
        json={
            "current_password": PASSWORD,
            "enabled": True,
            "include_reminders": True,
            "include_time_blocks": True,
            "include_project_tasks": True,
            "include_completed": False,
            "alarm_minutes_before": 15,
        },
    ).json()["feed_path"]

    resp = client.get(feed_path)
    assert resp.status_code == 200
    body = _unfold_ics(resp.text)

    # Lembrete de dia inteiro
    assert f"UID:cortex-reminder-{all_day_rem['id']}@cortex" in body
    assert f"DTSTART;VALUE=DATE:{today.strftime('%Y%m%d')}" in body
    assert "SUMMARY:Pagar internet" in body
    assert "CATEGORIES:Finanças" in body

    # Lembrete com hora + alarme de 15 min
    assert f"UID:cortex-reminder-{timed_rem['id']}@cortex" in body
    assert "SUMMARY:Consulta médica" in body
    assert "TRIGGER:-PT15M" in body

    # Recorrente: não emite a tarefa-base duplicada, omite ocorrência concluída e aplica override
    assert f"UID:cortex-reminder-{rec_rem['id']}@cortex" not in body
    assert f"UID:cortex-rec-{rule['id']}-{today.isoformat()}@cortex" not in body
    assert f"UID:cortex-rec-{rule['id']}-{tomorrow.isoformat()}@cortex" in body
    assert "SUMMARY:Tomar vitamina D" in body

    # Tarefa de projeto com prazo
    assert f"UID:cortex-task-{proj_task['id']}@cortex" in body
    assert "SUMMARY:[Prazo] Publicar feed ICS" in body

    # Bloco de tempo das 14h às 16h com plano de 4 ciclos
    assert f"UID:cortex-block-{block['id']}@cortex" in body
    assert "Pomodoro: 0/4 ciclos (25 min)" in body
    assert "Focar sem interrupções" in body

    # Filtro via query string (?include=blocks) retorna somente blocos
    blocks_only = _unfold_ics(client.get(f"{feed_path}?include=blocks").text)
    assert f"UID:cortex-block-{block['id']}@cortex" in blocks_only
    assert f"UID:cortex-reminder-{all_day_rem['id']}@cortex" not in blocks_only
    assert f"UID:cortex-task-{proj_task['id']}@cortex" not in blocks_only

    # Query inválida retorna 422
    assert client.get(f"{feed_path}?include=invalido").status_code == 422

    # Habilitar include_completed passa a incluir a ocorrência concluída com prefixo ✓
    client.put(
        "/api/v1/integrations/calendar",
        json={
            "current_password": PASSWORD,
            "enabled": True,
            "include_reminders": True,
            "include_time_blocks": True,
            "include_project_tasks": True,
            "include_completed": True,
            "alarm_minutes_before": None,
        },
    )
    with_completed = _unfold_ics(client.get(feed_path).text)
    assert f"UID:cortex-rec-{rule['id']}-{today.isoformat()}@cortex" in with_completed
    assert "SUMMARY:✓ Tomar vitamina" in with_completed
    assert "BEGIN:VALARM" not in with_completed
