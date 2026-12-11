from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from threading import Lock
from zoneinfo import ZoneInfo

from backend.app.core.config import settings


@dataclass(frozen=True)
class DevClockSnapshot:
    enabled: bool
    active: bool
    frozen: bool
    now_utc: datetime
    now_local: datetime
    offset_seconds: int
    tz: str


_lock = Lock()
_frozen_utc: datetime | None = None
_offset_seconds: float = 0.0


def is_dev_clock_enabled() -> bool:
    return bool(settings.dev_clock_enabled)


def _real_utc_now() -> datetime:
    return datetime.now(timezone.utc)


def get_effective_utc_now() -> datetime:
    real_now = _real_utc_now()
    if not is_dev_clock_enabled():
        return real_now
    with _lock:
        if _frozen_utc is not None:
            return _frozen_utc
        if _offset_seconds != 0.0:
            return real_now + timedelta(seconds=_offset_seconds)
    return real_now


def get_clock_snapshot() -> DevClockSnapshot:
    tz_info = ZoneInfo(settings.tz)
    enabled = is_dev_clock_enabled()
    real_now = _real_utc_now()
    if not enabled:
        return DevClockSnapshot(
            enabled=False,
            active=False,
            frozen=False,
            now_utc=real_now,
            now_local=real_now.astimezone(tz_info),
            offset_seconds=0,
            tz=settings.tz,
        )

    with _lock:
        frozen = _frozen_utc is not None
        if _frozen_utc is not None:
            effective_utc = _frozen_utc
        elif _offset_seconds != 0.0:
            effective_utc = real_now + timedelta(seconds=_offset_seconds)
        else:
            effective_utc = real_now
        active = frozen or _offset_seconds != 0.0

    offset = int(round((effective_utc - real_now).total_seconds()))
    return DevClockSnapshot(
        enabled=True,
        active=active,
        frozen=frozen,
        now_utc=effective_utc,
        now_local=effective_utc.astimezone(tz_info),
        offset_seconds=offset,
        tz=settings.tz,
    )


def set_clock_datetime(target: datetime, *, frozen: bool = False) -> DevClockSnapshot:
    global _frozen_utc, _offset_seconds

    tz_info = ZoneInfo(settings.tz)
    localized = target.replace(tzinfo=tz_info) if target.tzinfo is None else target
    target_utc = localized.astimezone(timezone.utc)
    real_now = _real_utc_now()

    with _lock:
        if frozen:
            _frozen_utc = target_utc
            _offset_seconds = 0.0
        else:
            _frozen_utc = None
            _offset_seconds = (target_utc - real_now).total_seconds()
    return get_clock_snapshot()


def shift_clock(minutes: int, *, frozen: bool | None = None) -> DevClockSnapshot:
    current = get_clock_snapshot()
    next_frozen = current.frozen if frozen is None else frozen
    target_utc = current.now_utc + timedelta(minutes=minutes)
    return set_clock_datetime(target_utc, frozen=next_frozen)


def set_clock_frozen(frozen: bool) -> DevClockSnapshot:
    current = get_clock_snapshot()
    return set_clock_datetime(current.now_utc, frozen=frozen)


def reset_clock() -> DevClockSnapshot:
    global _frozen_utc, _offset_seconds
    with _lock:
        _frozen_utc = None
        _offset_seconds = 0.0
    return get_clock_snapshot()
