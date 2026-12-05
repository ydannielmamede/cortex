from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func

from backend.app.db.session import Base, SessionLocal, engine
from backend.app.main import app
from backend.app.models.models import Category, Task, TaskPriority, TaskStatus
from backend.app.services.task_ordering import (
    MIN_ORDER_GAP,
    ORDER_STEP,
    calculate_position,
)

Base.metadata.create_all(bind=engine)


@pytest.fixture
def api_client():
    with TestClient(app) as client:
        response = client.post("/api/v1/auth/login", json={"password": "teste-seguro"})
        assert response.status_code == 200
        yield client


@pytest.fixture
def task_group():
    db = SessionLocal()
    category = Category(name=f"Ordenação {uuid4().hex}", color="#123456")
    db.add(category)
    db.commit()
    task_ids = []

    def create_task(status, order):
        task = Task(
            title=f"Tarefa {uuid4().hex}",
            category_id=category.id,
            priority=TaskPriority.MEDIUM,
            estimated_minutes=0,
            status=status,
            ordem=order,
        )
        db.add(task)
        db.commit()
        db.refresh(task)
        task_ids.append(task.id)
        return task

    yield db, category, create_task

    if task_ids:
        db.query(Task).filter(Task.id.in_(task_ids)).delete(synchronize_session=False)
    db.delete(category)
    db.commit()
    db.close()


@pytest.mark.parametrize(
    ("before", "after", "last", "expected"),
    [
        (1000, 2000, None, 1500),
        (None, 1000, None, 0),
        (1000, None, None, 2000),
        (None, None, None, 1000),
        (None, None, 2000, 3000),
    ],
)
def test_calculate_position(before, after, last, expected):
    assert calculate_position(before, after, last) == expected


def test_order_gap_threshold_is_fractional_and_exact():
    assert MIN_ORDER_GAP == 0.0001
    assert calculate_position(1000, 1000.00005) == pytest.approx(1000.000025)


def test_move_endpoint_changes_status_and_order_together(api_client, task_group):
    db, _, create_task = task_group
    first = create_task(TaskStatus.IN_PROGRESS, 1_000_000)
    second = create_task(TaskStatus.IN_PROGRESS, 1_002_000)
    moving = create_task(TaskStatus.TODO, 1_000_000)

    response = api_client.patch(
        f"/api/v1/tasks/{moving.id}/mover",
        json={
            "status": TaskStatus.IN_PROGRESS.value,
            "antes_id": first.id,
            "depois_id": second.id,
        },
    )

    assert response.status_code == 200
    assert response.json()["ids"].index(first.id) < response.json()["ids"].index(moving.id)
    assert response.json()["ids"].index(moving.id) < response.json()["ids"].index(second.id)
    db.refresh(moving)
    assert moving.status == TaskStatus.IN_PROGRESS
    assert moving.ordem == pytest.approx(1_001_000)


def test_move_endpoint_uses_remaining_neighbor_when_other_disappears(api_client, task_group):
    db, _, create_task = task_group
    max_order = db.query(func.max(Task.ordem)).filter(Task.status == TaskStatus.IN_PROGRESS).scalar() or 0
    create_task(TaskStatus.IN_PROGRESS, max_order + ORDER_STEP)
    neighbor = create_task(TaskStatus.IN_PROGRESS, max_order + 2 * ORDER_STEP)
    moving = create_task(TaskStatus.TODO, 1_000_000)

    response = api_client.patch(
        f"/api/v1/tasks/{moving.id}/mover",
        json={
            "status": TaskStatus.IN_PROGRESS.value,
            "antes_id": 2_147_483_647,
            "depois_id": neighbor.id,
        },
    )

    assert response.status_code == 200
    db.refresh(moving)
    assert moving.status == TaskStatus.IN_PROGRESS
    assert moving.ordem == pytest.approx(max_order + 1.5 * ORDER_STEP)


def test_move_endpoint_appends_when_no_neighbor_exists(api_client, task_group):
    db, _, create_task = task_group
    max_order = db.query(func.max(Task.ordem)).filter(Task.status == TaskStatus.IN_PROGRESS).scalar() or 0
    last = create_task(TaskStatus.IN_PROGRESS, max_order + ORDER_STEP)
    moving = create_task(TaskStatus.TODO, 1_000_000)

    response = api_client.patch(
        f"/api/v1/tasks/{moving.id}/mover",
        json={
            "status": TaskStatus.IN_PROGRESS.value,
            "antes_id": 2_147_483_647,
            "depois_id": 2_147_483_646,
        },
    )

    assert response.status_code == 200
    db.refresh(moving)
    assert response.json()["ids"].index(last.id) < response.json()["ids"].index(moving.id)
    assert moving.ordem == last.ordem + ORDER_STEP


def test_move_endpoint_rejects_category_changes(api_client, task_group):
    db, original_category, create_task = task_group
    category_to_assign = Category(name=f"Categoria de destino {uuid4().hex}", color="#654321")
    db.add(category_to_assign)
    db.commit()
    moving = create_task(TaskStatus.TODO, 1_000_000)
    original_category_id = moving.category_id

    try:
        response = api_client.patch(
            f"/api/v1/tasks/{moving.id}/mover",
            json={
                "status": TaskStatus.TODO.value,
                "antes_id": None,
                "depois_id": None,
                "category_id": category_to_assign.id,
            },
        )

        assert response.status_code == 422
        db.refresh(moving)
        assert moving.category_id == original_category_id == original_category.id
    finally:
        db.query(Task).filter(Task.id == moving.id).delete(synchronize_session=False)
        db.delete(category_to_assign)
        db.commit()


def test_move_endpoint_renumbers_close_neighbors(api_client, task_group):
    db, _, create_task = task_group
    max_order = db.query(func.max(Task.ordem)).filter(Task.status == TaskStatus.IN_PROGRESS).scalar() or 0
    first = create_task(TaskStatus.IN_PROGRESS, max_order + ORDER_STEP)
    second = create_task(TaskStatus.IN_PROGRESS, first.ordem + MIN_ORDER_GAP / 2)
    moving = create_task(TaskStatus.TODO, 1_000_000)

    response = api_client.patch(
        f"/api/v1/tasks/{moving.id}/mover",
        json={
            "status": TaskStatus.IN_PROGRESS.value,
            "antes_id": first.id,
            "depois_id": second.id,
        },
    )

    assert response.status_code == 200
    db.refresh(first)
    db.refresh(second)
    db.refresh(moving)
    assert first.ordem % ORDER_STEP == 0
    assert second.ordem - first.ordem == ORDER_STEP
    assert first.ordem < moving.ordem < second.ordem


def test_task_creation_and_non_drag_status_change_append_to_column(api_client, task_group):
    db, category, create_task = task_group
    create_task(TaskStatus.TODO, 30_000)
    source_order = db.query(func.max(Task.ordem)).filter(Task.status == TaskStatus.TODO).scalar()

    created_response = api_client.post(
        "/api/v1/tasks",
        json={
            "title": f"Nova tarefa {uuid4().hex}",
            "category_id": category.id,
            "status": TaskStatus.TODO.value,
        },
    )
    assert created_response.status_code == 201
    created_id = created_response.json()["id"]
    created = db.get(Task, created_id)
    assert created.ordem == source_order + ORDER_STEP

    destination_order = db.query(func.max(Task.ordem)).filter(
        Task.status == TaskStatus.IN_PROGRESS
    ).scalar() or 0
    changed = create_task(TaskStatus.TODO, 45_000)
    update_response = api_client.patch(
        f"/api/v1/tasks/{changed.id}",
        json={"status": TaskStatus.IN_PROGRESS.value},
    )

    assert update_response.status_code == 200
    db.refresh(changed)
    assert changed.status == TaskStatus.IN_PROGRESS
    assert changed.ordem == destination_order + ORDER_STEP

    api_client.delete(f"/api/v1/tasks/{created_id}")
