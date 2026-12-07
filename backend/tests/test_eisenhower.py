import pytest
from fastapi.testclient import TestClient

from backend.app.db.session import Base, engine
from backend.app.main import app
from backend.app.services.ai_capture import validate_ai_response
from backend.tests.conftest import PASSWORD


@pytest.fixture
def client():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    with TestClient(app) as test_client:
        response = test_client.post("/api/v1/auth/login", json={"password": PASSWORD})
        assert response.status_code == 200
        yield test_client


def test_new_items_start_in_inbox_by_default(client):
    reminder = client.post(
        "/api/v1/tasks",
        json={"title": "Pagar conta de luz", "due_at": "2026-12-08T09:00:00"},
    )
    assert reminder.status_code == 201
    assert reminder.json()["eisenhower_quadrant"] is None

    project = client.post("/api/v1/projects", json={"title": "Cortex"})
    assert project.status_code == 201
    project_id = project.json()["id"]

    project_task = client.post(
        f"/api/v1/projects/{project_id}/tasks",
        json={"title": "Revisar arquitetura"},
    )
    assert project_task.status_code == 201
    assert project_task.json()["tasks"][0]["eisenhower_quadrant"] is None


def test_update_and_clear_eisenhower_quadrant_preserves_on_unrelated_patch(client):
    created = client.post(
        "/api/v1/tasks",
        json={"title": "Consertar bicicleta", "due_at": "2026-12-08T09:00:00"},
    ).json()
    task_id = created["id"]
    assert created["eisenhower_quadrant"] is None

    moved_q1 = client.patch(f"/api/v1/tasks/{task_id}", json={"eisenhower_quadrant": "Q1"})
    assert moved_q1.status_code == 200
    assert moved_q1.json()["eisenhower_quadrant"] == "Q1"

    renamed = client.patch(f"/api/v1/tasks/{task_id}", json={"title": "Consertar freio da bicicleta"})
    assert renamed.status_code == 200
    assert renamed.json()["eisenhower_quadrant"] == "Q1"

    back_to_inbox = client.patch(f"/api/v1/tasks/{task_id}", json={"eisenhower_quadrant": None})
    assert back_to_inbox.status_code == 200
    assert back_to_inbox.json()["eisenhower_quadrant"] is None


def test_rejects_invalid_quadrant_and_quadrant_on_project(client):
    reminder = client.post(
        "/api/v1/tasks",
        json={"title": "Teste", "due_at": "2026-12-08T09:00:00"},
    ).json()
    invalid = client.patch(f"/api/v1/tasks/{reminder['id']}", json={"eisenhower_quadrant": "Q5"})
    assert invalid.status_code == 422

    project = client.post("/api/v1/projects", json={"title": "Meu Projeto"}).json()
    project_patch = client.patch(f"/api/v1/tasks/{project['id']}", json={"eisenhower_quadrant": "Q2"})
    assert project_patch.status_code == 422


def test_ai_capture_defaults_to_inbox_and_persists_explicit_quadrant(client):
    ai_response = validate_ai_response(
        """
        {
          "tasks": [
            {
              "title": "Comprar caderno",
              "description": "",
              "item_type": "reminder",
              "is_project": false,
              "priority": "média",
              "date_reference": {"expression": "hoje", "type": "future"}
            },
            {
              "title": "Consertar bicicleta",
              "description": "Urgente",
              "item_type": "reminder",
              "is_project": false,
              "priority": "alta",
              "eisenhower_quadrant": "q1",
              "date_reference": {"expression": "hoje", "type": "future"}
            },
            {
              "title": "Projeto Casa",
              "description": "",
              "item_type": "project",
              "is_project": true,
              "priority": "média",
              "eisenhower_quadrant": "Q1"
            }
          ]
        }
        """
    )

    assert ai_response.tasks[0].eisenhower_quadrant is None
    assert ai_response.tasks[1].eisenhower_quadrant == "Q1"
    assert ai_response.tasks[2].eisenhower_quadrant is None

    confirm = client.post(
        "/api/v1/capture/confirm",
        json={
            "tasks": [
                {
                    "title": "Comprar caderno",
                    "item_type": "reminder",
                    "is_reminder": True,
                    "priority": "média",
                    "due_at": "2026-12-08T09:00:00",
                },
                {
                    "title": "Consertar bicicleta",
                    "item_type": "reminder",
                    "is_reminder": True,
                    "priority": "alta",
                    "eisenhower_quadrant": "Q1",
                    "due_at": "2026-12-08T09:00:00",
                },
            ],
            "directories": [],
        },
    )
    assert confirm.status_code == 200
    assert confirm.json()["saved"] == 2

    tasks = {task["title"]: task for task in client.get("/api/v1/tasks").json()}
    assert tasks["Comprar caderno"]["eisenhower_quadrant"] is None
    assert tasks["Consertar bicicleta"]["eisenhower_quadrant"] == "Q1"


def test_move_inbox_items_of_all_kinds_across_quadrants_preserving_links(client):
    category = client.post("/api/v1/categories", json={"name": "Casa", "color": "#16a34a"}).json()
    reminder = client.post(
        "/api/v1/tasks",
        json={
            "title": "Trocar lâmpada",
            "category_id": category["id"],
            "due_at": "2026-12-08T10:00:00",
        },
    ).json()

    project = client.post("/api/v1/projects", json={"title": "App"}).json()
    project_with_dir = client.post(
        f"/api/v1/projects/{project['id']}/directories",
        json={"name": "Backend"},
    ).json()
    directory_id = project_with_dir["directories"][0]["id"]

    loose_project = client.post(
        f"/api/v1/projects/{project['id']}/tasks",
        json={"title": "Tarefa solta"},
    ).json()
    loose_task_id = loose_project["tasks"][0]["id"]

    dir_project = client.post(
        f"/api/v1/projects/{project['id']}/directories/{directory_id}/tasks",
        json={"title": "Tarefa no tópico"},
    ).json()
    dir_task_id = dir_project["directories"][0]["tasks"][0]["id"]

    for task_id, target in ((reminder["id"], "Q1"), (loose_task_id, "Q2"), (dir_task_id, "Q3")):
        res = client.patch(f"/api/v1/tasks/{task_id}", json={"eisenhower_quadrant": target})
        assert res.status_code == 200
        assert res.json()["eisenhower_quadrant"] == target

    updated_tasks = {item["id"]: item for item in client.get("/api/v1/tasks").json()}
    assert updated_tasks[reminder["id"]]["is_reminder"] is True
    assert updated_tasks[reminder["id"]]["category"]["id"] == category["id"]
    assert updated_tasks[loose_task_id]["parent_task_id"] == project["id"]
    assert updated_tasks[loose_task_id]["is_reminder"] is False
    assert updated_tasks[dir_task_id]["directory_id"] == directory_id
    assert updated_tasks[dir_task_id]["is_reminder"] is False


def test_quadrant_updates_priority_automatically_and_preserves_manual_override(client):
    created = client.post(
        "/api/v1/tasks",
        json={"title": "Definir prioridade pela matriz", "due_at": "2026-12-08T11:00:00"},
    ).json()
    task_id = created["id"]
    assert created["eisenhower_quadrant"] is None
    assert created["priority"] == "média"

    q1 = client.patch(f"/api/v1/tasks/{task_id}", json={"eisenhower_quadrant": "Q1"}).json()
    assert q1["priority"] == "alta"

    q2 = client.patch(f"/api/v1/tasks/{task_id}", json={"eisenhower_quadrant": "Q2"}).json()
    assert q2["priority"] == "média"

    q4 = client.patch(f"/api/v1/tasks/{task_id}", json={"eisenhower_quadrant": "Q4"}).json()
    assert q4["priority"] == "baixa"

    q3 = client.patch(f"/api/v1/tasks/{task_id}", json={"eisenhower_quadrant": "Q3"}).json()
    assert q3["priority"] == "média"

    # Editar prioridade manualmente sem mudar o quadrante mantém o ajuste manual
    manual = client.patch(
        f"/api/v1/tasks/{task_id}",
        json={"eisenhower_quadrant": "Q3", "priority": "alta"},
    ).json()
    assert manual["eisenhower_quadrant"] == "Q3"
    assert manual["priority"] == "alta"

    # Voltar para a Caixa de entrada preserva a prioridade atual
    inbox = client.patch(f"/api/v1/tasks/{task_id}", json={"eisenhower_quadrant": None}).json()
    assert inbox["eisenhower_quadrant"] is None
    assert inbox["priority"] == "alta"

    # Criar diretamente com quadrante já sincroniza a prioridade
    direct_q4 = client.post(
        "/api/v1/tasks",
        json={
            "title": "Tarefa direto no Q4",
            "due_at": "2026-12-08T12:00:00",
            "priority": "alta",
            "eisenhower_quadrant": "Q4",
        },
    ).json()
    assert direct_q4["eisenhower_quadrant"] == "Q4"
    assert direct_q4["priority"] == "baixa"


