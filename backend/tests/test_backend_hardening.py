from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

from fastapi.testclient import TestClient

from backend.app.core.config import settings
from backend.app.core.security import derive_session_secret, verify_password
from backend.app.db.session import Base, SessionLocal, engine
from backend.app.main import app
from backend.app.models.models import RecurrenceRule, Task, TaskOccurrence, TaskPriority, TaskStatus
from backend.app.services.task_scheduling import build_day_summary
from backend.tests.conftest import PASSWORD

Base.metadata.create_all(bind=engine)


def _auth_client() -> TestClient:
    client = TestClient(app)
    response = client.post("/api/v1/auth/login", json={"password": PASSWORD})
    assert response.status_code == 200
    return client


def test_auth_me_accepts_bearer_token():
    anonymous = TestClient(app)
    assert anonymous.get("/api/v1/auth/me").status_code == 401
    response = anonymous.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {PASSWORD}"})
    assert response.status_code == 200
    assert response.json() == {"authenticated": True}


def test_verify_password_handles_malformed_hash(monkeypatch):
    monkeypatch.setattr(settings, "auth_password_hash", "not-a-valid-argon2-hash")
    assert verify_password("qualquer-senha") is False


def test_derive_session_secret_avoids_raw_password_hash():
    raw_hash = "$argon2id$v=19$m=65536,t=3,p=4$fake$hash"
    derived = derive_session_secret("", raw_hash)
    assert derived != raw_hash
    assert len(derived) == 64
    assert derive_session_secret("explicit-secret", raw_hash) == "explicit-secret"


def test_frontend_fallback_blocks_api_root_and_path_traversal():
    client = TestClient(app)
    assert client.get("/api").status_code == 404
    assert client.get("/api/rota-inexistente").status_code == 404
    traversal = client.get("/../../backend/app/main.py")
    assert "FastAPI" not in traversal.text


def test_project_cannot_receive_due_date_on_patch():
    client = _auth_client()
    project = client.post("/api/v1/projects", json={"title": "Projeto Sem Prazo"}).json()
    try:
        response = client.patch(
            f"/api/v1/tasks/{project['id']}",
            json={"due_at": "2026-12-20T10:00:00"},
        )
        assert response.status_code == 422
    finally:
        client.delete(f"/api/v1/projects/{project['id']}")


def test_recurrence_rule_rejected_for_project_and_project_task():
    client = _auth_client()
    project = client.post("/api/v1/projects", json={"title": "Projeto Recorrencia"}).json()
    updated_project = client.post(
        f"/api/v1/projects/{project['id']}/tasks",
        json={"title": "Tarefa do projeto"},
    ).json()
    project_task_id = updated_project["tasks"][0]["id"]
    payload = {
        "kind": "daily",
        "interval": 1,
        "weekdays": [],
        "start_date": date.today().isoformat(),
    }
    try:
        assert client.post(f"/api/v1/recurrence/tasks/{project['id']}/rules", json=payload).status_code == 422
        assert client.post(f"/api/v1/recurrence/tasks/{project_task_id}/rules", json=payload).status_code == 422
    finally:
        client.delete(f"/api/v1/tasks/{project_task_id}")
        client.delete(f"/api/v1/projects/{project['id']}")


def test_whitespace_only_titles_are_rejected():
    client = _auth_client()
    assert client.post("/api/v1/tasks", json={"title": "   ", "is_reminder": True}).status_code == 422
    assert client.post("/api/v1/projects", json={"title": "   "}).status_code == 422


def test_deleting_recurring_reminder_cascades_rules_and_occurrences():
    client = _auth_client()
    today = date.today()
    reminder = client.post(
        "/api/v1/tasks",
        json={"title": "Lembrete cascata", "is_reminder": True, "due_at": f"{today.isoformat()}T09:00:00"},
    ).json()
    rule_resp = client.post(
        f"/api/v1/recurrence/tasks/{reminder['id']}/rules",
        json={"kind": "daily", "interval": 1, "weekdays": [], "start_date": today.isoformat()},
    )
    assert rule_resp.status_code == 200
    rule_id = rule_resp.json()["id"]

    assert client.delete(f"/api/v1/tasks/{reminder['id']}").status_code == 204

    db = SessionLocal()
    try:
        assert db.get(RecurrenceRule, rule_id) is None
        assert db.query(TaskOccurrence).filter(TaskOccurrence.rule_id == rule_id).count() == 0
    finally:
        db.close()


def test_day_summary_uses_local_timezone_and_excludes_projects():
    db = SessionLocal()
    try:
        tz = ZoneInfo(settings.tz)
        # 22:30 local em America/Belem (UTC-3) já seria o dia seguinte em UTC
        late_local = datetime(2026, 12, 6, 22, 30, tzinfo=tz)
        project = Task(
            title="Projeto Alta Prioridade",
            is_project=True,
            is_reminder=False,
            priority=TaskPriority.HIGH,
            status=TaskStatus.TODO,
        )
        reminder = Task(
            title="Lembrete noite",
            is_project=False,
            is_reminder=True,
            priority=TaskPriority.HIGH,
            due_at=datetime(2026, 12, 6, 20, 0, tzinfo=tz),
            estimated_minutes=30,
            status=TaskStatus.TODO,
        )
        db.add_all([project, reminder])
        db.flush()

        summary = build_day_summary(db, now=late_local)
        assert summary["today"] >= 1
        assert summary["estimated_minutes_today"] >= 30

        # Excluindo o lembrete, o projeto de alta prioridade não deve incrementar high_priority
        db.delete(reminder)
        db.flush()
        summary_without_reminder = build_day_summary(db, now=late_local)
        assert summary_without_reminder["high_priority"] == summary["high_priority"] - 1
    finally:
        db.rollback()
        db.close()


def test_edit_rule_updates_future_occurrences_atomically():
    client = _auth_client()
    today = date.today()
    reminder = client.post(
        "/api/v1/tasks",
        json={"title": "Lembrete editar regra", "is_reminder": True, "due_at": f"{today.isoformat()}T08:00:00"},
    ).json()
    try:
        rule_id = client.post(
            f"/api/v1/recurrence/tasks/{reminder['id']}/rules",
            json={"kind": "daily", "interval": 1, "weekdays": [], "start_date": today.isoformat()},
        ).json()["id"]

        patch_resp = client.patch(
            f"/api/v1/recurrence/rules/{rule_id}",
            json={
                "kind": "every_n_days",
                "interval": 3,
                "weekdays": [],
                "start_date": today.isoformat(),
                "end_date": (today + timedelta(days=9)).isoformat(),
            },
        )
        assert patch_resp.status_code == 200
        assert patch_resp.json()["kind"] == "every_n_days"

        db = SessionLocal()
        try:
            dates = [
                occ.occurrence_date
                for occ in db.query(TaskOccurrence)
                .filter(TaskOccurrence.rule_id == rule_id)
                .order_by(TaskOccurrence.occurrence_date)
                .all()
            ]
            assert dates == [today, today + timedelta(days=3), today + timedelta(days=6), today + timedelta(days=9)]
        finally:
            db.close()
    finally:
        client.delete(f"/api/v1/tasks/{reminder['id']}")


def test_day_summary_returns_last_7_days_categories_and_project_progress():
    client = _auth_client()
    today = date.today()
    project = client.post(
        "/api/v1/projects",
        json={"title": "Projeto Resumo", "project_color": "#0d9488"},
    ).json()
    updated = client.post(
        f"/api/v1/projects/{project['id']}/tasks",
        json={"title": "Tarefa 1"},
    ).json()
    task1_id = updated["tasks"][0]["id"]
    updated2 = client.post(
        f"/api/v1/projects/{project['id']}/tasks",
        json={"title": "Tarefa 2"},
    ).json()
    task2_id = [t["id"] for t in updated2["tasks"] if t["id"] != task1_id][0]
    reminder = client.post(
        "/api/v1/tasks",
        json={
            "title": "Lembrete Resumo",
            "is_reminder": True,
            "due_at": f"{today.isoformat()}T09:00:00",
            "category_name": "ResumoCat",
            "category_color": "#2563eb",
        },
    ).json()
    try:
        client.patch(f"/api/v1/tasks/{task1_id}", json={"status": "Concluído"})
        client.patch(f"/api/v1/tasks/{task2_id}", json={"status": "Em andamento"})

        resp = client.get("/api/v1/tasks/summary/day")
        assert resp.status_code == 200
        body = resp.json()
        assert len(body["last_7_days"]) == 7
        assert body["last_7_days"][-1]["label"] == "Hoje"
        assert body["completed_today"] >= 1
        assert body["in_progress"] >= 1
        assert body["due_today_open"] >= 1
        assert "estimated_minutes_remaining_today" in body
        assert body["weekly_rhythm"]["total_last_7_days"] >= 1
        assert body["weekly_rhythm"]["current_streak"] >= 1
        assert body["weekly_rhythm"]["best_day"] is not None
        assert "delta_vs_previous" in body["weekly_rhythm"]
        assert any(cat["name"] == "ResumoCat" and cat["count"] >= 1 for cat in body["by_category"])
        proj_entry = next(item for item in body["projects"] if item["id"] == project["id"])
        assert proj_entry["total_tasks"] == 2
        assert proj_entry["completed_tasks"] == 1
        assert proj_entry["in_progress_tasks"] == 1
        assert proj_entry["progress_percent"] == 50
    finally:
        client.delete(f"/api/v1/tasks/{reminder['id']}")
        client.delete(f"/api/v1/tasks/{task1_id}")
        client.delete(f"/api/v1/tasks/{task2_id}")
        client.delete(f"/api/v1/projects/{project['id']}")
