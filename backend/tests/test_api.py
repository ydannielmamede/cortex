from datetime import date, timedelta
from uuid import uuid4

from fastapi.testclient import TestClient

from backend.app.db.session import Base, engine, SessionLocal
from backend.app.main import app
from backend.app.models.models import Category, RecurrenceRule, Task, TaskOccurrence
from backend.app.schemas.capture import AIResponse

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


def test_capture_confirm_reports_partial_task_failures():
    assert client.post("/api/v1/auth/login", json={"password": PASSWORD}).status_code == 200
    headers = {}
    title = f"Captura parcial {uuid4().hex}"
    payload = {
        "tasks": [
            {
                "title": title,
                "category": "Faculdade",
                "priority": "média",
                "estimated_minutes": 0,
            },
            {
                "title": title,
                "category": "Faculdade",
                "priority": "média",
                "estimated_minutes": 0,
            },
            {
                "title": f"{title} segunda",
                "category": "Faculdade",
                "priority": "baixa",
                "estimated_minutes": 0,
            },
        ],
    }

    response = client.post("/api/v1/capture/confirm", headers=headers, json=payload)

    assert response.status_code == 200
    result = response.json()
    assert result["saved"] == 2
    assert [item["saved"] for item in result["tasks"]] == [True, False, True]
    assert result["tasks"][1]["error"]
    assert result["tasks"][0]["id"]
    assert result["tasks"][1]["id"] is None

    saved_tasks = client.get("/api/v1/tasks", headers=headers).json()
    created = [task for task in saved_tasks if task["title"].startswith(title)]
    assert len(created) == 2
    for task in created:
        client.delete(f"/api/v1/tasks/{task['id']}", headers=headers)


def test_capture_confirm_persists_recurrence_and_invalid_date_note():
    assert client.post("/api/v1/auth/login", json={"password": PASSWORD}).status_code == 200
    title = f"Captura recorrente {uuid4().hex}"
    category_name = f"Categoria da captura {uuid4().hex}"
    response = client.post(
        "/api/v1/capture/confirm",
        json={"tasks": [{
            "title": title,
            "description": "Revisar o conteúdo",
            "category": category_name,
            "category_color": "#0284C7",
            "priority": "média",
            "due_at": "2026-12-04T06:00:00-03:00",
            "recurrence": {
                "frequency": "weekly",
                "interval": 1,
                "weekdays": [1, 3, 5],
                "start_date": "2026-12-04",
                "end_date": None,
            },
            "invalid_date": {"expression": "31 de novembro às 25h"},
        }]},
    )

    assert response.status_code == 200
    confirm = response.json()
    assert confirm["saved"] == 1
    assert confirm["tasks"][0]["saved"] is True
    assert confirm["tasks"][0]["id"] > 0

    db = SessionLocal()
    try:
        task = db.query(Task).filter(Task.title == title).one()
        rule = db.query(RecurrenceRule).filter(RecurrenceRule.task_id == task.id).one()
        occurrences = db.query(TaskOccurrence).filter(TaskOccurrence.rule_id == rule.id).all()
        category = db.query(Category).filter(Category.name == category_name).one()

        assert rule.kind == "weekly"
        assert rule.weekdays == "1,3,5"
        assert rule.start_date == date(2026, 12, 4)
        assert len(occurrences) > 0
        assert category.color == "#0284C7"
        assert "Data informada pela IA (inválida): 31 de novembro às 25h" in task.description
    finally:
        db.close()


def test_task_update_creates_category_in_same_transaction():
    assert client.post("/api/v1/auth/login", json={"password": PASSWORD}).status_code == 200
    category = next(item for item in client.get("/api/v1/categories").json() if item["name"] == "Faculdade")
    title = f"Categoria transacional {uuid4().hex}"
    task = client.post(
        "/api/v1/tasks",
        json={"title": title, "category_id": category["id"]},
    ).json()
    category_name = f"Categoria nova {uuid4().hex}"

    response = client.patch(
        f"/api/v1/tasks/{task['id']}",
        json={"category_id": None, "category_name": category_name, "category_color": "#0284C7"},
    )

    assert response.status_code == 200
    assert response.json()["category"]["name"] == category_name
    client.delete(f"/api/v1/tasks/{task['id']}")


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
    client.delete(f"/api/v1/tasks/{project['id']}", headers=headers)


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


def test_projects_support_optional_directories_and_standalone_tasks():
    headers = {"Authorization": f"Bearer {PASSWORD}"}
    project_response = client.post(
        "/api/v1/projects",
        headers=headers,
        json={
            "title": "Trabalhar no projeto de testes",
            "description": "Objetivo amplo sem data",
        },
    )
    assert project_response.status_code == 201
    project = project_response.json()
    assert project["is_project"] is True
    assert project["due_at"] is None
    assert project["tasks"] == []
    assert project["directories"] == []

    standalone_response = client.post(
        f"/api/v1/projects/{project['id']}/tasks",
        headers=headers,
        json={"title": "Tarefa solta do projeto"},
    )
    assert standalone_response.status_code == 201
    standalone = standalone_response.json()["tasks"][0]

    directory_response = client.post(
        f"/api/v1/projects/{project['id']}/directories",
        headers=headers,
        json={"name": "Front end"},
    )
    assert directory_response.status_code == 201
    directory = directory_response.json()["directories"][0]
    assert directory["name"] == "Front end"
    assert directory["tasks"] == []

    grouped_response = client.post(
        f"/api/v1/projects/{project['id']}/directories/{directory['id']}/tasks",
        headers=headers,
        json={"title": "Adicionar emojis"},
    )
    assert grouped_response.status_code == 201
    grouped = grouped_response.json()["directories"][0]["tasks"][0]
    assert grouped["title"] == "Adicionar emojis"

    client.patch(
        f"/api/v1/tasks/{grouped['id']}",
        headers=headers,
        json={"status": "Concluído"},
    )
    moved = client.patch(
        f"/api/v1/projects/{project['id']}/tasks/{grouped['id']}/location",
        headers=headers,
        json={"directory_id": None},
    )
    assert moved.status_code == 200
    refreshed = moved.json()
    assert refreshed["status"] == "A fazer"
    assert {task["id"] for task in refreshed["tasks"]} == {standalone["id"], grouped["id"]}
    assert next(task for task in refreshed["tasks"] if task["id"] == grouped["id"])["status"] == "Concluído"
    assert refreshed["directories"][0]["tasks"] == []

    client.delete(f"/api/v1/tasks/{grouped['id']}", headers=headers)
    client.delete(f"/api/v1/tasks/{standalone['id']}", headers=headers)
    client.delete(f"/api/v1/tasks/{project['id']}", headers=headers)


def test_archiving_projects_hides_them_from_active_lists_and_preserves_tasks():
    headers = {}
    assert client.post("/api/v1/auth/login", json={"password": PASSWORD}).status_code == 200
    category = next(
        item for item in client.get("/api/v1/categories", headers=headers).json()
        if item["name"] == "Faculdade"
    )
    project = client.post(
        "/api/v1/projects",
        headers=headers,
        json={"title": "Projeto para arquivar"},
    ).json()
    task = client.post(
        f"/api/v1/projects/{project['id']}/tasks",
        headers=headers,
        json={"title": "Tarefa preservada ao arquivar"},
    ).json()["tasks"][0]

    archived = client.patch(
        f"/api/v1/projects/{project['id']}/archive",
        headers=headers,
        json={"is_archived": True},
    )
    assert archived.status_code == 200
    assert archived.json()["is_archived"] is True
    assert project["id"] not in {
        item["id"] for item in client.get("/api/v1/projects", headers=headers).json()
    }

    archived_list = client.get("/api/v1/projects?archived=true", headers=headers)
    assert archived_list.status_code == 200
    archived_project = next(item for item in archived_list.json() if item["id"] == project["id"])
    assert archived_project["tasks"][0]["id"] == task["id"]

    restored = client.patch(
        f"/api/v1/projects/{project['id']}/archive",
        headers=headers,
        json={"is_archived": False},
    )
    assert restored.status_code == 200
    assert restored.json()["is_archived"] is False
    assert project["id"] in {
        item["id"] for item in client.get("/api/v1/projects", headers=headers).json()
    }

    client.delete(f"/api/v1/tasks/{task['id']}", headers=headers)
    client.delete(f"/api/v1/tasks/{project['id']}", headers=headers)


def test_deleting_project_preserves_linked_tasks_as_standalone_tasks():
    headers = {}
    assert client.post("/api/v1/auth/login", json={"password": PASSWORD}).status_code == 200
    category = next(
        item for item in client.get("/api/v1/categories", headers=headers).json()
        if item["name"] == "Faculdade"
    )
    project = client.post(
        "/api/v1/projects",
        headers=headers,
        json={"title": "Projeto para excluir preservando tarefas"},
    ).json()
    standalone = client.post(
        f"/api/v1/projects/{project['id']}/tasks",
        headers=headers,
        json={"title": "Tarefa solta preservada", "due_at": "2026-12-09T18:30:00"},
    ).json()["tasks"][0]
    directory = client.post(
        f"/api/v1/projects/{project['id']}/directories",
        headers=headers,
        json={"name": "Diretório para excluir"},
    ).json()["directories"][0]
    grouped = client.post(
        f"/api/v1/projects/{project['id']}/directories/{directory['id']}/tasks",
        headers=headers,
        json={"title": "Tarefa de diretório preservada", "due_at": "2026-12-10T09:00:00"},
    ).json()["directories"][0]["tasks"][0]

    deleted = client.delete(f"/api/v1/projects/{project['id']}", headers=headers)
    assert deleted.status_code == 204
    remaining_projects = (
        client.get("/api/v1/projects", headers=headers).json()
        + client.get("/api/v1/projects?archived=true", headers=headers).json()
    )
    assert project["id"] not in {item["id"] for item in remaining_projects}
    tasks = {
        task["id"]: task
        for task in client.get("/api/v1/tasks", headers=headers).json()
    }
    for task_id in (standalone["id"], grouped["id"]):
        assert tasks[task_id]["parent_task_id"] is None
        assert tasks[task_id]["due_at"] is not None
    assert tasks[standalone["id"]]["title"] == "Tarefa solta preservada"
    assert tasks[grouped["id"]]["title"] == "Tarefa de diretório preservada"

    client.delete(f"/api/v1/tasks/{standalone['id']}", headers=headers)
    client.delete(f"/api/v1/tasks/{grouped['id']}", headers=headers)


def test_project_completes_when_all_linked_tasks_are_done_and_reopens_when_needed():
    headers = {}
    assert client.post("/api/v1/auth/login", json={"password": PASSWORD}).status_code == 200
    categories_response = client.get("/api/v1/categories", headers=headers)
    assert categories_response.status_code == 200, categories_response.text
    category = next(
        item for item in categories_response.json()
        if item["name"] == "Faculdade"
    )
    project = client.post(
        "/api/v1/projects",
        headers=headers,
        json={"title": "Projeto com conclusão automática"},
    ).json()
    directory = client.post(
        f"/api/v1/projects/{project['id']}/directories",
        headers=headers,
        json={"name": "Etapas"},
    ).json()["directories"][0]
    standalone = client.post(
        f"/api/v1/projects/{project['id']}/tasks",
        headers=headers,
        json={"title": "Tarefa solta para concluir"},
    ).json()["tasks"][0]
    grouped = client.post(
        f"/api/v1/projects/{project['id']}/directories/{directory['id']}/tasks",
        headers=headers,
        json={"title": "Tarefa agrupada para concluir"},
    ).json()["directories"][0]["tasks"][0]

    assert client.patch(
        f"/api/v1/tasks/{standalone['id']}",
        headers=headers,
        json={"status": "Concluído"},
    ).status_code == 200
    projects = client.get("/api/v1/projects", headers=headers).json()
    assert next(item for item in projects if item["id"] == project["id"])["status"] == "A fazer"

    assert client.patch(
        f"/api/v1/tasks/{grouped['id']}",
        headers=headers,
        json={"status": "Concluído"},
    ).status_code == 200
    projects = client.get("/api/v1/projects", headers=headers).json()
    refreshed_project = next(item for item in projects if item["id"] == project["id"])
    task_states = [
        (task["id"], task["status"], task["parent_task_id"])
        for task in client.get("/api/v1/tasks", headers=headers).json()
        if task["id"] in (standalone["id"], grouped["id"])
    ]
    assert refreshed_project["status"] == "Concluído", (refreshed_project, task_states)

    assert client.patch(
        f"/api/v1/tasks/{standalone['id']}",
        headers=headers,
        json={"status": "A fazer"},
    ).status_code == 200
    projects = client.get("/api/v1/projects", headers=headers).json()
    assert next(item for item in projects if item["id"] == project["id"])["status"] == "A fazer"

    for task_id in (standalone["id"], grouped["id"]):
        assert client.patch(
            f"/api/v1/tasks/{task_id}",
            headers=headers,
            json={"status": "Concluído"},
        ).status_code == 200
    refreshed = next(
        item for item in client.get("/api/v1/projects", headers=headers).json()
        if item["id"] == project["id"]
    )
    assert refreshed["status"] == "Concluído"

    new_task_response = client.post(
        f"/api/v1/projects/{project['id']}/tasks",
        headers=headers,
        json={"title": "Nova etapa reabre projeto"},
    )
    assert new_task_response.status_code == 201
    refreshed = new_task_response.json()
    assert refreshed["status"] == "A fazer"
    new_task = next(task for task in refreshed["tasks"] if task["title"] == "Nova etapa reabre projeto")

    assert client.delete(f"/api/v1/tasks/{new_task['id']}", headers=headers).status_code == 204
    assert client.delete(f"/api/v1/tasks/{standalone['id']}", headers=headers).status_code == 204
    assert client.delete(f"/api/v1/tasks/{grouped['id']}", headers=headers).status_code == 204
    client.delete(f"/api/v1/tasks/{project['id']}", headers=headers)


def test_capture_creates_suggested_directory_only_on_confirmation(monkeypatch):
    headers = {"Authorization": f"Bearer {PASSWORD}"}
    category = next(
        item for item in client.get("/api/v1/categories", headers=headers).json()
        if item["name"] == "Faculdade"
    )
    project = client.post(
        "/api/v1/projects",
        headers=headers,
        json={"title": "Projeto para captura"},
    ).json()
    archived_project = client.post(
        "/api/v1/projects",
        headers=headers,
        json={"title": "Projeto arquivado fora da captura"},
    ).json()
    assert client.patch(
        f"/api/v1/projects/{archived_project['id']}/archive",
        headers=headers,
        json={"is_archived": True},
    ).status_code == 200

    async def fake_capture(text, categories, projects):
        suggested_project = next(item for item in projects if item["name"] == "Projeto para captura")
        assert all(item["name"] != "Projeto arquivado fora da captura" for item in projects)
        assert suggested_project["directories"] == []
        return AIResponse.model_validate({
            "tasks": [{
                "title": "Aplicar responsividade",
                "category": "Faculdade",
                "priority": "média",
                "status": "Concluído",
                "project_name": project["title"],
                "directory_name": "Front end",
            }],
            "directories": [],
        })

    monkeypatch.setattr("backend.app.api.v1.capture.capture_tasks", fake_capture)
    preview_response = client.post(
        "/api/v1/capture/preview",
        headers=headers,
        json={"text": "Aplicar responsividade no diretório Front end do Projeto para captura"},
    )
    assert preview_response.status_code == 200
    preview = preview_response.json()
    assert preview["tasks"][0]["directory_name"] == "Front end"
    before_confirmation = next(
        item for item in client.get("/api/v1/projects", headers=headers).json()
        if item["id"] == project["id"]
    )
    assert before_confirmation["directories"] == []

    response = client.post("/api/v1/capture/confirm", headers=headers, json=preview)
    assert response.status_code == 200
    refreshed = next(
        item for item in client.get("/api/v1/projects", headers=headers).json()
        if item["id"] == project["id"]
    )
    assert refreshed["directories"][0]["name"] == "Front end"
    assert refreshed["directories"][0]["tasks"][0]["title"] == "Aplicar responsividade"
    assert refreshed["directories"][0]["tasks"][0]["status"] == "Concluído"

    client.delete(
        f"/api/v1/tasks/{refreshed['directories'][0]['tasks'][0]['id']}",
        headers=headers,
    )
    client.delete(f"/api/v1/tasks/{project['id']}", headers=headers)
    client.delete(f"/api/v1/tasks/{archived_project['id']}", headers=headers)


def test_capture_enriches_project_context_and_creates_new_project_with_sections(monkeypatch):
    headers = {"Authorization": f"Bearer {PASSWORD}"}
    category = next(
        item for item in client.get("/api/v1/categories", headers=headers).json()
        if item["name"] == "Faculdade"
    )
    existing_project = client.post(
        "/api/v1/projects",
        headers=headers,
        json={
            "title": "Manutenção da Casa",
            "description": "Reparos gerais e melhorias domésticas",
        },
    ).json()
    project_with_task = client.post(
        f"/api/v1/projects/{existing_project['id']}/tasks",
        headers=headers,
        json={"title": "Trocar filtro de água"},
    ).json()
    existing_task = project_with_task["tasks"][0]

    new_project_title = f"Viagem de Férias {uuid4().hex[:6]}"

    async def fake_capture(text, categories, projects):
        ctx = next(item for item in projects if item["name"] == "Manutenção da Casa")
        assert "category" not in ctx
        assert "Reparos gerais" in ctx["description"]
        assert "Trocar filtro de água" in ctx["sample_tasks"]
        return AIResponse.model_validate({
            "tasks": [
                {
                    "title": "Emitir passagens",
                    "category": "Faculdade",
                    "priority": "alta",
                    "project_name": new_project_title,
                    "directory_name": "Transporte",
                },
                {
                    "title": "Reservar hotel",
                    "category": "Faculdade",
                    "priority": "média",
                    "project_name": new_project_title,
                    "directory_name": "Hospedagem",
                },
            ],
            "directories": [],
        })

    monkeypatch.setattr("backend.app.api.v1.capture.capture_tasks", fake_capture)
    preview_response = client.post(
        "/api/v1/capture/preview",
        headers=headers,
        json={"text": f"{new_project_title}: emitir passagens e reservar hotel"},
    )
    assert preview_response.status_code == 200
    preview = preview_response.json()
    assert preview["tasks"][0]["is_project"] is True
    assert preview["tasks"][0]["title"] == new_project_title
    assert len(preview["tasks"]) == 3

    confirm_response = client.post("/api/v1/capture/confirm", headers=headers, json=preview)
    assert confirm_response.status_code == 200
    confirm_data = confirm_response.json()
    assert confirm_data["saved"] == 3

    created_project = next(
        item for item in client.get("/api/v1/projects", headers=headers).json()
        if item["title"] == new_project_title
    )
    dir_names = {directory["name"] for directory in created_project["directories"]}
    assert dir_names == {"Transporte", "Hospedagem"}

    for directory in created_project["directories"]:
        for task_item in directory["tasks"]:
            client.delete(f"/api/v1/tasks/{task_item['id']}", headers=headers)
    client.delete(f"/api/v1/tasks/{created_project['id']}", headers=headers)
    client.delete(f"/api/v1/tasks/{existing_task['id']}", headers=headers)
    client.delete(f"/api/v1/tasks/{existing_project['id']}", headers=headers)


def test_project_list_omits_categories_and_exposes_subtasks():
    headers = {}
    assert client.post("/api/v1/auth/login", json={"password": PASSWORD}).status_code == 200
    category = next(
        item for item in client.get("/api/v1/categories", headers=headers).json()
        if item["name"] == "Faculdade"
    )
    project = client.post(
        "/api/v1/projects",
        headers=headers,
        json={"title": "Projeto com checklist na resposta"},
    ).json()
    task = client.post(
        f"/api/v1/projects/{project['id']}/tasks",
        headers=headers,
        json={"title": "Etapa com checklist"},
    ).json()["tasks"][0]
    updated = client.patch(
        f"/api/v1/tasks/{task['id']}",
        headers=headers,
        json={"subtasks": [{"title": "Checklist recebido pela captura", "completed": True}]},
    )
    assert updated.status_code == 200

    listed_project = next(
        item for item in client.get("/api/v1/projects", headers=headers).json()
        if item["id"] == project["id"]
    )
    listed_task = next(item for item in listed_project["tasks"] if item["id"] == task["id"])
    assert "category_id" not in listed_task
    assert listed_task["subtasks"] == [{
        "id": updated.json()["subtasks"][0]["id"],
        "title": "Checklist recebido pela captura",
        "completed": True,
    }]

    assert client.delete(f"/api/v1/tasks/{task['id']}", headers=headers).status_code == 204
    assert client.delete(f"/api/v1/tasks/{project['id']}", headers=headers).status_code == 204


def test_task_patch_synchronizes_subtasks_and_rejects_invalid_ids():
    headers = {}
    assert client.post("/api/v1/auth/login", json={"password": PASSWORD}).status_code == 200
    category = next(
        item for item in client.get("/api/v1/categories", headers=headers).json()
        if item["name"] == "Faculdade"
    )

    def create_task(title):
        response = client.post(
            "/api/v1/tasks",
            headers=headers,
            json={"title": title, "category_id": category["id"]},
        )
        assert response.status_code == 201
        return response.json()

    task = create_task("Tarefa com subtarefas sincronizadas")
    other_task = create_task("Tarefa dona de outra subtarefa")
    initial = client.patch(
        f"/api/v1/tasks/{task['id']}",
        headers=headers,
        json={"subtasks": [
            {"title": "Manter e editar"},
            {"title": "Remover"},
        ]},
    ).json()["subtasks"]
    foreign = client.patch(
        f"/api/v1/tasks/{other_task['id']}",
        headers=headers,
        json={"subtasks": [{"title": "Subtarefa alheia"}]},
    ).json()["subtasks"][0]
    retained = initial[0]
    omitted = initial[1]

    synchronized = client.patch(
        f"/api/v1/tasks/{task['id']}",
        headers=headers,
        json={"subtasks": [
            {"id": retained["id"], "title": "Editada sem trocar o ID", "completed": True},
            {"title": "Nova subtarefa"},
        ]},
    )
    assert synchronized.status_code == 200
    synchronized_subtasks = synchronized.json()["subtasks"]
    assert len(synchronized_subtasks) == 2
    edited = next(item for item in synchronized_subtasks if item["id"] == retained["id"])
    assert edited["title"] == "Editada sem trocar o ID"
    assert edited["completed"] is True
    assert all(item["id"] != omitted["id"] for item in synchronized_subtasks)

    duplicate = client.patch(
        f"/api/v1/tasks/{task['id']}",
        headers=headers,
        json={"subtasks": [
            {"id": retained["id"], "title": "Duplicada"},
            {"id": retained["id"], "title": "Duplicada de novo"},
        ]},
    )
    assert duplicate.status_code == 422
    assert "duplicados" in duplicate.json()["detail"]

    foreign_id = client.patch(
        f"/api/v1/tasks/{task['id']}",
        headers=headers,
        json={"subtasks": [{"id": foreign["id"], "title": "Subtarefa alheia"}]},
    )
    assert foreign_id.status_code == 422
    assert "não pertencem" in foreign_id.json()["detail"]

    unchanged = client.patch(
        f"/api/v1/tasks/{task['id']}",
        headers=headers,
        json={"title": "Sem alterar checklist"},
    )
    assert unchanged.status_code == 200
    assert unchanged.json()["subtasks"] == synchronized_subtasks

    assert client.delete(f"/api/v1/tasks/{task['id']}", headers=headers).status_code == 204
    assert client.delete(f"/api/v1/tasks/{other_task['id']}", headers=headers).status_code == 204


def test_recurrence_rule_get_edit_and_delete_preserve_completed_occurrences():
    headers = {}
    assert client.get("/api/v1/recurrence/tasks/999999/rule").status_code == 401
    assert client.post("/api/v1/auth/login", json={"password": PASSWORD}).status_code == 200
    category = next(
        item for item in client.get("/api/v1/categories", headers=headers).json()
        if item["name"] == "Faculdade"
    )
    task = client.post(
        "/api/v1/tasks",
        headers=headers,
        json={"title": "Tarefa com regra recorrente", "category_id": category["id"]},
    ).json()
    task_without_rule = client.post(
        "/api/v1/tasks",
        headers=headers,
        json={"title": "Tarefa sem regra recorrente", "category_id": category["id"]},
    ).json()

    task_rule_url = f"/api/v1/recurrence/tasks/{task['id']}/rule"
    empty_rule_url = f"/api/v1/recurrence/tasks/{task_without_rule['id']}/rule"
    task_rules_url = f"/api/v1/recurrence/tasks/{task['id']}/rules"
    assert client.get(task_rule_url, headers=headers).json() is None
    assert client.get(empty_rule_url, headers=headers).json() is None
    assert client.get("/api/v1/recurrence/tasks/999999/rule", headers=headers).status_code == 404
    assert client.get(task_rules_url, headers=headers).json() is None
    assert client.post(
        "/api/v1/recurrence/tasks/999999/rules",
        headers=headers,
        json={"kind": "daily", "start_date": date.today().isoformat()},
    ).status_code == 404

    today = date.today()
    weekday = today.isoweekday()
    rule_payload = {
        "kind": "weekdays",
        "interval": 1,
        "weekdays": [weekday],
        "start_date": today.isoformat(),
        "end_date": None,
    }
    created = client.post(task_rules_url, headers=headers, json=rule_payload)
    assert created.status_code == 200
    rule_id = created.json()["id"]
    rule = client.get(task_rule_url, headers=headers)
    assert rule.status_code == 200
    assert rule.json() == {
        "id": rule_id,
        "task_id": task["id"],
        **rule_payload,
    }

    events = client.get(
        "/api/v1/recurrence/occurrences",
        headers=headers,
        params={"start": today.isoformat(), "end": (today + timedelta(days=60)).isoformat()},
    ).json()
    matching = [event for event in events if event.get("task_id") == task["id"]]
    assert matching
    occurrence_id = int(matching[0]["id"].removeprefix("occurrence-"))
    completed = client.patch(
        f"/api/v1/recurrence/occurrences/{occurrence_id}",
        headers=headers,
        json={"completed": True},
    )
    assert completed.status_code == 200

    edited_payload = {
        **rule_payload,
        "weekdays": [weekday % 7 + 1],
    }
    edited = client.patch(
        f"/api/v1/recurrence/rules/{rule_id}",
        headers=headers,
        json=edited_payload,
    )
    assert edited.status_code == 200
    assert client.get(task_rule_url, headers=headers).json()["weekdays"] == edited_payload["weekdays"]

    db = SessionLocal()
    try:
        preserved = db.get(TaskOccurrence, occurrence_id)
        assert preserved is not None
        assert preserved.completed is True
    finally:
        db.close()

    assert client.post("/api/v1/auth/logout").status_code == 200
    assert client.delete(f"/api/v1/recurrence/rules/{rule_id}").status_code == 401
    assert client.post("/api/v1/auth/login", json={"password": PASSWORD}).status_code == 200
    deleted = client.delete(f"/api/v1/recurrence/rules/{rule_id}", headers=headers)
    assert deleted.status_code == 204
    assert client.get(task_rule_url, headers=headers).json() is None
    db = SessionLocal()
    try:
        assert db.get(RecurrenceRule, rule_id) is None
        assert db.get(TaskOccurrence, occurrence_id) is None
        assert db.query(TaskOccurrence).filter(TaskOccurrence.rule_id == rule_id).count() == 0
    finally:
        db.close()
    assert client.delete(f"/api/v1/recurrence/rules/{rule_id}", headers=headers).status_code == 404
    assert client.delete(f"/api/v1/tasks/{task['id']}", headers=headers).status_code == 204
    assert client.delete(f"/api/v1/tasks/{task_without_rule['id']}", headers=headers).status_code == 204


def test_moving_recurring_occurrence_keeps_time_and_uses_override_date():
    headers = {}
    assert client.post("/api/v1/auth/login", json={"password": PASSWORD}).status_code == 200
    category = next(
        item for item in client.get("/api/v1/categories", headers=headers).json()
        if item["name"] == "Faculdade"
    )
    today = date.today()
    task = client.post(
        "/api/v1/tasks",
        headers=headers,
        json={
            "title": "Recorrência remarcável",
            "category_id": category["id"],
            "due_at": f"{today.isoformat()}T08:15:00",
        },
    ).json()
    rule = client.post(
        f"/api/v1/recurrence/tasks/{task['id']}/rules",
        headers=headers,
        json={
            "kind": "daily",
            "interval": 1,
            "start_date": today.isoformat(),
            "end_date": None,
        },
    ).json()
    original_events = client.get(
        "/api/v1/recurrence/occurrences",
        headers=headers,
        params={"start": today.isoformat(), "end": today.isoformat()},
    ).json()
    occurrence = next(
        event for event in original_events
        if event.get("rule_id") == rule["id"]
    )
    assert occurrence["time"] == "08:15"

    moved_date = today + timedelta(days=2)
    moved = client.patch(
        f"/api/v1/recurrence/occurrences/{occurrence['id'].removeprefix('occurrence-')}",
        headers=headers,
        json={"due_override": f"{moved_date.isoformat()}T08:15:00"},
    )
    assert moved.status_code == 200
    assert moved.json()["occurrence_date"] == moved_date.isoformat()
    assert moved.json()["time"] == "08:15"

    moved_events = client.get(
        "/api/v1/recurrence/occurrences",
        headers=headers,
        params={"start": moved_date.isoformat(), "end": moved_date.isoformat()},
    ).json()
    assert any(event["id"] == occurrence["id"] for event in moved_events)
    assert next(event for event in moved_events if event["id"] == occurrence["id"])["time"] == "08:15"
    original_events = client.get(
        "/api/v1/recurrence/occurrences",
        headers=headers,
        params={"start": today.isoformat(), "end": today.isoformat()},
    ).json()
    assert all(event["id"] != occurrence["id"] for event in original_events)

    assert client.delete(f"/api/v1/recurrence/rules/{rule['id']}", headers=headers).status_code == 204
    assert client.delete(f"/api/v1/tasks/{task['id']}", headers=headers).status_code == 204


def test_occurrence_list_skips_rows_with_missing_recurrence_rule():
    from sqlalchemy import text

    assert client.post("/api/v1/auth/login", json={"password": PASSWORD}).status_code == 200
    today = date.today()
    db = SessionLocal()
    db.execute(text("PRAGMA foreign_keys=OFF"))
    orphan = TaskOccurrence(rule_id=999999, occurrence_date=today)
    db.add(orphan)
    db.commit()
    db.refresh(orphan)
    occurrence_id = orphan.id
    db.execute(text("PRAGMA foreign_keys=ON"))
    db.close()

    try:
        response = client.get(
            "/api/v1/recurrence/occurrences",
            params={"start": today.isoformat(), "end": today.isoformat()},
        )
        assert response.status_code == 200
        assert all(event["id"] != f"occurrence-{occurrence_id}" for event in response.json())
    finally:
        db = SessionLocal()
        try:
            db.query(TaskOccurrence).filter(TaskOccurrence.id == occurrence_id).delete()
            db.commit()
        finally:
            db.close()


def test_capture_preview_and_confirm_recurring_study_with_existing_project(monkeypatch):
    from backend.app.services import ai_capture

    headers = {"Authorization": f"Bearer {PASSWORD}"}
    project_title = f"Aprender Python {uuid4().hex[:6]}"
    project = client.post(
        "/api/v1/projects",
        headers=headers,
        json={"title": project_title},
    ).json()
    client.post(
        f"/api/v1/projects/{project['id']}/directories",
        headers=headers,
        json={"name": "django"},
    )

    response_body = {
        "choices": [{
            "message": {
                "content": (
                    '{"tasks":[{'
                    '"title":"Estudar Python Django",'
                    '"description":"Estudar Python Django toda segunda, quarta e sexta",'
                    '"category":"Estudos",'
                    '"item_type":"task",'
                    f'"project_name":"{project_title}",'
                    '"directory_name":"django",'
                    '"priority":"média",'
                    '"eisenhower_quadrant":null,'
                    '"date_reference":{"expression":null,"type":"none"},'
                    '"recurrence":{"frequency":"weekly","interval":1,"weekdays":[2,4]}'
                    '}]}'
                )
            },
            "finish_reason": "stop",
        }]
    }

    class FakeResponse:
        status_code = 200

        def json(self):
            return response_body

    class FakeClient:
        def __init__(self, *, timeout):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return None

        async def post(self, url, *, headers, json):
            return FakeResponse()

    monkeypatch.setattr(ai_capture.httpx, "AsyncClient", FakeClient)

    created_task_id = None
    try:
        preview_response = client.post(
            "/api/v1/capture/preview",
            headers=headers,
            json={"text": "estudar python djando toda segunda quarta e sexta"},
        )
        assert preview_response.status_code == 200
        preview = preview_response.json()
        assert len(preview["tasks"]) == 1
        item = preview["tasks"][0]
        assert item["item_type"] == "reminder"
        assert item["is_reminder"] is True
        assert item["is_project"] is False
        assert item["project_name"] is None
        assert item["directory_name"] is None
        assert item["eisenhower_quadrant"] is None
        assert item["recurrence"]["frequency"] == "weekly"
        assert item["recurrence"]["weekdays"] == [1, 3, 5]

        confirm_response = client.post(
            "/api/v1/capture/confirm",
            headers=headers,
            json=preview,
        )
        assert confirm_response.status_code == 200
        confirm = confirm_response.json()
        assert confirm["saved"] == 1
        assert confirm["tasks"][0]["saved"] is True
        created_task_id = confirm["tasks"][0]["id"]

        tasks_list = client.get("/api/v1/tasks", headers=headers).json()
        saved_task = next(t for t in tasks_list if t["id"] == created_task_id)
        assert saved_task["is_reminder"] is True
        assert saved_task["parent_task_id"] is None
        assert saved_task["directory_id"] is None
        assert saved_task["eisenhower_quadrant"] is None

        rule_response = client.get(
            f"/api/v1/recurrence/tasks/{created_task_id}/rule",
            headers=headers,
        )
        assert rule_response.status_code == 200
        saved_rule = rule_response.json()
        assert saved_rule["kind"] == "weekly"
        assert saved_rule["weekdays"] == [1, 3, 5]

        start_date = date.fromisoformat(saved_rule["start_date"])
        end_date = start_date + timedelta(days=13)
        occurrences = client.get(
            "/api/v1/recurrence/occurrences",
            headers=headers,
            params={"start": start_date.isoformat(), "end": end_date.isoformat()},
        ).json()
        study_occurrences = [
            occ for occ in occurrences if occ["task_id"] == created_task_id
        ]
        assert len(study_occurrences) == 6
        assert all(
            date.fromisoformat(occ["occurrence_date"]).isoweekday() in {1, 3, 5}
            for occ in study_occurrences
        )
        assert all(occ["time"] is None for occ in study_occurrences)

        refreshed_project = next(
            p for p in client.get("/api/v1/projects", headers=headers).json()
            if p["id"] == project["id"]
        )
        assert refreshed_project["tasks"] == []
        assert refreshed_project["directories"][0]["tasks"] == []
    finally:
        if created_task_id:
            client.delete(f"/api/v1/tasks/{created_task_id}", headers=headers)
        client.delete(f"/api/v1/tasks/{project['id']}", headers=headers)
