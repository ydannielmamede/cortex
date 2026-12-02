from fastapi.testclient import TestClient

from backend.app.db.session import Base, engine, SessionLocal
from backend.app.main import app
from backend.app.models.models import Category

PASSWORD = "teste-seguro"

Base.metadata.create_all(bind=engine)
client = TestClient(app)


def setup_function():
    client.cookies.clear()
    db = SessionLocal()
    try:
        if not db.query(Category).filter(Category.name == "Faculdade").first():
            db.add(Category(name="Faculdade", color="#4F46E5"))
            db.commit()
    finally:
        db.close()


def test_login_logout_and_me():
    response = client.post("/api/v1/auth/login", json={"password": PASSWORD})
    assert response.status_code == 200
    assert client.get("/api/v1/auth/me").json()["authenticated"] is True
    assert client.post("/api/v1/auth/logout").status_code == 200
    assert client.get("/api/v1/auth/me").status_code == 401


def test_bearer_token_and_categories():
    headers = {"Authorization": f"Bearer {PASSWORD}"}
    response = client.get("/api/v1/categories", headers=headers)
    assert response.status_code == 200
    assert "Faculdade" in [item["name"] for item in response.json()]


def test_health_is_public():
    assert client.get("/api/v1/health").json() == {"status": "ok"}


def test_confirm_preview_and_summary():
    headers = {"Authorization": f"Bearer {PASSWORD}"}
    preview = {"tasks": [{
        "title": "Ler capítulo",
        "description": "",
        "category": "Faculdade",
        "priority": "alta",
        "due_at": None,
        "estimated_minutes": 30,
        "status": "A fazer",
        "subtasks": [{"title": "Primeiro tópico", "completed": False}],
    }]}
    response = client.post("/api/v1/capture/confirm", headers=headers, json=preview)
    assert response.status_code == 200
    assert response.json()["saved"] == 1

    tasks = client.get("/api/v1/tasks", headers=headers).json()
    assert tasks[0]["title"] == "Ler capítulo"
    assert tasks[0]["subtasks"][0]["title"] == "Primeiro tópico"

    summary = client.get("/api/v1/tasks/summary/day", headers=headers)
    assert summary.status_code == 200


def test_capture_can_save_a_project_without_deadline_or_generated_subtasks():
    headers = {"Authorization": f"Bearer {PASSWORD}"}
    response = client.post(
        "/api/v1/capture/confirm",
        headers=headers,
        json={"tasks": [{
            "title": "Trabalhar no projeto amplo",
            "description": "",
            "category": "Faculdade",
            "is_project": True,
            "priority": "média",
            "due_at": "2026-12-03T10:00:00-03:00",
            "estimated_minutes": 0,
            "status": "A fazer",
            "subtasks": [{"title": "Não gerar esta etapa", "completed": False}],
        }]},
    )
    assert response.status_code == 200

    project = next(
        task for task in client.get("/api/v1/tasks", headers=headers).json()
        if task["title"] == "Trabalhar no projeto amplo"
    )
    assert project["is_project"] is True
    assert project["due_at"] is None
    assert project["subtasks"] == []


def test_calendar_includes_tasks_with_due_dates():
    headers = {"Authorization": f"Bearer {PASSWORD}"}
    category = next(
        item for item in client.get("/api/v1/categories", headers=headers).json()
        if item["name"] == "Faculdade"
    )
    task_response = client.post(
        "/api/v1/tasks",
        headers=headers,
        json={
            "title": "Calendário tarefa comum",
            "category_id": category["id"],
            "due_at": "2026-12-03T10:00:00-03:00",
            "priority": "média",
            "estimated_minutes": 15,
            "status": "A fazer",
        },
    )
    assert task_response.status_code == 201
    task_id = task_response.json()["id"]

    response = client.get(
        "/api/v1/recurrence/occurrences",
        headers=headers,
        params={"start": "2026-12-03", "end": "2026-12-03"},
    )
    assert response.status_code == 200
    event = next(item for item in response.json() if item["task_id"] == task_id)
    assert event["title"] == "Calendário tarefa comum"
    assert event["occurrence_date"] == "2026-12-03"
    assert event["time"] == "10:00"

    client.delete(f"/api/v1/tasks/{task_id}", headers=headers)


def test_projects_keep_parent_open_and_link_manual_tasks():
    headers = {"Authorization": f"Bearer {PASSWORD}"}
    category = next(
        item for item in client.get("/api/v1/categories", headers=headers).json()
        if item["name"] == "Faculdade"
    )
    project_response = client.post(
        "/api/v1/projects",
        headers=headers,
        json={
            "title": "Trabalhar no projeto de testes",
            "category_id": category["id"],
            "description": "Objetivo amplo sem data",
        },
    )
    assert project_response.status_code == 201
    project = project_response.json()
    assert project["is_project"] is True
    assert project["due_at"] is None
    assert project["tasks"] == []

    child_response = client.post(
        f"/api/v1/projects/{project['id']}/tasks",
        headers=headers,
        json={"title": "Alterar front-end do projeto de testes"},
    )
    assert child_response.status_code == 201
    child = next(
        task for task in child_response.json()["tasks"]
        if task["title"] == "Alterar front-end do projeto de testes"
    )
    assert child["children"] == []

    nested_response = client.post(
        f"/api/v1/projects/{project['id']}/tasks/{child['id']}/children",
        headers=headers,
        json={"title": "Ajustar navegação mobile"},
    )
    assert nested_response.status_code == 201
    refreshed_parent = next(
        task for task in nested_response.json()["tasks"]
        if task["id"] == child["id"]
    )
    assert refreshed_parent["children"][0]["title"] == "Ajustar navegação mobile"

    too_deep_response = client.post(
        f"/api/v1/projects/{project['id']}/tasks/{refreshed_parent['children'][0]['id']}/children",
        headers=headers,
        json={"title": "Nível não permitido"},
    )
    assert too_deep_response.status_code == 404

    move_response = client.patch(
        f"/api/v1/projects/{project['id']}/tasks/{child['id']}/parent",
        headers=headers,
        json={"parent_task_id": project["id"]},
    )
    assert move_response.status_code == 404

    assert client.patch(
        f"/api/v1/tasks/{child['id']}",
        headers=headers,
        json={"status": "Concluído"},
    ).status_code == 200
    projects = client.get("/api/v1/projects", headers=headers).json()
    refreshed = next(item for item in projects if item["id"] == project["id"])
    assert refreshed["status"] == "A fazer"
    assert refreshed["tasks"][0]["status"] == "Concluído"
    assert refreshed["tasks"][0]["children"][0]["status"] == "A fazer"

    client.delete(f"/api/v1/tasks/{refreshed_parent['children'][0]['id']}", headers=headers)
    client.delete(f"/api/v1/tasks/{child['id']}", headers=headers)
    client.delete(f"/api/v1/tasks/{project['id']}", headers=headers)


def test_project_task_can_be_moved_under_another_task_without_changing_status():
    headers = {"Authorization": f"Bearer {PASSWORD}"}
    category = next(
        item for item in client.get("/api/v1/categories", headers=headers).json()
        if item["name"] == "Faculdade"
    )
    project = client.post(
        "/api/v1/projects",
        headers=headers,
        json={"title": "Projeto para reorganizar", "category_id": category["id"]},
    ).json()
    parent_result = client.post(
        f"/api/v1/projects/{project['id']}/tasks",
        headers=headers,
        json={"title": "Front end"},
    )
    parent = parent_result.json()["tasks"][0]
    child_result = client.post(
        f"/api/v1/projects/{project['id']}/tasks",
        headers=headers,
        json={"title": "Adicionar emojis"},
    )
    child = next(
        item for item in child_result.json()["tasks"]
        if item["title"] == "Adicionar emojis"
    )
    client.patch(
        f"/api/v1/tasks/{child['id']}",
        headers=headers,
        json={"status": "Concluído"},
    )

    moved = client.patch(
        f"/api/v1/projects/{project['id']}/tasks/{child['id']}/parent",
        headers=headers,
        json={"parent_task_id": parent["id"]},
    )
    assert moved.status_code == 200
    refreshed_parent = next(
        item for item in moved.json()["tasks"]
        if item["id"] == parent["id"]
    )
    assert refreshed_parent["children"][0]["id"] == child["id"]
    assert refreshed_parent["children"][0]["status"] == "Concluído"

    client.delete(f"/api/v1/tasks/{child['id']}", headers=headers)
    client.delete(f"/api/v1/tasks/{parent['id']}", headers=headers)
    client.delete(f"/api/v1/tasks/{project['id']}", headers=headers)
