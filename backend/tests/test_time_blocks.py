import pytest
from fastapi.testclient import TestClient

from backend.app.db.session import Base, engine
from backend.app.main import app
from backend.tests.conftest import PASSWORD


@pytest.fixture
def client():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    with TestClient(app) as test_client:
        response = test_client.post("/api/v1/auth/login", json={"password": PASSWORD})
        assert response.status_code == 200
        yield test_client


def test_time_blocks_require_authentication():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    with TestClient(app) as unauth_client:
        response = unauth_client.get("/api/v1/time-blocks?date=2026-12-08")
        assert response.status_code == 401


def test_create_list_update_and_delete_free_and_linked_time_blocks(client):
    reminder = client.post(
        "/api/v1/tasks",
        json={
            "title": "Estudar Python Django",
            "due_at": "2026-12-09T00:00:00",
            "eisenhower_quadrant": "Q2",
        },
    ).json()

    free_block = client.post(
        "/api/v1/time-blocks",
        json={
            "block_date": "2026-12-08",
            "start_minute": 540,
            "end_minute": 600,
            "title": "Planejamento semanal",
            "notes": "Revisar prioridades",
        },
    )
    assert free_block.status_code == 201
    free_data = free_block.json()
    assert free_data["display_title"] == "Planejamento semanal"
    assert free_data["duration_minutes"] == 60
    assert free_data["is_completed"] is False
    assert free_data["completed_at"] is None
    assert free_data["has_conflict"] is False
    assert free_data["task"] is None

    # Free / routine block can be marked completed and reopened
    done_free = client.patch(
        f"/api/v1/time-blocks/{free_data['id']}",
        json={"completed": True},
    )
    assert done_free.status_code == 200
    assert done_free.json()["is_completed"] is True
    assert done_free.json()["completed_at"] is not None

    reopened_free = client.patch(
        f"/api/v1/time-blocks/{free_data['id']}",
        json={"completed": False},
    )
    assert reopened_free.status_code == 200
    assert reopened_free.json()["is_completed"] is False
    assert reopened_free.json()["completed_at"] is None

    linked_block = client.post(
        "/api/v1/time-blocks",
        json={
            "block_date": "2026-12-08",
            "start_minute": 600,
            "end_minute": 690,
            "task_id": reminder["id"],
        },
    )
    assert linked_block.status_code == 201
    linked_data = linked_block.json()
    assert linked_data["display_title"] == "Estudar Python Django"
    assert linked_data["duration_minutes"] == 90
    assert linked_data["has_conflict"] is False
    assert linked_data["task"]["id"] == reminder["id"]
    assert linked_data["task"]["eisenhower_quadrant"] == "Q2"

    # Moving linked block into overlapping range marks both blocks with conflict
    moved = client.patch(
        f"/api/v1/time-blocks/{linked_data['id']}",
        json={"start_minute": 570, "end_minute": 660},
    )
    assert moved.status_code == 200
    assert moved.json()["has_conflict"] is True

    day_list = client.get("/api/v1/time-blocks?date=2026-12-08").json()
    assert [item["id"] for item in day_list] == [free_data["id"], linked_data["id"]]
    assert all(item["has_conflict"] is True for item in day_list)

    # Deleting a linked block must NOT delete the linked task
    delete_response = client.delete(f"/api/v1/time-blocks/{linked_data['id']}")
    assert delete_response.status_code == 204

    remaining_blocks = client.get("/api/v1/time-blocks?date=2026-12-08").json()
    assert len(remaining_blocks) == 1
    assert remaining_blocks[0]["has_conflict"] is False

    tasks_after = client.get("/api/v1/tasks").json()
    assert any(item["id"] == reminder["id"] for item in tasks_after)


def test_time_block_links_project_task_with_project_metadata_and_rejects_project_root(client):
    project = client.post(
        "/api/v1/projects",
        json={"title": "Aprender Python", "project_color": "#2563EB"},
    ).json()
    project_id = project["id"]

    rejected = client.post(
        "/api/v1/time-blocks",
        json={
            "block_date": "2026-12-08",
            "start_minute": 480,
            "end_minute": 540,
            "task_id": project_id,
        },
    )
    assert rejected.status_code == 422

    project_with_task = client.post(
        f"/api/v1/projects/{project_id}/tasks",
        json={"title": "Criar modelos Django"},
    ).json()
    task_id = project_with_task["tasks"][0]["id"]

    created = client.post(
        "/api/v1/time-blocks",
        json={
            "block_date": "2026-12-08",
            "start_minute": 840,
            "end_minute": 900,
            "task_id": task_id,
        },
    )
    assert created.status_code == 201
    payload = created.json()
    assert payload["task"]["project_title"] == "Aprender Python"
    assert payload["task"]["project_color"] == "#2563EB"

    # Deleting the task cascades to its time blocks
    assert client.delete(f"/api/v1/tasks/{task_id}").status_code == 204
    assert client.get("/api/v1/time-blocks?date=2026-12-08").json() == []


def test_time_block_validation_rejects_short_duration_and_missing_title(client):
    ten_minute_pause = client.post(
        "/api/v1/time-blocks",
        json={
            "block_date": "2026-12-08",
            "start_minute": 675,
            "end_minute": 685,
            "title": "Pausa",
        },
    )
    assert ten_minute_pause.status_code == 201
    assert ten_minute_pause.json()["duration_minutes"] == 10

    too_short = client.post(
        "/api/v1/time-blocks",
        json={
            "block_date": "2026-12-08",
            "start_minute": 540,
            "end_minute": 545,
            "title": "Curto demais",
        },
    )
    assert too_short.status_code == 422

    missing_title = client.post(
        "/api/v1/time-blocks",
        json={
            "block_date": "2026-12-08",
            "start_minute": 540,
            "end_minute": 600,
        },
    )
    assert missing_title.status_code == 422


def test_capture_preview_and_confirm_persists_time_blocks_and_q2_lead_time(client, monkeypatch):
    from backend.app.schemas.capture import AIResponse

    project = client.post("/api/v1/projects", json={"title": "Cortex"}).json()
    existing = client.post(
        f"/api/v1/projects/{project['id']}/tasks",
        json={"title": "Ajustar rotas REST"},
    ).json()["tasks"][0]

    async def fake_capture(text, categories, projects, existing_tasks=None):
        assert any(item["title"] == "Ajustar rotas REST" for item in (existing_tasks or []))
        return AIResponse.model_validate({
            "tasks": [{
                "title": "Estudar arquitetura limpa",
                "item_type": "task",
                "project_name": "Cortex",
                "priority": "média",
                "eisenhower_quadrant": "Q2",
                "q2_promote_days_before": 3,
                "status": "Em andamento",
                "due_at": "2026-12-15T00:00:00",
            }],
            "directories": [],
            "time_blocks": [
                {
                    "title": "Foco profundo",
                    "block_date": "2026-12-08",
                    "start_time": "09:00",
                    "end_time": "11:00",
                    "start_minute": 540,
                    "end_minute": 660,
                    "duration_minutes": 120,
                    "notes": "Sem distrações",
                },
                {
                    "task_title": "Estudar arquitetura limpa",
                    "block_date": "2026-12-08",
                    "start_time": "14:00",
                    "end_time": "15:30",
                    "start_minute": 840,
                    "end_minute": 930,
                    "duration_minutes": 90,
                },
                {
                    "task_title": "Ajustar rotas REST",
                    "block_date": "2026-12-08",
                    "start_time": "16:00",
                    "end_time": "17:00",
                    "start_minute": 960,
                    "end_minute": 1020,
                    "duration_minutes": 60,
                },
                {
                    "title": "Curto demais",
                    "block_date": "2026-12-08",
                    "start_time": "18:00",
                    "end_time": "18:05",
                    "start_minute": 1080,
                    "end_minute": 1085,
                },
            ],
        })

    monkeypatch.setattr("backend.app.api.v1.capture.capture_tasks", fake_capture)
    preview = client.post(
        "/api/v1/capture/preview",
        json={"text": "Bloquear horários e estudar arquitetura limpa"},
    )
    assert preview.status_code == 200
    preview_data = preview.json()
    assert len(preview_data["time_blocks"]) == 4
    assert preview_data["time_blocks"][2]["task_id"] == existing["id"]
    # Nada deve ser salvo na prévia
    assert client.get("/api/v1/time-blocks?date=2026-12-08").json() == []

    confirm = client.post("/api/v1/capture/confirm", json=preview_data)
    assert confirm.status_code == 200
    confirm_data = confirm.json()
    assert confirm_data["saved"] == 4  # 1 tarefa + 3 blocos válidos
    assert confirm_data["tasks"][0]["saved"] is True
    assert [item["saved"] for item in confirm_data["time_blocks"]] == [True, True, True, False]
    assert confirm_data["time_blocks"][3]["error"] is not None

    tasks_by_title = {item["title"]: item for item in client.get("/api/v1/tasks").json()}
    created_task = tasks_by_title["Estudar arquitetura limpa"]
    assert created_task["status"] == "Em andamento"
    assert created_task["eisenhower_quadrant"] == "Q2"
    assert created_task["q2_promote_days_before"] == 3

    saved_blocks = client.get("/api/v1/time-blocks?date=2026-12-08").json()
    assert len(saved_blocks) == 3
    assert saved_blocks[0]["display_title"] == "Foco profundo"
    assert saved_blocks[0]["task"] is None
    assert saved_blocks[1]["task"]["id"] == created_task["id"]
    assert saved_blocks[2]["task"]["id"] == existing["id"]


def test_time_block_direct_project_and_directory_link_and_pomodoro_inheritance(client):
    senac = client.post("/api/v1/projects", json={"title": "Senac", "project_color": "#0EA5E9"}).json()
    with_dir = client.post(
        f"/api/v1/projects/{senac['id']}/directories",
        json={"name": "Curso Full Stack"},
    ).json()
    dir_id = with_dir["directories"][0]["id"]

    # Creating a block linked only by directory_id derives project_id and display_title
    created = client.post(
        "/api/v1/time-blocks",
        json={
            "block_date": "2026-12-10",
            "start_minute": 1140,
            "end_minute": 1200,
            "directory_id": dir_id,
        },
    )
    assert created.status_code == 201
    block = created.json()
    assert block["project_id"] == senac["id"]
    assert block["directory_id"] == dir_id
    assert block["routine_project_id"] == senac["id"]
    assert block["routine_project_title"] == "Senac"
    assert block["routine_directory_name"] == "Curso Full Stack"
    assert block["display_title"] == "Curso Full Stack"

    # Pomodoro started on this direct project time block inherits project_id
    pomo = client.post("/api/v1/pomodoro/start", json={"time_block_id": block["id"]})
    assert pomo.status_code == 200
    assert pomo.json()["active_session"]["project_id"] == senac["id"]
    assert pomo.json()["active_session"]["project_title"] == "Senac"
