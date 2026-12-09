from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

from backend.app.db.session import Base, SessionLocal, engine
from backend.app.main import app
from backend.app.models.models import PomodoroPhase, PomodoroSessionStatus
from backend.app.schemas.pomodoro import PomodoroCompleteRequest, PomodoroStartRequest
from backend.app.services.pomodoro import (
    complete_pomodoro,
    get_pomodoro_state,
    pause_pomodoro,
    resume_pomodoro,
    start_pomodoro,
)
from backend.tests.conftest import PASSWORD


@pytest.fixture
def client():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    with TestClient(app) as test_client:
        response = test_client.post("/api/v1/auth/login", json={"password": PASSWORD})
        assert response.status_code == 200
        yield test_client


def test_pomodoro_requires_authentication():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    with TestClient(app) as unauth_client:
        assert unauth_client.get("/api/v1/pomodoro/state").status_code == 401
        assert unauth_client.post("/api/v1/pomodoro/start", json={}).status_code == 401
        assert unauth_client.put("/api/v1/pomodoro/settings", json={"focus_minutes": 30}).status_code == 401


def test_pomodoro_lifecycle_pause_resume_complete_and_conflicts(client):
    initial = client.get("/api/v1/pomodoro/state")
    assert initial.status_code == 200
    state = initial.json()
    assert state["active_session"] is None
    assert state["suggested_next_phase"] == "focus"
    assert state["next_cycle_index"] == 1
    assert state["settings"]["focus_minutes"] == 25
    assert state["settings"]["short_break_minutes"] == 5
    assert state["settings"]["long_break_minutes"] == 15
    assert state["settings"]["cycles_before_long_break"] == 4
    assert state["today"]["completed_focus_cycles"] == 0

    # Ações sem sessão ativa retornam 404
    assert client.post("/api/v1/pomodoro/pause").status_code == 404
    assert client.post("/api/v1/pomodoro/resume").status_code == 404
    assert client.post("/api/v1/pomodoro/complete").status_code == 404
    assert client.post("/api/v1/pomodoro/cancel").status_code == 404

    # Inicia sessão de foco
    started = client.post("/api/v1/pomodoro/start", json={"phase": "focus", "notes": "Revisar PR"})
    assert started.status_code == 200
    started_data = started.json()
    assert started_data["active_session"]["phase"] == "focus"
    assert started_data["active_session"]["status"] == "running"
    assert started_data["active_session"]["planned_seconds"] == 25 * 60
    assert started_data["active_session"]["cycle_index"] == 1
    assert started_data["active_session"]["notes"] == "Revisar PR"

    # Não permite iniciar segunda sessão simultânea
    assert client.post("/api/v1/pomodoro/start", json={}).status_code == 409
    # Já rodando não permite resume
    assert client.post("/api/v1/pomodoro/resume").status_code == 409

    # Pausa e impede pausar duas vezes
    paused = client.post("/api/v1/pomodoro/pause")
    assert paused.status_code == 200
    assert paused.json()["active_session"]["status"] == "paused"
    assert client.post("/api/v1/pomodoro/pause").status_code == 409

    # Retoma
    resumed = client.post("/api/v1/pomodoro/resume")
    assert resumed.status_code == 200
    assert resumed.json()["active_session"]["status"] == "running"

    # Conclui ciclo de foco -> sugere pausa curta
    completed = client.post("/api/v1/pomodoro/complete", json={})
    assert completed.status_code == 200
    completed_data = completed.json()
    assert completed_data["active_session"] is None
    assert completed_data["suggested_next_phase"] == "short_break"
    assert completed_data["today"]["completed_focus_cycles"] == 1
    assert len(completed_data["recent_sessions"]) == 1
    assert completed_data["recent_sessions"][0]["status"] == "completed"


def test_pomodoro_cycle_progression_to_long_break_and_cancel(client):
    updated_settings = client.put(
        "/api/v1/pomodoro/settings",
        json={
            "focus_minutes": 20,
            "short_break_minutes": 5,
            "long_break_minutes": 15,
            "cycles_before_long_break": 2,
            "sound_enabled": False,
        },
    )
    assert updated_settings.status_code == 200
    assert updated_settings.json()["cycles_before_long_break"] == 2
    assert updated_settings.json()["sound_enabled"] is False

    # Ciclo 1: foco -> pausa curta
    client.post("/api/v1/pomodoro/start", json={})
    after_focus_1 = client.post("/api/v1/pomodoro/complete", json={}).json()
    assert after_focus_1["suggested_next_phase"] == "short_break"

    client.post("/api/v1/pomodoro/start", json={})
    after_short = client.post("/api/v1/pomodoro/complete", json={}).json()
    assert after_short["suggested_next_phase"] == "focus"
    assert after_short["next_cycle_index"] == 2
    assert after_short["today"]["completed_breaks"] == 1

    # Ciclo 2: foco -> pausa longa
    started_focus_2 = client.post("/api/v1/pomodoro/start", json={}).json()
    assert started_focus_2["active_session"]["cycle_index"] == 2
    after_focus_2 = client.post("/api/v1/pomodoro/complete", json={}).json()
    assert after_focus_2["suggested_next_phase"] == "long_break"

    # Pausa longa -> volta para foco ciclo 1
    started_long = client.post("/api/v1/pomodoro/start", json={}).json()
    assert started_long["active_session"]["phase"] == "long_break"
    assert started_long["active_session"]["planned_seconds"] == 15 * 60
    after_long = client.post("/api/v1/pomodoro/complete", json={}).json()
    assert after_long["suggested_next_phase"] == "focus"
    assert after_long["next_cycle_index"] == 1

    # Sessão cancelada não conta como ciclo concluído
    client.post("/api/v1/pomodoro/start", json={"phase": "focus"})
    after_cancel = client.post("/api/v1/pomodoro/cancel").json()
    assert after_cancel["active_session"] is None
    assert after_cancel["today"]["completed_focus_cycles"] == 2
    history = client.get("/api/v1/pomodoro/history").json()
    assert history[0]["status"] == "cancelled"


def test_pomodoro_task_linking_status_transitions_and_snapshot_after_delete(client):
    project = client.post(
        "/api/v1/projects",
        json={"title": "Cortex Pomodoro", "project_color": "#4F46E5"},
    ).json()
    project_id = project["id"]

    # Rejeita vincular diretamente a um projeto
    rejected = client.post("/api/v1/pomodoro/start", json={"task_id": project_id})
    assert rejected.status_code == 422

    # Cria tarefa no projeto (status inicial "A fazer")
    project_data = client.post(
        f"/api/v1/projects/{project_id}/tasks",
        json={"title": "Implementar timer"},
    ).json()
    task_id = project_data["tasks"][0]["id"]

    # Iniciar foco move a tarefa para "Em andamento"
    started = client.post(
        "/api/v1/pomodoro/start",
        json={"task_id": task_id, "move_task_to_in_progress": True},
    )
    assert started.status_code == 200
    active = started.json()["active_session"]
    assert active["task_id"] == task_id
    assert active["task_title"] == "Implementar timer"
    assert active["task"]["status"] == "Em andamento"
    assert active["task"]["project_title"] == "Cortex Pomodoro"
    assert active["task"]["project_color"] == "#4F46E5"

    # Concluir ciclo com complete_task=True conclui tarefa e projeto automaticamente
    completed = client.post("/api/v1/pomodoro/complete", json={"complete_task": True})
    assert completed.status_code == 200

    projects_after = client.get("/api/v1/projects").json()
    refreshed_project = next(item for item in projects_after if item["id"] == project_id)
    assert refreshed_project["status"] == "Concluído"
    assert refreshed_project["tasks"][0]["status"] == "Concluído"

    # Excluir a tarefa mantém o histórico com task_title_snapshot intacto
    assert client.delete(f"/api/v1/tasks/{task_id}").status_code == 204
    history = client.get("/api/v1/pomodoro/history").json()
    assert len(history) == 1
    assert history[0]["task_id"] is None
    assert history[0]["task"] is None
    assert history[0]["task_title"] == "Implementar timer"


def test_pomodoro_deterministic_elapsed_and_overtime_cap(client):
    base_time = datetime(2026, 12, 8, 12, 0, 0, tzinfo=timezone.utc)
    db = SessionLocal()
    try:
        start_pomodoro(
            db,
            PomodoroStartRequest(phase=PomodoroPhase.FOCUS, duration_minutes=10),
            now=base_time,
        )
        # Após 4 minutos rodando -> restam 6 minutos
        mid_state = get_pomodoro_state(db, now=base_time + timedelta(minutes=4))
        assert mid_state.active_session is not None
        assert mid_state.active_session.elapsed_seconds == 240
        assert mid_state.active_session.remaining_seconds == 360
        assert mid_state.active_session.is_overtime is False

        # Pausa aos 4 min e espera 30 min pausado -> tempo não avança
        pause_pomodoro(db, now=base_time + timedelta(minutes=4))
        paused_state = get_pomodoro_state(db, now=base_time + timedelta(minutes=34))
        assert paused_state.active_session.elapsed_seconds == 240
        assert paused_state.active_session.remaining_seconds == 360

        # Retoma aos 34 min e deixa passar 20 min (ultrapassando o planejado de 10 min)
        resume_pomodoro(db, now=base_time + timedelta(minutes=34))
        overtime_state = get_pomodoro_state(db, now=base_time + timedelta(minutes=54))
        assert overtime_state.active_session.remaining_seconds == 0
        assert overtime_state.active_session.is_overtime is True

        # Ao concluir, o tempo creditado é limitado ao planned_seconds (600s = 10 min)
        done_state = complete_pomodoro(
            db,
            PomodoroCompleteRequest(),
            now=base_time + timedelta(minutes=54),
        )
        assert done_state.active_session is None
        assert done_state.today.focused_seconds == 600
        assert done_state.today.focused_minutes == 10
        assert done_state.recent_sessions[0].status == PomodoroSessionStatus.COMPLETED
        assert done_state.recent_sessions[0].elapsed_seconds == 600
    finally:
        db.close()


def test_pomodoro_settings_validation_rejects_out_of_range(client):
    assert client.put("/api/v1/pomodoro/settings", json={"focus_minutes": 0}).status_code == 422
    assert client.put("/api/v1/pomodoro/settings", json={"focus_minutes": 181}).status_code == 422
    assert client.put("/api/v1/pomodoro/settings", json={"short_break_minutes": 61}).status_code == 422
    assert client.put("/api/v1/pomodoro/settings", json={"long_break_minutes": 91}).status_code == 422
    assert client.put("/api/v1/pomodoro/settings", json={"cycles_before_long_break": 0}).status_code == 422
    assert client.put("/api/v1/pomodoro/settings", json={"daily_goal_cycles": 0}).status_code == 422
    assert client.put("/api/v1/pomodoro/settings", json={"daily_goal_cycles": 25}).status_code == 422
    assert client.put("/api/v1/pomodoro/settings", json={"unknown_field": True}).status_code == 422

    # Meta diária opcional pode ser definida e removida (None)
    set_goal = client.put("/api/v1/pomodoro/settings", json={"daily_goal_cycles": 6})
    assert set_goal.status_code == 200
    assert set_goal.json()["daily_goal_cycles"] == 6
    assert client.get("/api/v1/pomodoro/state").json()["today"]["daily_goal_cycles"] == 6

    clear_goal = client.put("/api/v1/pomodoro/settings", json={"daily_goal_cycles": None})
    assert clear_goal.status_code == 200
    assert clear_goal.json()["daily_goal_cycles"] is None
    assert client.get("/api/v1/pomodoro/state").json()["today"]["daily_goal_cycles"] is None


def test_pomodoro_project_and_time_block_linking_with_4_cycles_plan(client):
    project = client.post(
        "/api/v1/projects",
        json={"title": "Projeto Alpha", "project_color": "#10B981"},
    ).json()
    project_id = project["id"]

    project_data = client.post(
        f"/api/v1/projects/{project_id}/tasks",
        json={"title": "Escrever arquitetura", "estimated_minutes": 60},
    ).json()
    task_id = project_data["tasks"][0]["id"]

    # Bloco das 14:00 às 16:00 (120 min) vinculado à tarefa -> 4 ciclos de 25 min no padrão 25/5
    block = client.post(
        "/api/v1/time-blocks",
        json={
            "block_date": "2026-12-08",
            "start_minute": 14 * 60,
            "end_minute": 16 * 60,
            "task_id": task_id,
        },
    ).json()
    assert block["planned_pomodoro_cycles"] == 4
    assert block["completed_pomodoro_cycles"] == 0
    assert block["focused_minutes"] == 0

    # Bloco curto de 15 min -> 1 ciclo ajustado para 15 min
    short_block = client.post(
        "/api/v1/time-blocks",
        json={
            "block_date": "2026-12-08",
            "start_minute": 16 * 60,
            "end_minute": 16 * 60 + 15,
            "title": "Revisão rápida",
        },
    ).json()
    assert short_block["planned_pomodoro_cycles"] == 1

    # Valida rejeição ao misturar task_id divergente ou project_id inválido
    other_project = client.post("/api/v1/projects", json={"title": "Outro"}).json()
    assert client.post(
        "/api/v1/pomodoro/start",
        json={"task_id": task_id, "project_id": other_project["id"]},
    ).status_code == 422
    assert client.post(
        "/api/v1/pomodoro/start",
        json={"project_id": task_id},
    ).status_code == 422

    # Inicia e conclui 2 ciclos de 25 min a partir do bloco das 14h–16h
    base_time = datetime(2026, 12, 8, 17, 0, 0, tzinfo=timezone.utc)
    db = SessionLocal()
    try:
        s1 = start_pomodoro(
            db,
            PomodoroStartRequest(phase=PomodoroPhase.FOCUS, time_block_id=block["id"]),
            now=base_time,
        )
        assert s1.active_session is not None
        assert s1.active_session.target_kind == "time_block"
        assert s1.active_session.time_block_id == block["id"]
        assert s1.active_session.task_id == task_id
        assert s1.active_session.project_id == project_id
        assert s1.active_session.planned_cycles == 4
        assert s1.active_session.block_cycle_number == 1
        assert s1.active_session.planned_seconds == 25 * 60
        complete_pomodoro(db, PomodoroCompleteRequest(), now=base_time + timedelta(minutes=25))

        s2 = start_pomodoro(
            db,
            PomodoroStartRequest(phase=PomodoroPhase.FOCUS, time_block_id=block["id"]),
            now=base_time + timedelta(minutes=30),
        )
        assert s2.active_session is not None
        assert s2.active_session.block_cycle_number == 2
        complete_pomodoro(db, PomodoroCompleteRequest(), now=base_time + timedelta(minutes=55))

        # Sessão curta no bloco de 15 min ajusta planned_seconds para 15 * 60
        s_short = start_pomodoro(
            db,
            PomodoroStartRequest(phase=PomodoroPhase.FOCUS, time_block_id=short_block["id"]),
            now=base_time + timedelta(minutes=60),
        )
        assert s_short.active_session is not None
        assert s_short.active_session.planned_seconds == 15 * 60
        assert s_short.active_session.planned_cycles == 1
        complete_pomodoro(db, PomodoroCompleteRequest(), now=base_time + timedelta(minutes=75))

        # Sessão vinculada diretamente ao projeto (sem tarefa)
        s_proj = start_pomodoro(
            db,
            PomodoroStartRequest(phase=PomodoroPhase.FOCUS, project_id=project_id),
            now=base_time + timedelta(minutes=80),
        )
        assert s_proj.active_session is not None
        assert s_proj.active_session.target_kind == "project"
        assert s_proj.active_session.task_id is None
        assert s_proj.active_session.project_id == project_id
        assert s_proj.active_session.project_title == "Projeto Alpha"
        complete_pomodoro(db, PomodoroCompleteRequest(), now=base_time + timedelta(minutes=105))
    finally:
        db.close()

    # Verifica bloco atualizado com 2/4 ciclos e 50 min focados
    day_blocks = client.get("/api/v1/time-blocks?date=2026-12-08").json()
    refreshed_block = next(item for item in day_blocks if item["id"] == block["id"])
    assert refreshed_block["planned_pomodoro_cycles"] == 4
    assert refreshed_block["completed_pomodoro_cycles"] == 2
    assert refreshed_block["focused_minutes"] == 50

    # Verifica tarefa com 2 ciclos / 50 min e projeto com 3 ciclos / 75 min (2 da tarefa + 1 direto)
    tasks_list = client.get("/api/v1/tasks").json()
    refreshed_task = next(item for item in tasks_list if item["id"] == task_id)
    assert refreshed_task["focused_cycles"] == 2
    assert refreshed_task["focused_minutes"] == 50

    projects_list = client.get("/api/v1/projects").json()
    refreshed_project = next(item for item in projects_list if item["id"] == project_id)
    assert refreshed_project["focused_cycles"] == 3
    assert refreshed_project["focused_minutes"] == 75
    assert refreshed_project["tasks"][0]["focused_cycles"] == 2
    assert refreshed_project["tasks"][0]["focused_minutes"] == 50


def test_pomodoro_weekly_focus_summary_and_day_summary_integration(client):
    project = client.post(
        "/api/v1/projects",
        json={"title": "Aprender Python", "project_color": "#4F46E5"},
    ).json()
    project_id = project["id"]
    task_id = client.post(
        f"/api/v1/projects/{project_id}/tasks",
        json={"title": "Estudar FastAPI", "estimated_minutes": 45},
    ).json()["tasks"][0]["id"]
    reminder = client.post(
        "/api/v1/tasks",
        json={"title": "Pagar boleto", "is_reminder": True},
    ).json()

    now_utc = datetime.now(timezone.utc)
    db = SessionLocal()
    try:
        # 2 ciclos na tarefa de projeto (50 min)
        start_pomodoro(
            db,
            PomodoroStartRequest(phase=PomodoroPhase.FOCUS, task_id=task_id),
            now=now_utc - timedelta(hours=3),
        )
        complete_pomodoro(db, PomodoroCompleteRequest(), now=now_utc - timedelta(hours=3) + timedelta(minutes=25))

        start_pomodoro(
            db,
            PomodoroStartRequest(phase=PomodoroPhase.FOCUS, task_id=task_id),
            now=now_utc - timedelta(hours=2),
        )
        complete_pomodoro(db, PomodoroCompleteRequest(), now=now_utc - timedelta(hours=2) + timedelta(minutes=25))

        # 1 ciclo direto no projeto (25 min)
        start_pomodoro(
            db,
            PomodoroStartRequest(phase=PomodoroPhase.FOCUS, project_id=project_id),
            now=now_utc - timedelta(hours=1, minutes=30),
        )
        complete_pomodoro(db, PomodoroCompleteRequest(), now=now_utc - timedelta(hours=1, minutes=5))

        # 1 ciclo em lembrete (15 min)
        start_pomodoro(
            db,
            PomodoroStartRequest(phase=PomodoroPhase.FOCUS, task_id=reminder["id"], duration_minutes=15),
            now=now_utc - timedelta(minutes=50),
        )
        complete_pomodoro(db, PomodoroCompleteRequest(), now=now_utc - timedelta(minutes=35))

        # 1 ciclo livre (20 min)
        start_pomodoro(
            db,
            PomodoroStartRequest(phase=PomodoroPhase.FOCUS, duration_minutes=20),
            now=now_utc - timedelta(minutes=30),
        )
        complete_pomodoro(db, PomodoroCompleteRequest(), now=now_utc - timedelta(minutes=10))

        # 1 pausa concluída (não deve entrar no tempo focado)
        start_pomodoro(
            db,
            PomodoroStartRequest(phase=PomodoroPhase.SHORT_BREAK, duration_minutes=5),
            now=now_utc - timedelta(minutes=9),
        )
        complete_pomodoro(db, PomodoroCompleteRequest(), now=now_utc - timedelta(minutes=4))
    finally:
        db.close()

    day_summary = client.get("/api/v1/tasks/summary/day").json()
    focus = day_summary["focus"]
    assert focus["completed_cycles"] == 5
    assert focus["focused_minutes"] == 110  # 50 + 25 + 15 + 20

    by_project = {item["title"]: item for item in focus["by_project"]}
    assert by_project["Aprender Python"]["focused_minutes"] == 75
    assert by_project["Aprender Python"]["completed_cycles"] == 3
    assert by_project["Lembretes"]["focused_minutes"] == 15
    assert by_project["Foco livre"]["focused_minutes"] == 20

    by_task = {item["title"]: item for item in focus["by_task"]}
    assert by_task["Estudar FastAPI"]["completed_cycles"] == 2
    assert by_task["Estudar FastAPI"]["focused_minutes"] == 50
    assert by_task["Estudar FastAPI"]["estimated_minutes"] == 45
    assert by_task["Estudar FastAPI"]["total_completed_cycles"] == 2
    assert by_task["Pagar boleto"]["completed_cycles"] == 1
    assert by_task["Pagar boleto"]["focused_minutes"] == 15

    # Projeto no resumo também traz os minutos focados na semana
    summary_project = next(item for item in day_summary["projects"] if item["id"] == project_id)
    assert summary_project["focused_cycles_last_7_days"] == 3
    assert summary_project["focused_minutes_last_7_days"] == 75

    # Endpoint dedicado /api/v1/pomodoro/summary retorna os mesmos números
    direct_summary = client.get("/api/v1/pomodoro/summary?days=7").json()
    assert direct_summary["focused_minutes"] == 110
    assert direct_summary["completed_cycles"] == 5


def test_pomodoro_reset_task_cycles_and_active_conflict(client):
    project = client.post("/api/v1/projects", json={"title": "Projeto Reset"}).json()
    project_id = project["id"]
    task_id = client.post(
        f"/api/v1/projects/{project_id}/tasks",
        json={"title": "Tarefa com ciclos"},
    ).json()["tasks"][0]["id"]
    other_project_resp = client.post(
        f"/api/v1/projects/{project_id}/tasks",
        json={"title": "Outra tarefa"},
    ).json()
    other_task_id = next(item["id"] for item in other_project_resp["tasks"] if item["title"] == "Outra tarefa")

    now_utc = datetime.now(timezone.utc)
    db = SessionLocal()
    try:
        # 2 ciclos na tarefa alvo + 1 ciclo na outra tarefa
        for offset in (3, 2):
            start_pomodoro(
                db,
                PomodoroStartRequest(phase=PomodoroPhase.FOCUS, task_id=task_id),
                now=now_utc - timedelta(hours=offset),
            )
            complete_pomodoro(
                db,
                PomodoroCompleteRequest(),
                now=now_utc - timedelta(hours=offset) + timedelta(minutes=25),
            )
        start_pomodoro(
            db,
            PomodoroStartRequest(phase=PomodoroPhase.FOCUS, task_id=other_task_id),
            now=now_utc - timedelta(hours=1),
        )
        complete_pomodoro(
            db,
            PomodoroCompleteRequest(),
            now=now_utc - timedelta(hours=1) + timedelta(minutes=25),
        )
    finally:
        db.close()

    # Inicia sessão ativa na tarefa -> não permite zerar enquanto ativa (409)
    assert client.post("/api/v1/pomodoro/start", json={"task_id": task_id}).status_code == 200
    assert client.delete(f"/api/v1/pomodoro/tasks/{task_id}/sessions").status_code == 409

    # Cancela a sessão ativa e agora zera os ciclos da tarefa
    assert client.post("/api/v1/pomodoro/cancel").status_code == 200
    reset_resp = client.delete(f"/api/v1/pomodoro/tasks/{task_id}/sessions")
    assert reset_resp.status_code == 200
    assert reset_resp.json() == {"task_id": task_id, "deleted_sessions": 3}

    # Tarefa alvo volta para 0 ciclos; outra tarefa do projeto permanece intacta
    tasks_after = {item["id"]: item for item in client.get("/api/v1/tasks").json()}
    assert tasks_after[task_id]["focused_cycles"] == 0
    assert tasks_after[task_id]["focused_minutes"] == 0
    assert tasks_after[other_task_id]["focused_cycles"] == 1
    assert tasks_after[other_task_id]["focused_minutes"] == 25

    # Projeto e Resumo refletem apenas a outra tarefa
    summary = client.get("/api/v1/pomodoro/summary").json()
    assert summary["completed_cycles"] == 1
    assert summary["focused_minutes"] == 25

    # Erros para ID inexistente e para projeto raiz
    assert client.delete("/api/v1/pomodoro/tasks/999999/sessions").status_code == 404
    assert client.delete(f"/api/v1/pomodoro/tasks/{project_id}/sessions").status_code == 422


def test_pomodoro_delete_individual_session_and_free_focus_sessions(client):
    project_id = client.post("/api/v1/projects", json={"title": "Cortex"}).json()["id"]
    task_id = client.post(
        "/api/v1/tasks",
        json={"title": "Implementar recurso", "parent_task_id": project_id},
    ).json()["id"]

    now_utc = datetime.now(timezone.utc)
    db = SessionLocal()
    try:
        # 2 sessões de foco livre + 1 sessão vinculada à tarefa
        for offset in (3, 2):
            start_pomodoro(
                db,
                PomodoroStartRequest(phase=PomodoroPhase.FOCUS),
                now=now_utc - timedelta(hours=offset),
            )
            complete_pomodoro(
                db,
                PomodoroCompleteRequest(),
                now=now_utc - timedelta(hours=offset) + timedelta(minutes=25),
            )
        start_pomodoro(
            db,
            PomodoroStartRequest(phase=PomodoroPhase.FOCUS, task_id=task_id),
            now=now_utc - timedelta(hours=1),
        )
        complete_pomodoro(
            db,
            PomodoroCompleteRequest(),
            now=now_utc - timedelta(hours=1) + timedelta(minutes=25),
        )
    finally:
        db.close()

    history = client.get("/api/v1/pomodoro/history").json()
    free_sessions = [item for item in history if item["task_id"] is None and item["project_id"] is None]
    assert len(free_sessions) == 2

    # Apagar uma sessão individual de foco livre
    first_free_id = free_sessions[0]["id"]
    del_one = client.delete(f"/api/v1/pomodoro/sessions/{first_free_id}")
    assert del_one.status_code == 200
    assert del_one.json()["today"]["completed_focus_cycles"] == 2
    assert client.delete(f"/api/v1/pomodoro/sessions/{first_free_id}").status_code == 404

    # Sessão ativa não pode ser apagada individualmente nem pelo reset de foco livre (409)
    active = client.post("/api/v1/pomodoro/start", json={"phase": "focus"}).json()["active_session"]
    assert client.delete(f"/api/v1/pomodoro/sessions/{active['id']}").status_code == 409
    assert client.delete("/api/v1/pomodoro/free/sessions").status_code == 409

    # Cancela a ativa e apaga todas as sessões de foco livre restantes
    assert client.post("/api/v1/pomodoro/cancel").status_code == 200
    del_free = client.delete("/api/v1/pomodoro/free/sessions")
    assert del_free.status_code == 200
    assert del_free.json()["deleted_sessions"] == 2  # 1 concluída restante + 1 cancelada

    # A sessão vinculada à tarefa permanece intacta no resumo
    summary = client.get("/api/v1/pomodoro/summary").json()
    assert summary["completed_cycles"] == 1
    assert summary["focused_minutes"] == 25
    assert all(bucket["kind"] != "free" for bucket in summary["by_project"])
