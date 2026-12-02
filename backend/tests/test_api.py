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
