from datetime import date

import pytest
from fastapi.testclient import TestClient

from backend.app.db.session import Base, SessionLocal, engine
from backend.app.main import app
from backend.app.models.models import RoutineAppliedDay, RoutineBlock, RoutineDayNote
from backend.app.services.data_cleanup import DataCleanupScope, clear_cortex_data
from backend.app.services.routine import apply_routine_horizon
from backend.tests.conftest import PASSWORD


@pytest.fixture
def client():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    with TestClient(app) as test_client:
        response = test_client.post("/api/v1/auth/login", json={"password": PASSWORD})
        assert response.status_code == 200
        yield test_client


def test_routine_endpoints_require_authentication():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    with TestClient(app) as unauth_client:
        assert unauth_client.get("/api/v1/routine").status_code == 401
        assert unauth_client.post("/api/v1/routine/apply", json={}).status_code == 401


def test_routine_crud_day_notes_and_validation(client):
    overview = client.get("/api/v1/routine")
    assert overview.status_code == 200
    assert overview.json()["blocks"] == []
    assert len(overview.json()["day_notes"]) == 7

    # 10-minute pause block is allowed
    created = client.post(
        "/api/v1/routine/blocks",
        json={
            "title": "Pausa",
            "weekdays": [5, 1, 2, 3, 4, 1],
            "start_minute": 675,
            "end_minute": 685,
            "color": "#14b8a6",
            "notes": "Alongar e beber água",
        },
    )
    assert created.status_code == 201
    block = created.json()
    assert block["weekdays"] == [1, 2, 3, 4, 5]
    assert block["duration_minutes"] == 10
    assert block["color"] == "#14B8A6"
    assert block["is_active"] is True

    # Rejects duration shorter than 10 minutes
    too_short = client.post(
        "/api/v1/routine/blocks",
        json={
            "title": "Micro pausa",
            "weekdays": [1],
            "start_minute": 675,
            "end_minute": 680,
        },
    )
    assert too_short.status_code == 422

    # Rejects invalid weekday and invalid hex color
    bad_day = client.post(
        "/api/v1/routine/blocks",
        json={"title": "Teste", "weekdays": [0, 8], "start_minute": 540, "end_minute": 600},
    )
    assert bad_day.status_code == 422

    bad_color = client.post(
        "/api/v1/routine/blocks",
        json={"title": "Teste", "weekdays": [1], "start_minute": 540, "end_minute": 600, "color": "blue"},
    )
    assert bad_color.status_code == 422

    # Update block
    updated = client.patch(
        f"/api/v1/routine/blocks/{block['id']}",
        json={"title": "Pausa rápida", "end_minute": 690, "is_active": False},
    )
    assert updated.status_code == 200
    assert updated.json()["title"] == "Pausa rápida"
    assert updated.json()["duration_minutes"] == 15
    assert updated.json()["is_active"] is False

    # Upsert and clear Sunday day note
    sunday_note = client.put(
        "/api/v1/routine/day-notes/7",
        json={"note": "Dia livre para descanso, jogos, filmes e passeios."},
    )
    assert sunday_note.status_code == 200
    assert sunday_note.json()["note"] == "Dia livre para descanso, jogos, filmes e passeios."

    cleared_note = client.put("/api/v1/routine/day-notes/7", json={"note": "   "})
    assert cleared_note.status_code == 200
    assert cleared_note.json()["note"] is None

    # Delete block
    deleted = client.delete(f"/api/v1/routine/blocks/{block['id']}")
    assert deleted.status_code == 204
    assert client.get("/api/v1/routine").json()["blocks"] == []


def test_routine_apply_idempotency_respects_manual_deletions_and_sync_future(client):
    # 2026-12-14 is Monday (isoweekday=1), 2026-12-19 is Saturday (6), 2026-12-20 is Sunday (7)
    b1 = client.post(
        "/api/v1/routine/blocks",
        json={
            "title": "Projetos pessoais",
            "weekdays": [1, 2, 3, 4, 5],
            "start_minute": 585,
            "end_minute": 675,
            "color": "#6366F1",
        },
    ).json()
    b2 = client.post(
        "/api/v1/routine/blocks",
        json={
            "title": "Organização semanal",
            "weekdays": [7],
            "start_minute": 1200,
            "end_minute": 1230,
            "color": "#F59E0B",
        },
    ).json()

    # Apply for a full week (Mon 14 -> Sun 20): 5 weekday blocks + 1 Sunday block = 6 blocks
    first = client.post(
        "/api/v1/routine/apply",
        json={"target_date": "2026-12-14", "horizon_days": 6, "force": False},
    )
    assert first.status_code == 200
    assert first.json() == {"applied_dates": 6, "created_blocks": 6}

    monday_blocks = client.get("/api/v1/time-blocks?date=2026-12-14").json()
    assert len(monday_blocks) == 1
    assert monday_blocks[0]["routine_block_id"] == b1["id"]
    assert monday_blocks[0]["routine_color"] == "#6366F1"

    # Saturday has no active blocks, so it stays empty
    assert client.get("/api/v1/time-blocks?date=2026-12-19").json() == []
    sunday_blocks = client.get("/api/v1/time-blocks?date=2026-12-20").json()
    assert len(sunday_blocks) == 1
    assert sunday_blocks[0]["routine_block_id"] == b2["id"]

    # User manually deletes Monday's routine block
    assert client.delete(f"/api/v1/time-blocks/{monday_blocks[0]['id']}").status_code == 204

    # Automatic non-forced re-apply must NOT resurrect Monday's deleted block
    second = client.post(
        "/api/v1/routine/apply",
        json={"target_date": "2026-12-14", "horizon_days": 6, "force": False},
    )
    assert second.status_code == 200
    assert second.json() == {"applied_dates": 0, "created_blocks": 0}
    assert client.get("/api/v1/time-blocks?date=2026-12-14").json() == []

    # Explicit forced apply on Monday restores the missing block without duplicating others
    restored = client.post(
        "/api/v1/routine/apply",
        json={"target_date": "2026-12-14", "horizon_days": 0, "force": True},
    )
    assert restored.status_code == 200
    assert restored.json() == {"applied_dates": 1, "created_blocks": 1}

    # Edit routine block b1 and sync future from Wednesday 2026-12-16 onward
    client.patch(
        f"/api/v1/routine/blocks/{b1['id']}",
        json={"title": "Projetos pessoais (foco)", "start_minute": 600, "end_minute": 690},
    )
    synced = client.post(
        "/api/v1/routine/sync-future",
        json={"from_date": "2026-12-16", "horizon_days": 4},
    )
    assert synced.status_code == 200
    assert synced.json()["updated_blocks"] == 3  # Wed, Thu, Fri
    assert synced.json()["removed_blocks"] == 0

    # Past date (Monday) preserved original title/time; future date (Wednesday) updated
    assert client.get("/api/v1/time-blocks?date=2026-12-14").json()[0]["display_title"] == "Projetos pessoais"
    wed_block = client.get("/api/v1/time-blocks?date=2026-12-16").json()[0]
    assert wed_block["display_title"] == "Projetos pessoais (foco)"
    assert wed_block["start_minute"] == 600


def test_data_cleanup_preserves_routine_templates_and_resets_applied_days(client):
    client.post(
        "/api/v1/routine/blocks",
        json={
            "title": "Academia",
            "weekdays": [1, 2, 3, 4, 5],
            "start_minute": 510,
            "end_minute": 585,
        },
    )
    client.put("/api/v1/routine/day-notes/7", json={"note": "Domingo livre"})

    db = SessionLocal()
    try:
        result = apply_routine_horizon(db, date(2026, 12, 14), horizon_days=2, force=False)
        assert result.created_blocks == 3
        assert db.query(RoutineAppliedDay).count() == 3

        clear_cortex_data(db, DataCleanupScope(reminders=False, tasks=False, time_blocks=True))
        assert db.query(RoutineAppliedDay).count() == 0
        assert db.query(RoutineBlock).count() == 1
        assert db.query(RoutineDayNote).count() == 1
    finally:
        db.close()


def test_seed_personal_routine_is_idempotent_and_populates_schedule(client):
    from scripts.seed_routine import seed_personal_routine

    db = SessionLocal()
    try:
        # 2026-12-14 is Monday
        first = seed_personal_routine(db, today=date(2026, 12, 14), horizon_days=6)
        assert first.projects_created == 3
        assert first.directories_created == 2
        assert first.routine_blocks_created == 19
        assert first.day_notes_upserted == 2
        assert first.reminders_created == 3
        assert first.applied_dates == 7
        # 5 weekdays * 13 blocks + 1 Saturday * 5 blocks + 1 Sunday * 1 block = 71
        assert first.time_blocks_created == 71

        # Second run creates nothing new
        second = seed_personal_routine(db, today=date(2026, 12, 14), horizon_days=6)
        assert second.projects_created == 0
        assert second.directories_created == 0
        assert second.routine_blocks_created == 0
        assert second.routine_blocks_linked == 0
        assert second.day_notes_upserted == 0
        assert second.reminders_created == 0
        assert second.time_blocks_created == 0
    finally:
        db.close()

    # Verify via API: weekday has 13 blocks + 2 timed occurrences (13:50 & 23:30), Sunday has 1 block + note + 1 occurrence
    monday_blocks = client.get("/api/v1/time-blocks?date=2026-12-14").json()
    assert len(monday_blocks) == 13
    assert any(b["display_title"] == "Pausa" and b["duration_minutes"] == 10 for b in monday_blocks)
    assert any(b["display_title"] == "Desaceleração e preparação para dormir" and b["end_minute"] == 1410 for b in monday_blocks)
    full_stack_block = next(b for b in monday_blocks if b["display_title"] == "Curso Full Stack")
    assert full_stack_block["routine_project_title"] == "Senac"
    assert full_stack_block["routine_directory_name"] == "Curso Full Stack"

    # Starting Pomodoro on a routine time block automatically inherits the linked project_id
    pomo = client.post("/api/v1/pomodoro/start", json={"time_block_id": full_stack_block["id"]})
    assert pomo.status_code == 200
    assert pomo.json()["active_session"]["project_id"] == full_stack_block["routine_project_id"]
    assert pomo.json()["active_session"]["project_title"] == "Senac"

    monday_occ = client.get("/api/v1/recurrence/occurrences?start=2026-12-14&end=2026-12-14").json()
    assert {(item["title"], item["time"]) for item in monday_occ} == {
        ("Saída para o Senac", "13:50"),
        ("Dormir", "23:30"),
    }

    saturday_blocks = client.get("/api/v1/time-blocks?date=2026-12-19").json()
    assert len(saturday_blocks) == 5

    sunday_blocks = client.get("/api/v1/time-blocks?date=2026-12-20").json()
    assert len(sunday_blocks) == 1
    assert sunday_blocks[0]["display_title"] == "Organização semanal"

    sunday_occ = client.get("/api/v1/recurrence/occurrences?start=2026-12-20&end=2026-12-20").json()
    assert [(item["title"], item["time"]) for item in sunday_occ] == [("Organização semanal", "20:00")]

    routine_overview = client.get("/api/v1/routine").json()
    sunday_note = next(item["note"] for item in routine_overview["day_notes"] if item["weekday"] == 7)
    assert "Sem academia e sem estudos obrigatórios" in sunday_note


def test_routine_block_project_and_directory_validation(client):
    proj_a = client.post("/api/v1/projects", json={"title": "Senac", "project_color": "#0EA5E9"}).json()
    proj_b = client.post("/api/v1/projects", json={"title": "Faculdade EAD"}).json()
    with_dir = client.post(f"/api/v1/projects/{proj_a['id']}/directories", json={"name": "Curso Full Stack"}).json()
    dir_id = with_dir["directories"][0]["id"]

    # Passing only directory_id automatically resolves its parent project_id
    created = client.post(
        "/api/v1/routine/blocks",
        json={
            "title": "Curso Full Stack",
            "weekdays": [1, 2, 3, 4, 5],
            "start_minute": 1080,
            "end_minute": 1260,
            "directory_id": dir_id,
        },
    )
    assert created.status_code == 201
    data = created.json()
    assert data["project_id"] == proj_a["id"]
    assert data["project_title"] == "Senac"
    assert data["directory_id"] == dir_id
    assert data["directory_name"] == "Curso Full Stack"

    # Mismatched project_id and directory_id is rejected
    mismatch = client.post(
        "/api/v1/routine/blocks",
        json={
            "title": "Inconsistente",
            "weekdays": [1],
            "start_minute": 540,
            "end_minute": 600,
            "project_id": proj_b["id"],
            "directory_id": dir_id,
        },
    )
    assert mismatch.status_code == 422

    # Changing project_id clears the old directory_id automatically
    switched = client.patch(
        f"/api/v1/routine/blocks/{data['id']}",
        json={"project_id": proj_b["id"]},
    )
    assert switched.status_code == 200
    assert switched.json()["project_id"] == proj_b["id"]
    assert switched.json()["directory_id"] is None
