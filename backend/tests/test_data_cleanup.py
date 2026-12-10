from datetime import date, datetime, timezone
import sqlite3

from fastapi.testclient import TestClient

import backend.app.api.v1.maintenance as maintenance_api
import backend.app.main as main_module
from backend.app.core.config import settings
from backend.app.db.session import Base, SessionLocal, engine
from backend.app.models.models import (
    Category,
    IntegrationConfig,
    PomodoroPhase,
    PomodoroSession,
    PomodoroSessionStatus,
    PomodoroSettings,
    ProjectDirectory,
    ProjectTemplate,
    RecurrenceRule,
    Subtask,
    Task,
    TaskOccurrence,
    TaskPriority,
    TaskStatus,
    TelegramNotificationLog,
    TimeBlock,
)
from backend.tests.conftest import PASSWORD
from scripts.clear_data import run_cli

Base.metadata.create_all(bind=engine)


def _reset_tables() -> None:
    maintenance_api._rate_buckets.clear()
    with SessionLocal() as db:
        for model in (
            PomodoroSession,
            PomodoroSettings,
            TimeBlock,
            TaskOccurrence,
            RecurrenceRule,
            Subtask,
            ProjectDirectory,
            Task,
            Category,
            IntegrationConfig,
            TelegramNotificationLog,
            ProjectTemplate,
        ):
            db.query(model).delete(synchronize_session=False)
        db.commit()


def _seed_sample_data() -> dict[str, int]:
    now = datetime(2026, 12, 10, 12, 0, tzinfo=timezone.utc)
    with SessionLocal() as db:
        category = Category(name="Pessoal", color="#2563eb")
        db.add(category)
        db.flush()

        project = Task(
            title="Projeto Cortex",
            is_project=True,
            is_reminder=False,
            project_color="#6366f1",
            status=TaskStatus.IN_PROGRESS,
        )
        db.add(project)
        db.flush()

        directory = ProjectDirectory(project_id=project.id, name="Backend")
        db.add(directory)
        db.flush()

        project_task = Task(
            title="Implementar limpeza",
            is_project=False,
            is_reminder=False,
            parent_task_id=project.id,
            directory_id=directory.id,
            priority=TaskPriority.HIGH,
            status=TaskStatus.IN_PROGRESS,
        )
        reminder = Task(
            title="Pagar internet",
            is_project=False,
            is_reminder=True,
            category_id=category.id,
            due_at=now,
            status=TaskStatus.TODO,
        )
        db.add_all([project_task, reminder])
        db.flush()

        subtask = Subtask(task_id=project_task.id, title="Escrever testes", completed=False)
        rule = RecurrenceRule(
            task_id=reminder.id,
            kind="monthly",
            interval=1,
            start_date=date(2026, 12, 10),
        )
        db.add_all([subtask, rule])
        db.flush()

        occurrence = TaskOccurrence(
            rule_id=rule.id,
            occurrence_date=date(2026, 12, 10),
            completed=False,
        )
        linked_block = TimeBlock(
            block_date=date(2026, 12, 10),
            start_minute=540,
            end_minute=600,
            task_id=project_task.id,
        )
        free_block = TimeBlock(
            block_date=date(2026, 12, 10),
            start_minute=660,
            end_minute=720,
            title="Bloco livre",
        )
        db.add_all([occurrence, linked_block, free_block])
        db.flush()

        pomo_settings = PomodoroSettings(focus_minutes=30, short_break_minutes=5, long_break_minutes=15)
        pomo_session = PomodoroSession(
            task_id=project_task.id,
            task_title_snapshot=project_task.title,
            project_id=project.id,
            project_title_snapshot=project.title,
            time_block_id=linked_block.id,
            time_block_title_snapshot=project_task.title,
            phase=PomodoroPhase.FOCUS,
            status=PomodoroSessionStatus.COMPLETED,
            planned_seconds=1800,
            elapsed_seconds=1800,
        )
        integration = IntegrationConfig(
            key="ai_openai",
            is_enabled=True,
            config_json='{"model": "gpt-4.1-mini"}',
        )
        template = ProjectTemplate(
            name="Sprint padrão",
            description="Template de teste",
            project_color="#4f46e5",
            structure_json="{}",
        )
        morning_log = TelegramNotificationLog(
            dedup_key="morning:2026-12-10",
            kind="morning_summary",
            sent_at=now,
        )
        block_log = TelegramNotificationLog(
            dedup_key=f"block:{linked_block.id}:2026-12-10:540",
            kind="time_block_alert",
            sent_at=now,
        )
        reminder_log = TelegramNotificationLog(
            dedup_key=f"reminder:{reminder.id}:2026-12-10",
            kind="reminder_alert",
            sent_at=now,
        )
        db.add_all([pomo_settings, pomo_session, integration, template, morning_log, block_log, reminder_log])
        db.commit()

        return {
            "project_id": project.id,
            "reminder_id": reminder.id,
            "task_id": project_task.id,
            "category_id": category.id,
            "pomo_session_id": pomo_session.id,
        }


def _auth_client() -> TestClient:
    client = TestClient(main_module.app)
    response = client.post("/api/v1/auth/login", json={"password": PASSWORD})
    assert response.status_code == 200
    return client


def test_maintenance_endpoints_require_authentication():
    _reset_tables()
    client = TestClient(main_module.app)

    assert client.get("/api/v1/maintenance/data-summary").status_code == 401
    assert (
        client.post(
            "/api/v1/maintenance/clear-data",
            json={"current_password": PASSWORD, "confirm_phrase": "LIMPAR"},
        ).status_code
        == 401
    )


def test_data_summary_and_validation_guards():
    _reset_tables()
    _seed_sample_data()
    client = _auth_client()

    summary_res = client.get("/api/v1/maintenance/data-summary")
    assert summary_res.status_code == 200
    body = summary_res.json()
    assert body["confirm_phrase"] == "LIMPAR"
    assert body["counts"] == {
        "reminders": 1,
        "tasks": 1,
        "projects": 1,
        "directories": 1,
        "subtasks": 1,
        "recurrence_rules": 1,
        "task_occurrences": 1,
        "time_blocks": 2,
        "categories": 1,
        "pomodoro_sessions": 1,
    }

    # Senha errada -> 403
    wrong_pw = client.post(
        "/api/v1/maintenance/clear-data",
        json={"current_password": "senha-errada", "confirm_phrase": "LIMPAR"},
    )
    assert wrong_pw.status_code == 403

    # Frase errada -> 400
    wrong_phrase = client.post(
        "/api/v1/maintenance/clear-data",
        json={"current_password": PASSWORD, "confirm_phrase": "APAGAR"},
    )
    assert wrong_phrase.status_code == 400

    # Nenhum escopo marcado -> 400
    no_scope = client.post(
        "/api/v1/maintenance/clear-data",
        json={
            "current_password": PASSWORD,
            "confirm_phrase": "LIMPAR",
            "reminders": False,
            "tasks": False,
            "time_blocks": False,
            "projects": False,
            "categories": False,
            "pomodoro_sessions": False,
        },
    )
    assert no_scope.status_code == 400

    # Nada foi apagado
    assert client.get("/api/v1/maintenance/data-summary").json()["counts"]["reminders"] == 1


def test_clear_default_scope_keeps_projects_categories_and_configs():
    _reset_tables()
    ids = _seed_sample_data()
    client = _auth_client()

    res = client.post(
        "/api/v1/maintenance/clear-data",
        json={
            "current_password": PASSWORD,
            "confirm_phrase": "limpar",
            "reminders": True,
            "tasks": True,
            "time_blocks": True,
            "projects": False,
            "categories": False,
            "pomodoro_sessions": False,
        },
    )
    assert res.status_code == 200
    payload = res.json()
    assert payload["deleted"] == {
        "reminders": 1,
        "tasks": 1,
        "projects": 0,
        "directories": 0,
        "subtasks": 1,
        "recurrence_rules": 1,
        "task_occurrences": 1,
        "time_blocks": 2,
        "categories": 0,
        "pomodoro_sessions": 0,
    }
    assert payload["remaining"] == {
        "reminders": 0,
        "tasks": 0,
        "projects": 1,
        "directories": 1,
        "subtasks": 0,
        "recurrence_rules": 0,
        "task_occurrences": 0,
        "time_blocks": 0,
        "categories": 1,
        "pomodoro_sessions": 1,
    }

    with SessionLocal() as db:
        assert db.query(IntegrationConfig).count() == 1
        assert db.query(PomodoroSettings).count() == 1
        assert db.query(ProjectTemplate).count() == 1

        session = db.get(PomodoroSession, ids["pomo_session_id"])
        assert session is not None
        assert session.task_id is None
        assert session.time_block_id is None
        assert session.project_id == ids["project_id"]

        # Log do resumo matinal preservado; logs de alertas de bloco/lembrete limpos
        remaining_log_kinds = {row.kind for row in db.query(TelegramNotificationLog).all()}
        assert remaining_log_kinds == {"morning_summary"}


def test_clear_projects_forces_linked_tasks_deletion_and_preserves_integrations():
    _reset_tables()
    _seed_sample_data()
    client = _auth_client()

    res = client.post(
        "/api/v1/maintenance/clear-data",
        json={
            "current_password": PASSWORD,
            "confirm_phrase": "LIMPAR",
            "reminders": True,
            "tasks": False,  # Deve ser forçado para True porque projects=True
            "time_blocks": True,
            "projects": True,
            "categories": True,
            "pomodoro_sessions": True,
        },
    )
    assert res.status_code == 200
    data = res.json()
    assert data["deleted"]["projects"] == 1
    assert data["deleted"]["directories"] == 1
    assert data["deleted"]["tasks"] == 1
    assert data["deleted"]["categories"] == 1
    assert data["deleted"]["pomodoro_sessions"] == 1
    assert all(value == 0 for value in data["remaining"].values())

    with SessionLocal() as db:
        assert db.query(IntegrationConfig).count() == 1
        assert db.query(PomodoroSettings).count() == 1
        assert db.query(ProjectTemplate).count() == 1


def test_clear_only_categories_unlinks_remaining_reminders():
    _reset_tables()
    ids = _seed_sample_data()
    client = _auth_client()

    res = client.post(
        "/api/v1/maintenance/clear-data",
        json={
            "current_password": PASSWORD,
            "confirm_phrase": "LIMPAR",
            "reminders": False,
            "tasks": False,
            "time_blocks": False,
            "projects": False,
            "categories": True,
            "pomodoro_sessions": False,
        },
    )
    assert res.status_code == 200
    assert res.json()["deleted"]["categories"] == 1
    assert res.json()["remaining"]["reminders"] == 1

    with SessionLocal() as db:
        reminder = db.get(Task, ids["reminder_id"])
        assert reminder is not None
        assert reminder.category_id is None


def test_cli_script_dry_run_cancel_and_backup_before_clear(tmp_path):
    _reset_tables()
    _seed_sample_data()

    # --dry-run não altera nada
    output_lines: list[str] = []
    exit_code = run_cli(
        ["--dry-run"],
        session_factory=SessionLocal,
        database_url=settings.database_url,
        output_fn=output_lines.append,
    )
    assert exit_code == 0
    assert any("--dry-run" in line for line in output_lines)
    with SessionLocal() as db:
        assert db.query(Task).count() == 3

    # Cancelamento interativo não altera nada
    cancel_lines: list[str] = []
    cancel_code = run_cli(
        [],
        session_factory=SessionLocal,
        database_url=settings.database_url,
        input_fn=lambda _: "nao",
        output_fn=cancel_lines.append,
    )
    assert cancel_code == 1
    with SessionLocal() as db:
        assert db.query(Task).count() == 3

    # Execução real com backup consistente automático + --all
    backup_dir = tmp_path / "backups"
    run_lines: list[str] = []
    run_code = run_cli(
        ["--all", "--yes", "--backup-dir", str(backup_dir)],
        session_factory=SessionLocal,
        database_url=settings.database_url,
        output_fn=run_lines.append,
    )
    assert run_code == 0

    backups = list(backup_dir.glob("cortex-before-clear-*.db"))
    assert len(backups) == 1

    # Confirma que o backup contém os dados íntegros de antes da limpeza
    backup_conn = sqlite3.connect(backups[0])
    try:
        tasks_in_backup = backup_conn.execute("SELECT COUNT(*) FROM tasks").fetchone()[0]
        blocks_in_backup = backup_conn.execute("SELECT COUNT(*) FROM time_blocks").fetchone()[0]
        assert tasks_in_backup == 3
        assert blocks_in_backup == 2
    finally:
        backup_conn.close()

    # Confirma que o banco ativo foi limpo preservando configurações
    with SessionLocal() as db:
        assert db.query(Task).count() == 0
        assert db.query(TimeBlock).count() == 0
        assert db.query(Category).count() == 0
        assert db.query(PomodoroSession).count() == 0
        assert db.query(IntegrationConfig).count() == 1
        assert db.query(PomodoroSettings).count() == 1
        assert db.query(ProjectTemplate).count() == 1
