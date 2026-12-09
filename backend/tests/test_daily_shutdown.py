from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

from backend.app.db.session import Base, SessionLocal, engine
from backend.app.main import app
from backend.app.models.models import (
    EisenhowerQuadrant,
    PomodoroPhase,
    PomodoroSession,
    PomodoroSessionStatus,
    Task,
    TaskPriority,
    TaskStatus,
    TimeBlock,
)
from backend.app.services.daily_shutdown import build_daily_shutdown_preview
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


def test_shutdown_endpoints_require_authentication():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    with TestClient(app) as unauth_client:
        assert unauth_client.get("/api/v1/tasks/shutdown/preview").status_code == 401
        assert unauth_client.post("/api/v1/tasks/shutdown/blocks", json={"blocks": []}).status_code == 401


def test_shutdown_preview_collects_pending_inbox_and_non_overlapping_suggestions(client):
    # Referência fixa: 2026-07-10 18:00 UTC (15:00 em America/Belem)
    ref_now = datetime(2026, 7, 10, 18, 0, tzinfo=timezone.utc)
    yesterday = ref_now - timedelta(days=1)
    tomorrow = ref_now + timedelta(days=1)
    tomorrow_date = tomorrow.date()

    with SessionLocal() as db:
        project = Task(title="Cortex", is_project=True, is_reminder=False, project_color="#6366f1")
        db.add(project)
        db.flush()

        # Concluída hoje (entra em completed_today, não em pending)
        done_today = Task(
            title="Entregue hoje",
            is_project=False,
            is_reminder=True,
            due_at=ref_now,
            status=TaskStatus.DONE,
            completed_at=ref_now - timedelta(hours=1),
        )
        # Atrasada + sem quadrante (entra em pending como overdue e em inbox)
        overdue_task = Task(
            title="Pagar fatura atrasada",
            is_project=False,
            is_reminder=True,
            due_at=yesterday,
            priority=TaskPriority.MEDIUM,
            status=TaskStatus.TODO,
            eisenhower_quadrant=None,
        )
        # Para hoje em Q1
        q1_today = Task(
            title="Corrigir bug crítico",
            is_project=False,
            is_reminder=False,
            parent_task_id=project.id,
            due_at=ref_now,
            priority=TaskPriority.HIGH,
            status=TaskStatus.IN_PROGRESS,
            eisenhower_quadrant=EisenhowerQuadrant.Q1,
            estimated_minutes=60,
        )
        # Em andamento sem prazo em Q2
        q2_wip = Task(
            title="Refatorar módulo",
            is_project=False,
            is_reminder=False,
            parent_task_id=project.id,
            due_at=None,
            priority=TaskPriority.MEDIUM,
            status=TaskStatus.IN_PROGRESS,
            eisenhower_quadrant=EisenhowerQuadrant.Q2,
            estimated_minutes=45,
        )
        # Lembrete com hora marcada amanhã às 10:30 local (13:30 UTC em America/Belem)
        tomorrow_reminder = Task(
            title="Dentista",
            is_project=False,
            is_reminder=True,
            due_at=datetime(tomorrow_date.year, tomorrow_date.month, tomorrow_date.day, 13, 30, tzinfo=timezone.utc),
            status=TaskStatus.TODO,
            eisenhower_quadrant=EisenhowerQuadrant.Q2,
            estimated_minutes=30,
        )
        # Tarefa que já possui bloco amanhã (não deve ser sugerida novamente)
        already_blocked = Task(
            title="Já reservada",
            is_project=False,
            is_reminder=False,
            parent_task_id=project.id,
            status=TaskStatus.TODO,
            eisenhower_quadrant=EisenhowerQuadrant.Q1,
            estimated_minutes=60,
        )
        db.add_all([done_today, overdue_task, q1_today, q2_wip, tomorrow_reminder, already_blocked])
        db.flush()

        # Bloco existente amanhã 09:00-10:00 (540..600)
        db.add(
            TimeBlock(
                block_date=tomorrow_date,
                start_minute=540,
                end_minute=600,
                task_id=already_blocked.id,
                title=already_blocked.title,
            )
        )
        # Sessão de foco de 25 min concluída hoje
        db.add(
            PomodoroSession(
                phase=PomodoroPhase.FOCUS,
                status=PomodoroSessionStatus.COMPLETED,
                planned_seconds=1500,
                elapsed_seconds=1500,
                cycle_index=1,
                task_id=q1_today.id,
                started_at=ref_now - timedelta(minutes=30),
                completed_at=ref_now - timedelta(minutes=5),
            )
        )
        db.commit()

        preview = build_daily_shutdown_preview(db, now=ref_now)

    assert preview["completed_today"] == 1
    assert preview["focused_minutes_today"] == 25
    assert preview["completed_cycles_today"] == 1
    assert preview["existing_tomorrow_blocks_count"] == 1

    # Passo 1: atrasada -> hoje -> em andamento
    pending_titles = [item["title"] for item in preview["pending_today"]]
    assert pending_titles == ["Pagar fatura atrasada", "Corrigir bug crítico", "Refatorar módulo"]
    assert [item["reason"] for item in preview["pending_today"]] == ["overdue", "due_today", "in_progress"]

    # Passo 2: somente a tarefa sem quadrante entra na inbox
    assert [item["title"] for item in preview["inbox_items"]] == ["Pagar fatura atrasada"]

    # Passo 3: não duplica "Já reservada" e não conflita com 09:00-10:00 nem com 10:30-11:00
    suggested = preview["suggested_blocks"]
    suggested_titles = [item["title"] for item in suggested]
    assert "Já reservada" not in suggested_titles
    assert suggested_titles[0] == "Corrigir bug crítico"

    occupied = [(540, 600), (630, 660)]
    for item in suggested:
        for occ_start, occ_end in occupied:
            assert not (item["start_minute"] < occ_end and occ_start < item["end_minute"])
        occupied.append((item["start_minute"], item["end_minute"]))


def test_shutdown_preview_uses_estimate_calibration_when_available(client):
    project = client.post("/api/v1/projects", json={"title": "Estudos"}).json()
    t1 = client.post(
        "/api/v1/tasks",
        json={"title": "Tarefa Calib 1", "parent_task_id": project["id"], "estimated_minutes": 30, "eisenhower_quadrant": "Q1"},
    ).json()
    t2 = client.post(
        "/api/v1/tasks",
        json={"title": "Tarefa Calib 2", "parent_task_id": project["id"], "estimated_minutes": 30, "eisenhower_quadrant": "Q2"},
    ).json()

    # 2 amostras com real = 60 min / estimado = 30 min -> fator 2.0x
    now_utc = datetime.now(timezone.utc)
    with SessionLocal() as db:
        for tid in (t1["id"], t2["id"]):
            db.add(
                PomodoroSession(
                    phase=PomodoroPhase.FOCUS,
                    status=PomodoroSessionStatus.COMPLETED,
                    planned_seconds=3600,
                    elapsed_seconds=3600,
                    cycle_index=1,
                    task_id=tid,
                    started_at=now_utc - timedelta(hours=2),
                    completed_at=now_utc - timedelta(hours=1),
                )
            )
        db.commit()

    resp = client.get("/api/v1/tasks/shutdown/preview")
    assert resp.status_code == 200
    data = resp.json()
    assert data["calibration_ratio"] == 2.0
    assert len(data["suggested_blocks"]) == 2
    assert data["suggested_blocks"][0]["calibrated"] is True
    assert data["suggested_blocks"][0]["duration_minutes"] == 60


def test_apply_shutdown_blocks_creates_batch_and_validates(client):
    project = client.post("/api/v1/projects", json={"title": "Produto"}).json()
    task = client.post(
        "/api/v1/tasks",
        json={"title": "Escrever especificação", "parent_task_id": project["id"], "eisenhower_quadrant": "Q1"},
    ).json()

    # Rejeita duração menor que 15 minutos
    invalid = client.post(
        "/api/v1/tasks/shutdown/blocks",
        json={
            "block_date": "2026-08-10",
            "blocks": [{"task_id": task["id"], "title": task["title"], "start_minute": 540, "end_minute": 550}],
        },
    )
    assert invalid.status_code == 422

    # Rejeita vincular um projeto diretamente
    invalid_project = client.post(
        "/api/v1/tasks/shutdown/blocks",
        json={
            "block_date": "2026-08-10",
            "blocks": [{"task_id": project["id"], "title": "Projeto", "start_minute": 540, "end_minute": 600}],
        },
    )
    assert invalid_project.status_code == 422

    # Rejeita dois blocos no mesmo horário ou sobrepostos no mesmo envio
    overlapping_batch = client.post(
        "/api/v1/tasks/shutdown/blocks",
        json={
            "block_date": "2026-08-10",
            "blocks": [
                {"task_id": task["id"], "title": task["title"], "start_minute": 540, "end_minute": 600},
                {"task_id": None, "title": "Outra tarefa", "start_minute": 570, "end_minute": 630},
            ],
        },
    )
    assert overlapping_batch.status_code == 422
    assert "sobrepostos" in overlapping_batch.json()["detail"].lower()

    # Criação em lote válida (horários sem sobreposição)
    created = client.post(
        "/api/v1/tasks/shutdown/blocks",
        json={
            "block_date": "2026-08-10",
            "blocks": [
                {"task_id": task["id"], "title": task["title"], "start_minute": 540, "end_minute": 600},
                {"task_id": None, "title": "Revisar e-mails", "start_minute": 600, "end_minute": 660},
            ],
        },
    )
    assert created.status_code == 201
    blocks = created.json()
    assert len(blocks) == 2
    assert blocks[0]["task_id"] == task["id"]
    assert blocks[0]["duration_minutes"] == 60
    assert blocks[1]["title"] == "Revisar e-mails"

    # Rejeita novo envio que conflita com bloco já salvo nessa data
    conflict_existing = client.post(
        "/api/v1/tasks/shutdown/blocks",
        json={
            "block_date": "2026-08-10",
            "blocks": [
                {"task_id": None, "title": "Conflitante", "start_minute": 540, "end_minute": 570},
            ],
        },
    )
    assert conflict_existing.status_code == 422
    assert "conflita" in conflict_existing.json()["detail"].lower()

    # Confirma que apenas os 2 blocos válidos existem na data
    listed = client.get("/api/v1/time-blocks?date=2026-08-10")
    assert listed.status_code == 200
    assert len(listed.json()) == 2
