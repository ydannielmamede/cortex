from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

from backend.app.db.session import Base, SessionLocal, engine
from backend.app.main import app
from backend.app.models.models import (
    PomodoroPhase,
    PomodoroSession,
    PomodoroSessionStatus,
    Task,
    TaskPriority,
    TaskStatus,
)
from backend.app.services.analytics import build_consistency_heatmap
from backend.tests.conftest import PASSWORD


@pytest.fixture
def client():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    with TestClient(app) as test_client:
        response = test_client.post("/api/v1/auth/login", json={"password": PASSWORD})
        assert response.status_code == 200
        yield test_client
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)


def _add_focus_session(
    db,
    *,
    task_id: int | None,
    elapsed_minutes: int,
    completed_at: datetime | None = None,
    phase: PomodoroPhase = PomodoroPhase.FOCUS,
    status: PomodoroSessionStatus = PomodoroSessionStatus.COMPLETED,
) -> PomodoroSession:
    when = completed_at or datetime.now(timezone.utc)
    seconds = elapsed_minutes * 60
    session = PomodoroSession(
        phase=phase,
        status=status,
        planned_seconds=seconds,
        elapsed_seconds=seconds,
        cycle_index=1,
        task_id=task_id,
        started_at=when - timedelta(seconds=seconds),
        completed_at=when if status == PomodoroSessionStatus.COMPLETED else None,
    )
    db.add(session)
    db.commit()
    db.refresh(session)
    return session


def test_calibration_and_templates_require_authentication():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    with TestClient(app) as unauth_client:
        assert unauth_client.get("/api/v1/tasks/calibration").status_code == 401
        assert unauth_client.get("/api/v1/projects/templates").status_code == 401
        assert unauth_client.post("/api/v1/projects/templates", json={"name": "X"}).status_code == 401


def test_estimate_calibration_states_and_filters(client):
    # Sem amostras -> insufficient_data
    empty = client.get("/api/v1/tasks/calibration")
    assert empty.status_code == 200
    assert empty.json()["status"] == "insufficient_data"
    assert empty.json()["sample_size"] == 0
    assert empty.json()["ratio"] is None

    # Cria projeto + tarefas com estimativas variadas
    project = client.post("/api/v1/projects", json={"title": "Estudos"}).json()
    t1 = client.post(
        "/api/v1/tasks",
        json={"title": "Ler capítulo 1", "parent_task_id": project["id"], "estimated_minutes": 30},
    ).json()
    t2 = client.post(
        "/api/v1/tasks",
        json={"title": "Resolver lista", "parent_task_id": project["id"], "estimated_minutes": 30},
    ).json()
    t_no_est = client.post(
        "/api/v1/tasks",
        json={"title": "Sem estimativa", "parent_task_id": project["id"], "estimated_minutes": 0},
    ).json()

    with SessionLocal() as db:
        # 1 amostra apenas -> continua insufficient_data
        _add_focus_session(db, task_id=t1["id"], elapsed_minutes=45)
        # Sessões que NÃO devem entrar na calibração: tarefa sem estimativa, pausa, cancelada
        _add_focus_session(db, task_id=t_no_est["id"], elapsed_minutes=50)
        _add_focus_session(db, task_id=t2["id"], elapsed_minutes=15, phase=PomodoroPhase.SHORT_BREAK)
        _add_focus_session(db, task_id=t2["id"], elapsed_minutes=40, status=PomodoroSessionStatus.CANCELLED)

    one_sample = client.get("/api/v1/tasks/calibration").json()
    assert one_sample["sample_size"] == 1
    assert one_sample["status"] == "insufficient_data"
    assert one_sample["ratio"] is None
    assert one_sample["total_estimated_minutes"] == 30
    assert one_sample["total_actual_minutes"] == 45

    # 2ª amostra concluída -> 90 min reais / 60 min estimados = 1.5 (underestimating)
    with SessionLocal() as db:
        _add_focus_session(db, task_id=t2["id"], elapsed_minutes=45)

    under = client.get("/api/v1/tasks/calibration").json()
    assert under["sample_size"] == 2
    assert under["total_estimated_minutes"] == 60
    assert under["total_actual_minutes"] == 90
    assert under["ratio"] == 1.5
    assert under["status"] == "underestimating"
    assert len(under["examples"]) == 2

    # Também é exposto no resumo do dia
    summary = client.get("/api/v1/tasks/summary/day")
    assert summary.status_code == 200
    assert summary.json()["calibration"]["ratio"] == 1.5
    assert summary.json()["calibration"]["status"] == "underestimating"


def test_estimate_calibration_overestimating_and_accurate(client):
    project = client.post("/api/v1/projects", json={"title": "Dev"}).json()
    t1 = client.post(
        "/api/v1/tasks",
        json={"title": "Tarefa A", "parent_task_id": project["id"], "estimated_minutes": 60},
    ).json()
    t2 = client.post(
        "/api/v1/tasks",
        json={"title": "Tarefa B", "parent_task_id": project["id"], "estimated_minutes": 60},
    ).json()

    with SessionLocal() as db:
        # 40 + 40 = 80 real / 120 estimado = 0.67 -> overestimating
        _add_focus_session(db, task_id=t1["id"], elapsed_minutes=40)
        _add_focus_session(db, task_id=t2["id"], elapsed_minutes=40)

    over = client.get("/api/v1/tasks/calibration").json()
    assert over["status"] == "overestimating"
    assert over["ratio"] == 0.67

    # Adiciona mais 40 min -> 120 real / 120 estimado = 1.0 -> accurate
    with SessionLocal() as db:
        _add_focus_session(db, task_id=t2["id"], elapsed_minutes=40)

    accurate = client.get("/api/v1/tasks/calibration").json()
    assert accurate["status"] == "accurate"
    assert accurate["ratio"] == 1.0


def test_consistency_heatmap_counts_streak_and_window(client):
    reference_now = datetime(2026, 6, 15, 15, 0, tzinfo=timezone.utc)

    with SessionLocal() as db:
        # Projeto concluído NÃO entra na contagem de tarefas concluídas
        done_project = Task(
            title="Projeto Concluído",
            is_project=True,
            is_reminder=False,
            status=TaskStatus.DONE,
            completed_at=reference_now,
        )
        db.add(done_project)

        # 3 dias consecutivos de atividade (dias 13, 14 e 15 de junho)
        for day_offset, task_count in [(2, 1), (1, 2), (0, 3)]:
            when = reference_now - timedelta(days=day_offset)
            for idx in range(task_count):
                db.add(
                    Task(
                        title=f"Entrega {day_offset}-{idx}",
                        is_project=False,
                        is_reminder=True,
                        due_at=when,
                        status=TaskStatus.DONE,
                        priority=TaskPriority.MEDIUM,
                        completed_at=when,
                    )
                )

        # Tarefa antiga fora da janela de 90 dias (deve ser ignorada)
        db.add(
            Task(
                title="Muito antiga",
                is_project=False,
                is_reminder=True,
                due_at=reference_now - timedelta(days=120),
                status=TaskStatus.DONE,
                completed_at=reference_now - timedelta(days=120),
            )
        )
        db.commit()

        # Sessão de foco de 50 min no dia 15 (soma ao score do último dia)
        _add_focus_session(db, task_id=None, elapsed_minutes=50, completed_at=reference_now)

        heatmap = build_consistency_heatmap(db, days=90, now=reference_now)

    assert heatmap["days"] == 90
    assert len(heatmap["points"]) == 90
    assert heatmap["active_days"] == 3
    assert heatmap["total_completed"] == 6
    assert heatmap["total_focused_minutes"] == 50
    assert heatmap["longest_streak"] == 3
    assert heatmap["points"][-1]["completed_tasks"] == 3
    assert heatmap["points"][-1]["focused_minutes"] == 50
    assert heatmap["points"][-1]["level"] == 4
    assert all(0 <= p["level"] <= 4 for p in heatmap["points"])

    # Endpoint do resumo do dia inclui o heatmap com 90 pontos
    summary = client.get("/api/v1/tasks/summary/day")
    assert summary.status_code == 200
    assert len(summary.json()["heatmap"]["points"]) == 90


def test_project_templates_manual_crud_and_instantiation(client):
    # Template vazio -> 422
    empty_resp = client.post(
        "/api/v1/projects/templates",
        json={"name": "Vazio", "directories": [], "tasks": []},
    )
    assert empty_resp.status_code == 422

    # Criação manual completa
    created = client.post(
        "/api/v1/projects/templates",
        json={
            "name": "Publicar versão",
            "description": "Checklist de release",
            "project_color": "#0EA5E9",
            "directories": [
                {
                    "name": "Qualidade",
                    "tasks": [
                        {
                            "title": "Rodar testes",
                            "priority": "alta",
                            "estimated_minutes": 25,
                            "subtasks": ["pytest", "npm run build"],
                        }
                    ],
                }
            ],
            "tasks": [
                {"title": "Atualizar changelog", "priority": "média", "estimated_minutes": 15},
            ],
        },
    )
    assert created.status_code == 201
    tpl = created.json()
    assert tpl["name"] == "Publicar versão"
    assert tpl["total_tasks"] == 2
    assert len(tpl["directories"]) == 1
    assert len(tpl["tasks"]) == 1

    # Duplicado (case-insensitive) -> 409
    dup = client.post(
        "/api/v1/projects/templates",
        json={"name": "publicar versão", "tasks": [{"title": "Algo"}]},
    )
    assert dup.status_code == 409

    # Listagem
    listed = client.get("/api/v1/projects/templates")
    assert listed.status_code == 200
    assert len(listed.json()) == 1
    assert listed.json()[0]["id"] == tpl["id"]

    # Instanciação com título personalizado
    inst = client.post(
        f"/api/v1/projects/templates/{tpl['id']}/instantiate",
        json={"title": "Release v2.0"},
    )
    assert inst.status_code == 201
    proj = inst.json()
    assert proj["title"] == "Release v2.0"
    assert proj["project_color"] == "#0EA5E9"
    assert proj["due_at"] is None
    assert len(proj["directories"]) == 1
    assert proj["directories"][0]["name"] == "Qualidade"
    dir_tasks = proj["directories"][0]["tasks"]
    assert len(dir_tasks) == 1
    assert dir_tasks[0]["title"] == "Rodar testes"
    assert dir_tasks[0]["status"] == "A fazer"
    assert dir_tasks[0]["due_at"] is None
    assert dir_tasks[0]["estimated_minutes"] == 25
    assert [s["title"] for s in dir_tasks[0]["subtasks"]] == ["pytest", "npm run build"]
    assert all(not s["completed"] for s in dir_tasks[0]["subtasks"])
    assert len(proj["tasks"]) == 1
    assert proj["tasks"][0]["title"] == "Atualizar changelog"

    # Instanciar inexistente -> 404
    assert client.post("/api/v1/projects/templates/99999/instantiate", json={}).status_code == 404

    # Exclusão -> 204 e depois 404
    deleted = client.delete(f"/api/v1/projects/templates/{tpl['id']}")
    assert deleted.status_code == 204
    assert client.delete(f"/api/v1/projects/templates/{tpl['id']}").status_code == 404


def test_project_template_from_existing_project_resets_status_and_due_dates(client):
    # Cria projeto real com diretório, tarefa concluída com prazo e subtarefa marcada
    project = client.post(
        "/api/v1/projects",
        json={"title": "Viagem SP", "description": "Modelo base", "project_color": "#10B981"},
    ).json()
    project_with_dir = client.post(
        f"/api/v1/projects/{project['id']}/directories",
        json={"name": "Mala"},
    ).json()
    directory_id = project_with_dir["directories"][0]["id"]
    task_in_dir = client.post(
        "/api/v1/tasks",
        json={
            "title": "Separar documentos",
            "directory_id": directory_id,
            "priority": "alta",
            "estimated_minutes": 20,
            "due_at": "2026-12-20T12:00:00Z",
        },
    ).json()
    # Adiciona subtarefas (uma já marcada) e conclui a tarefa no projeto original
    patched = client.patch(
        f"/api/v1/tasks/{task_in_dir['id']}",
        json={
            "status": "Concluído",
            "subtasks": [
                {"title": "RG", "completed": True},
                {"title": "Cartão", "completed": False},
            ],
        },
    )
    assert patched.status_code == 200

    # Projeto inexistente -> 404
    missing = client.post(
        "/api/v1/projects/templates",
        json={"name": "Inexistente", "source_project_id": 99999},
    )
    assert missing.status_code == 404

    # Salva template a partir do projeto existente
    saved = client.post(
        "/api/v1/projects/templates",
        json={"name": "Checklist de viagem", "source_project_id": project["id"]},
    )
    assert saved.status_code == 201
    tpl = saved.json()
    assert tpl["project_color"] == "#10B981"
    assert tpl["description"] == "Modelo base"
    assert tpl["total_tasks"] == 1

    # Instancia o template: novo projeto deve nascer limpo (A fazer, sem prazo, subtarefas desmarcadas)
    clone_resp = client.post(
        f"/api/v1/projects/templates/{tpl['id']}/instantiate",
        json={"title": "Viagem RJ"},
    )
    assert clone_resp.status_code == 201
    clone = clone_resp.json()
    assert clone["title"] == "Viagem RJ"
    assert clone["status"] == "A fazer"
    assert len(clone["directories"]) == 1
    cloned_task = clone["directories"][0]["tasks"][0]
    assert cloned_task["title"] == "Separar documentos"
    assert cloned_task["status"] == "A fazer"
    assert cloned_task["due_at"] is None
    assert cloned_task["estimated_minutes"] == 20
    assert [s["title"] for s in cloned_task["subtasks"]] == ["RG", "Cartão"]
    assert all(not s["completed"] for s in cloned_task["subtasks"])
