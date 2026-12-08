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
    assert client.put("/api/v1/pomodoro/settings", json={"unknown_field": True}).status_code == 422
