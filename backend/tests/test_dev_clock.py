import pytest
from fastapi.testclient import TestClient

from backend.app.core.config import settings
from backend.app.db.session import Base, engine
from backend.app.main import app
from backend.app.services.dev_clock import reset_clock
from backend.app.services.task_scheduling import local_now
from backend.tests.conftest import PASSWORD


@pytest.fixture
def client(monkeypatch):
    reset_clock()
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    with TestClient(app) as test_client:
        response = test_client.post("/api/v1/auth/login", json={"password": PASSWORD})
        assert response.status_code == 200
        try:
            yield test_client
        finally:
            reset_clock()


def test_dev_clock_disabled_by_default_blocks_mutations(client, monkeypatch):
    monkeypatch.setattr(settings, "dev_clock_enabled", False)

    state = client.get("/api/v1/dev/clock")
    assert state.status_code == 200
    assert state.json()["enabled"] is False
    assert state.json()["active"] is False

    update = client.put("/api/v1/dev/clock", json={"datetime_iso": "2026-12-10T11:20:00", "frozen": True})
    assert update.status_code == 404

    tick = client.post("/api/v1/dev/clock/tick-maintenance")
    assert tick.status_code == 404


def test_dev_clock_requires_authentication():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    with TestClient(app) as unauth_client:
        assert unauth_client.get("/api/v1/dev/clock").status_code == 401
        assert unauth_client.put("/api/v1/dev/clock", json={"reset": True}).status_code == 401


def test_dev_clock_freeze_shift_maintenance_and_reset(client, monkeypatch):
    monkeypatch.setattr(settings, "dev_clock_enabled", True)

    # Freeze at 2026-12-14 11:20 (Monday pause)
    frozen = client.put(
        "/api/v1/dev/clock",
        json={"datetime_iso": "2026-12-14T11:20:00", "frozen": True},
    )
    assert frozen.status_code == 200
    data = frozen.json()
    assert data["enabled"] is True
    assert data["active"] is True
    assert data["frozen"] is True
    assert data["now_local"].startswith("2026-12-14T11:20:00")
    assert local_now().strftime("%Y-%m-%d %H:%M") == "2026-12-14 11:20"

    # Shift forward by 150 minutes -> 13:50
    shifted = client.put("/api/v1/dev/clock", json={"shift_minutes": 150})
    assert shifted.status_code == 200
    assert shifted.json()["frozen"] is True
    assert local_now().strftime("%Y-%m-%d %H:%M") == "2026-12-14 13:50"

    # Unfreeze preserves offset and lets time advance
    unfrozen = client.put("/api/v1/dev/clock", json={"frozen": False})
    assert unfrozen.status_code == 200
    assert unfrozen.json()["frozen"] is False
    assert unfrozen.json()["active"] is True

    # Create a routine block and run maintenance tick at the simulated date
    client.post(
        "/api/v1/routine/blocks",
        json={
            "title": "Pausa",
            "weekdays": [1],
            "start_minute": 675,
            "end_minute": 685,
        },
    )
    tick = client.post("/api/v1/dev/clock/tick-maintenance")
    assert tick.status_code == 200
    assert tick.json()["ran_for_date"] == "2026-12-14"
    monday_blocks = client.get("/api/v1/time-blocks?date=2026-12-14").json()
    assert len(monday_blocks) == 1
    assert monday_blocks[0]["display_title"] == "Pausa"

    # Invalid datetime returns 422
    bad = client.put("/api/v1/dev/clock", json={"datetime_iso": "nao-e-data"})
    assert bad.status_code == 422

    # Reset restores real time
    reset = client.put("/api/v1/dev/clock", json={"reset": True})
    assert reset.status_code == 200
    assert reset.json()["active"] is False
    assert reset.json()["frozen"] is False
