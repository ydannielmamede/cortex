from datetime import date, timedelta
from uuid import uuid4

from fastapi.testclient import TestClient

from backend.app.db.session import Base, engine
from backend.app.main import app
from backend.app.schemas.capture import AIResponse
from backend.app.services.ai_capture import validate_ai_response
from backend.app.services.project_matcher import reconcile_project_hierarchy

PASSWORD = "teste-seguro"
HEADERS = {"Authorization": f"Bearer {PASSWORD}"}

Base.metadata.create_all(bind=engine)
client = TestClient(app)


def _create_project(title=None, project_color="#6366f1"):
    response = client.post(
        "/api/v1/projects",
        headers=HEADERS,
        json={"title": title or f"Projeto {uuid4().hex[:8]}", "project_color": project_color},
    )
    assert response.status_code == 201
    return response.json()


def test_default_categories_are_no_longer_seeded_and_projects_work_without_category():
    project = _create_project()
    assert "category" not in project
    assert project["project_color"] == "#6366f1"
    client.delete(f"/api/v1/tasks/{project['id']}", headers=HEADERS)


def test_reminder_gets_a_date_and_is_listed_in_the_calendar():
    today = date.today().isoformat()
    created = client.post(
        "/api/v1/tasks",
        headers=HEADERS,
        json={"title": f"Lembrete {uuid4().hex[:6]}", "due_at": f"{today}T10:00:00"},
    )
    assert created.status_code == 201
    reminder = created.json()
    assert reminder["is_reminder"] is True
    assert reminder["category"] is None
    assert reminder["parent_task_id"] is None

    occurrences = client.get(
        f"/api/v1/recurrence/occurrences?start={today}&end={today}",
        headers=HEADERS,
    ).json()
    assert any(item["task_id"] == reminder["id"] for item in occurrences)

    no_date = client.post("/api/v1/tasks", headers=HEADERS, json={"title": f"Sem data {uuid4().hex[:6]}"})
    assert no_date.status_code == 201
    assert no_date.json()["due_at"] is not None
    for item in (reminder, no_date.json()):
        client.delete(f"/api/v1/tasks/{item['id']}", headers=HEADERS)


def test_project_tasks_do_not_need_a_date_and_stay_out_of_the_calendar():
    project = _create_project()
    updated = client.post(
        f"/api/v1/projects/{project['id']}/tasks",
        headers=HEADERS,
        json={"title": "Etapa sem data"},
    ).json()
    task = updated["tasks"][0]
    assert task["due_at"] is None
    assert task["is_reminder"] is False
    assert task["status"] == "A fazer"

    today = date.today()
    occurrences = client.get(
        f"/api/v1/recurrence/occurrences?start={today.isoformat()}&end={(today + timedelta(days=30)).isoformat()}",
        headers=HEADERS,
    ).json()
    assert all(item["task_id"] != task["id"] for item in occurrences)

    started = client.patch(
        f"/api/v1/tasks/{task['id']}",
        headers=HEADERS,
        json={"status": "Em andamento"},
    )
    assert started.status_code == 200
    assert started.json()["status"] == "Em andamento"
    assert started.json()["due_at"] is None

    client.delete(f"/api/v1/tasks/{task['id']}", headers=HEADERS)
    client.delete(f"/api/v1/tasks/{project['id']}", headers=HEADERS)


def test_a_task_outside_any_project_must_be_a_reminder():
    response = client.post(
        "/api/v1/tasks",
        headers=HEADERS,
        json={"title": "Solta", "is_reminder": False},
    )
    assert response.status_code == 422
    assert "projeto" in response.json()["detail"].lower()


def test_converting_between_reminder_and_project_task():
    project = _create_project()
    reminder = client.post(
        "/api/v1/tasks",
        headers=HEADERS,
        json={"title": f"Converter {uuid4().hex[:6]}", "due_at": f"{date.today().isoformat()}T08:00:00"},
    ).json()

    as_task = client.patch(
        f"/api/v1/tasks/{reminder['id']}",
        headers=HEADERS,
        json={"parent_task_id": project["id"], "due_at": None},
    )
    assert as_task.status_code == 200
    assert as_task.json()["is_reminder"] is False
    assert as_task.json()["parent_task_id"] == project["id"]
    assert as_task.json()["due_at"] is None

    back = client.patch(
        f"/api/v1/tasks/{reminder['id']}",
        headers=HEADERS,
        json={"is_reminder": True, "due_at": f"{date.today().isoformat()}T09:30:00"},
    )
    assert back.status_code == 200
    assert back.json()["is_reminder"] is True
    assert back.json()["parent_task_id"] is None

    client.delete(f"/api/v1/tasks/{reminder['id']}", headers=HEADERS)
    client.delete(f"/api/v1/tasks/{project['id']}", headers=HEADERS)


def test_categories_are_only_available_to_reminders_and_deleting_one_clears_reminders():
    name = f"Categoria {uuid4().hex[:8]}"
    created = client.post("/api/v1/categories", headers=HEADERS, json={"name": name, "color": "#0D9488"})
    assert created.status_code == 200
    category = created.json()
    assert client.post(
        "/api/v1/categories", headers=HEADERS, json={"name": name.upper(), "color": "#0D9488"}
    ).status_code == 409

    project_payload = client.post(
        "/api/v1/projects",
        headers=HEADERS,
        json={"title": f"Projeto sem categoria {uuid4().hex[:6]}", "category_id": category["id"]},
    )
    assert project_payload.status_code == 422
    project = _create_project()
    project_task_payload = client.post(
        f"/api/v1/projects/{project['id']}/tasks",
        headers=HEADERS,
        json={"title": "Tarefa sem categoria", "category_id": category["id"]},
    )
    assert project_task_payload.status_code == 422
    project_task = client.post(
        f"/api/v1/projects/{project['id']}/tasks",
        headers=HEADERS,
        json={"title": "Tarefa sem categoria"},
    ).json()["tasks"][0]
    assert "category_id" not in project_task
    assert client.patch(
        f"/api/v1/tasks/{project_task['id']}",
        headers=HEADERS,
        json={"category_id": category["id"]},
    ).status_code == 422
    assert client.patch(
        f"/api/v1/tasks/{project['id']}",
        headers=HEADERS,
        json={"category_id": category["id"]},
    ).status_code == 422
    assert client.patch(
        f"/api/v1/tasks/{project['id']}",
        headers=HEADERS,
        json={"project_color": "#12abef"},
    ).json()["project_color"] == "#12abef"
    assert client.patch(
        f"/api/v1/tasks/{project_task['id']}",
        headers=HEADERS,
        json={"project_color": "#12abef"},
    ).status_code == 422

    reminder = client.post(
        "/api/v1/tasks",
        headers=HEADERS,
        json={
            "title": f"Lembrete categorizado {uuid4().hex[:6]}",
            "category_id": category["id"],
            "due_at": f"{date.today().isoformat()}T10:00:00",
        },
    ).json()
    assert reminder["category"]["name"] == name
    assert client.patch(
        f"/api/v1/tasks/{reminder['id']}",
        headers=HEADERS,
        json={"project_color": "#12abef"},
    ).status_code == 422

    assert client.delete(f"/api/v1/categories/{category['id']}", headers=HEADERS).status_code == 204
    names = [item["name"] for item in client.get("/api/v1/categories", headers=HEADERS).json()]
    assert name not in names
    refreshed_reminder = client.get(f"/api/v1/tasks", headers=HEADERS).json()
    refreshed_reminder = next(item for item in refreshed_reminder if item["id"] == reminder["id"])
    assert refreshed_reminder["category"] is None
    assert client.delete("/api/v1/categories/999999", headers=HEADERS).status_code == 404
    client.delete(f"/api/v1/tasks/{reminder['id']}", headers=HEADERS)
    client.delete(f"/api/v1/tasks/{project_task['id']}", headers=HEADERS)
    client.delete(f"/api/v1/tasks/{project['id']}", headers=HEADERS)


def test_task_can_create_a_new_category_while_being_edited():
    reminder = client.post(
        "/api/v1/tasks",
        headers=HEADERS,
        json={"title": f"Com categoria nova {uuid4().hex[:6]}"},
    ).json()
    name = f"Nova {uuid4().hex[:8]}"
    updated = client.patch(
        f"/api/v1/tasks/{reminder['id']}",
        headers=HEADERS,
        json={"category_name": name, "category_color": "#DB2777"},
    )
    assert updated.status_code == 200
    assert updated.json()["category"]["name"] == name

    cleared = client.patch(f"/api/v1/tasks/{reminder['id']}", headers=HEADERS, json={"category_id": None})
    assert cleared.status_code == 200
    assert cleared.json()["category"] is None
    client.delete(f"/api/v1/tasks/{reminder['id']}", headers=HEADERS)


def test_capture_confirm_saves_reminders_tasks_and_projects_with_the_right_kind():
    today = date.today().isoformat()
    project_title = f"Projeto captura {uuid4().hex[:6]}"
    reminder_title = f"Lembrete captura {uuid4().hex[:6]}"
    response = client.post(
        "/api/v1/capture/confirm",
        headers=HEADERS,
        json={"tasks": [
            {
                "title": project_title,
                "category": f"Cat {uuid4().hex[:6]}",
                "priority": "média",
                "item_type": "project",
                "is_project": True,
            },
            {
                "title": "Primeira etapa",
                "category": "Sem categoria",
                "priority": "média",
                "item_type": "task",
                "project_name": project_title,
            },
            {
                "title": reminder_title,
                "category": "Sem categoria",
                "priority": "média",
                "item_type": "reminder",
                "due_at": f"{today}T18:00:00",
            },
        ]},
    )
    assert response.status_code == 200
    assert response.json()["saved"] == 3

    tasks = client.get("/api/v1/tasks", headers=HEADERS).json()
    reminder = next(item for item in tasks if item["title"] == reminder_title)
    step = next(item for item in tasks if item["title"] == "Primeira etapa" and item["parent_task_id"])
    assert reminder["is_reminder"] is True and reminder["category"] is None
    assert step["is_reminder"] is False and step["due_at"] is None
    assert step["category"] is None

    client.delete(f"/api/v1/tasks/{reminder['id']}", headers=HEADERS)
    client.delete(f"/api/v1/tasks/{step['id']}", headers=HEADERS)
    client.delete(f"/api/v1/tasks/{step['parent_task_id']}", headers=HEADERS)


def test_ai_item_type_distinguishes_reminder_task_and_project():
    response = validate_ai_response(
        '{"tasks":['
        '{"title":"Dentista","category":"Saúde","priority":"média","item_type":"reminder",'
        '"date_reference":{"expression":"terça às 14h","type":"future"}},'
        '{"title":"Escrever capítulo 2","category":"Faculdade","priority":"média","item_type":"task",'
        '"project_name":"TCC"},'
        '{"title":"Nova pesquisa","category":"Faculdade","priority":"média","item_type":"project"}'
        ']}'
    )
    reminder, task, project = response.tasks
    assert (reminder.item_type, reminder.is_reminder, reminder.is_project) == ("reminder", True, False)
    assert (task.item_type, task.is_reminder, task.project_name) == ("task", False, "TCC")
    assert (project.item_type, project.is_project, project.is_reminder) == ("project", True, False)


def test_ai_project_with_a_date_becomes_a_reminder_not_a_project():
    response = validate_ai_response(
        '{"tasks":[{"title":"Organizar festa","category":"Casa","priority":"média",'
        '"item_type":"project","date_reference":{"expression":"dia 19","type":"future"}}]}'
    )
    assert response.tasks[0].is_project is False
    assert response.tasks[0].item_type == "reminder"


def test_reconcile_turns_undated_task_without_project_into_a_task_of_a_new_project_or_a_reminder():
    undated_task = validate_ai_response(
        '{"tasks":[{"title":"Estudar normalização","category":"Faculdade","priority":"média",'
        '"item_type":"task"}]}'
    )
    reconciled = reconcile_project_hierarchy(undated_task, existing_projects=[])
    assert reconciled.tasks[0].is_project is True
    assert reconciled.tasks[0].title == "Faculdade"
    assert reconciled.tasks[1].project_name == "Faculdade"
    assert reconciled.tasks[1].is_reminder is False
    assert reconciled.tasks[1].due_at is None

    dated = validate_ai_response(
        '{"tasks":[{"title":"Pagar boleto","category":"Finanças","priority":"média","item_type":"task",'
        '"date_reference":{"expression":"dia 10","type":"future"}}]}'
    )
    dated.tasks[0].due_at = None
    from datetime import datetime
    dated.tasks[0].due_at = datetime(2026, 12, 10)
    reconciled_dated = reconcile_project_hierarchy(dated, existing_projects=[])
    assert len(reconciled_dated.tasks) == 1
    assert reconciled_dated.tasks[0].is_reminder is True
    assert reconciled_dated.tasks[0].item_type == "reminder"
    assert reconciled_dated.tasks[0].project_name is None


def test_reconcile_assigns_a_default_date_and_color_for_new_categories():
    from datetime import datetime

    response = validate_ai_response(
        '{"tasks":[{"title":"Ligar pro contador","category":"Finanças","priority":"média",'
        '"item_type":"reminder"}]}'
    )
    default_due = datetime(2026, 12, 4)
    reconciled = reconcile_project_hierarchy(response, [], default_reminder_due=default_due)
    assert reconciled.tasks[0].due_at == default_due
    assert reconciled.tasks[0].category_color is not None
    assert AIResponse.model_validate(reconciled.model_dump()).tasks[0].is_reminder is True


def test_migration_09_upgrades_and_downgrades(tmp_path):
    import os
    import subprocess
    import sys

    database = tmp_path / "migration.db"
    env = {
        **os.environ,
        "DATABASE_URL": f"sqlite:///{database}",
        "AUTH_PASSWORD_HASH": os.environ.get("AUTH_PASSWORD_HASH", "teste"),
    }

    def run(*args):
        return subprocess.run(
            [sys.executable, "-m", "alembic", *args],
            env=env,
            capture_output=True,
            text=True,
            check=True,
        )

    run("upgrade", "head")
    run("downgrade", "20261204_08")
    run("upgrade", "head")
