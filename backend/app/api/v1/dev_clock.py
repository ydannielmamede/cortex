from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field

from backend.app.api.deps import require_auth
from backend.app.services.dev_clock import (
    DevClockSnapshot,
    get_clock_snapshot,
    is_dev_clock_enabled,
    reset_clock,
    set_clock_datetime,
    set_clock_frozen,
    shift_clock,
)

router = APIRouter(prefix="/dev/clock", tags=["dev-clock"])


class DevClockStateOut(BaseModel):
    enabled: bool
    active: bool
    frozen: bool
    now_utc: datetime
    now_local: datetime
    offset_seconds: int
    tz: str


class DevClockUpdateIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    reset: bool = False
    datetime_iso: str | None = None
    shift_minutes: int | None = Field(default=None, ge=-525600, le=525600)
    frozen: bool | None = None


class DevClockMaintenanceOut(BaseModel):
    clock: DevClockStateOut
    ran_for_date: str


def _serialize(snapshot: DevClockSnapshot) -> DevClockStateOut:
    return DevClockStateOut(
        enabled=snapshot.enabled,
        active=snapshot.active,
        frozen=snapshot.frozen,
        now_utc=snapshot.now_utc,
        now_local=snapshot.now_local,
        offset_seconds=snapshot.offset_seconds,
        tz=snapshot.tz,
    )


def _require_enabled() -> None:
    if not is_dev_clock_enabled():
        raise HTTPException(404, "Relógio de desenvolvimento não está habilitado")


@router.get("", response_model=DevClockStateOut, dependencies=[Depends(require_auth)])
def get_dev_clock():
    return _serialize(get_clock_snapshot())


@router.put("", response_model=DevClockStateOut, dependencies=[Depends(require_auth)])
def update_dev_clock(payload: DevClockUpdateIn):
    _require_enabled()

    if payload.reset:
        return _serialize(reset_clock())

    if payload.datetime_iso is not None:
        raw = payload.datetime_iso.strip()
        try:
            parsed = datetime.fromisoformat(raw.replace("Z", "+00:00"))
        except ValueError as exc:
            raise HTTPException(422, "Formato de data/hora inválido (use ISO 8601, ex.: 2026-12-10T11:20:00)") from exc
        current = get_clock_snapshot()
        next_frozen = current.frozen if payload.frozen is None else payload.frozen
        return _serialize(set_clock_datetime(parsed, frozen=next_frozen))

    if payload.shift_minutes is not None:
        return _serialize(shift_clock(payload.shift_minutes, frozen=payload.frozen))

    if payload.frozen is not None:
        return _serialize(set_clock_frozen(payload.frozen))

    return _serialize(get_clock_snapshot())


@router.post("/tick-maintenance", response_model=DevClockMaintenanceOut, dependencies=[Depends(require_auth)])
def trigger_maintenance_tick():
    _require_enabled()
    from backend.app.main import run_maintenance_cycle

    ran_date = run_maintenance_cycle(generated_for=None)
    snapshot = get_clock_snapshot()
    return DevClockMaintenanceOut(
        clock=_serialize(snapshot),
        ran_for_date=ran_date.isoformat(),
    )
