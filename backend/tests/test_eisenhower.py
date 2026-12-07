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


def test_q2_auto_promotion_by_deadline_custom_lead_time_and_anti_fight(client):
    from datetime import datetime
    from zoneinfo import ZoneInfo

    from backend.app.db.session import SessionLocal
    from backend.app.services.eisenhower import promote_due_q2_tasks

    tz = ZoneInfo("America/Belem")
    # 1. Q2 padrão (1 dia antes): prazo 2026-12-11 -> promove em 2026-12-10
    default_q2 = client.post(
        "/api/v1/tasks",
        json={
            "title": "Pagar conta de internet",
            "eisenhower_quadrant": "Q2",
            "due_at": "2026-12-11T00:00:00",
        },
    ).json()

    # 2. Q2 com antecedência de 15 dias: prazo 2026-12-25 -> promove em 2026-12-10
    exam_q2 = client.post(
        "/api/v1/tasks",
        json={
            "title": "Estudar para prova de BD",
            "eisenhower_quadrant": "Q2",
            "q2_promote_days_before": 15,
            "due_at": "2026-12-25T00:00:00",
        },
    ).json()

    # 3. Q2 manual (-1): nunca sobe sozinho
    manual_q2 = client.post(
        "/api/v1/tasks",
        json={
            "title": "Revisão opcional",
            "eisenhower_quadrant": "Q2",
            "q2_promote_days_before": -1,
            "due_at": "2026-12-10T00:00:00",
        },
    ).json()

    # 4. Q3 perto do prazo: nunca sobe para Q1
    q3_task = client.post(
        "/api/v1/tasks",
        json={
            "title": "Responder grupo",
            "eisenhower_quadrant": "Q3",
            "due_at": "2026-12-10T00:00:00",
        },
    ).json()

    with SessionLocal() as db:
        # Em 09/12, nenhum está na janela ainda
        assert promote_due_q2_tasks(db, datetime(2026, 12, 9, 10, 0, tzinfo=tz)) == 0
        # Em 10/12, default_q2 (1 dia antes) e exam_q2 (15 dias antes) sobem
        assert promote_due_q2_tasks(db, datetime(2026, 12, 10, 10, 0, tzinfo=tz)) == 2

    tasks = {item["id"]: item for item in client.get("/api/v1/tasks").json()}
    assert tasks[default_q2["id"]]["eisenhower_quadrant"] == "Q1"
    assert tasks[default_q2["id"]]["priority"] == "alta"
    assert tasks[default_q2["id"]]["auto_promoted_at"] is not None

    assert tasks[exam_q2["id"]]["eisenhower_quadrant"] == "Q1"
    assert tasks[exam_q2["id"]]["priority"] == "alta"
    assert tasks[exam_q2["id"]]["auto_promoted_at"] is not None

    assert tasks[manual_q2["id"]]["eisenhower_quadrant"] == "Q2"
    assert tasks[q3_task["id"]]["eisenhower_quadrant"] == "Q3"

    # Anti-briga: devolver manualmente para Q2 fixa modo manual (-1) e não sobe de novo
    demoted = client.patch(
        f"/api/v1/tasks/{default_q2['id']}",
        json={"eisenhower_quadrant": "Q2"},
    ).json()
    assert demoted["eisenhower_quadrant"] == "Q2"
    assert demoted["priority"] == "média"
    assert demoted["auto_promoted_at"] is None
    assert demoted["q2_promote_days_before"] == -1

    with SessionLocal() as db:
        assert promote_due_q2_tasks(db, datetime(2026, 12, 10, 14, 0, tzinfo=tz)) == 0


def test_recurring_q2_is_effective_q1_only_on_occurrence_days(client):
    from datetime import date, datetime
    from zoneinfo import ZoneInfo

    from backend.app.db.session import SessionLocal
    from backend.app.models.models import Task
    from backend.app.services.eisenhower import attach_effective_quadrants, promote_due_q2_tasks

    tz = ZoneInfo("America/Belem")
    reminder = client.post(
        "/api/v1/tasks",
        json={
            "title": "Estudar Banco de Dados",
            "eisenhower_quadrant": "Q2",
            "due_at": "2026-12-08T00:00:00",
        },
    ).json()

    # Terça (2) e Quinta (4) começando em 2026-12-08 (terça)
    rule_res = client.post(
        f"/api/v1/recurrence/tasks/{reminder['id']}/rules",
        json={
            "kind": "weekdays",
            "interval": 1,
            "weekdays": [2, 4],
            "start_date": "2026-12-08",
        },
    )
    assert rule_res.status_code == 200

    with SessionLocal() as db:
        # Recorrente NÃO é sobrescrito no banco pela promoção de tarefa única
        assert promote_due_q2_tasks(db, datetime(2026, 12, 8, 9, 0, tzinfo=tz)) == 0
        task = db.get(Task, reminder["id"])
        assert task.eisenhower_quadrant.value == "Q2"

        # Terça (08/12): ocorrência pendente -> effective Q1 + promoted_for_today
        attach_effective_quadrants(db, [task], today=date(2026, 12, 8))
        assert task.eisenhower_quadrant.value == "Q2"
        assert task.effective_eisenhower_quadrant.value == "Q1"
        assert task.promoted_for_today is True

        # Quarta (09/12): sem ocorrência -> volta a Q2
        attach_effective_quadrants(db, [task], today=date(2026, 12, 9))
        assert task.effective_eisenhower_quadrant.value == "Q2"
        assert task.promoted_for_today is False

        # Quinta (10/12): ocorrência pendente -> effective Q1 novamente
        attach_effective_quadrants(db, [task], today=date(2026, 12, 10))
        assert task.effective_eisenhower_quadrant.value == "Q1"
        assert task.promoted_for_today is True



