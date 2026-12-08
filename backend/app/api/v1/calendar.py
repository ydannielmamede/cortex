from collections import deque
import hmac
import time

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response, status
from sqlalchemy.orm import Session

from backend.app.db.session import get_db
from backend.app.services.calendar_ics import CalendarFeedOptions, generate_calendar_ics
from backend.app.services.integrations import resolve_calendar_config

router = APIRouter(prefix="/calendar", tags=["calendar"])

_FEED_RATE_WINDOW_SECONDS = 60.0
_FEED_RATE_MAX_REQUESTS = 60
_feed_rate_buckets: dict[str, deque[float]] = {}
_VALID_INCLUDE_PARTS = {"reminders", "blocks", "tasks"}


def _enforce_feed_rate_limit(request: Request) -> None:
    client_host = request.client.host if request.client else "unknown"
    now = time.monotonic()
    bucket = _feed_rate_buckets.setdefault(client_host, deque())
    while bucket and (now - bucket[0]) > _FEED_RATE_WINDOW_SECONDS:
        bucket.popleft()
    if len(bucket) >= _FEED_RATE_MAX_REQUESTS:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Muitas requisições ao calendário. Aguarde um minuto.",
        )
    bucket.append(now)


def _etag_matches(if_none_match: str | None, current_etag: str) -> bool:
    if not if_none_match:
        return False
    for raw_tag in if_none_match.split(","):
        cleaned = raw_tag.strip()
        if cleaned == "*":
            return True
        if cleaned.startswith("W/"):
            cleaned = cleaned[2:].strip()
        if cleaned == current_etag:
            return True
    return False


@router.get("/feed/{token}.ics")
def download_calendar_ics_feed(
    token: str,
    request: Request,
    include: str | None = Query(default=None, max_length=64),
    db: Session = Depends(get_db),
):
    _enforce_feed_rate_limit(request)
    config = resolve_calendar_config(db)
    if not config.enabled or not config.token or not hmac.compare_digest(token, config.token):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Calendário não encontrado")

    include_reminders = config.include_reminders
    include_time_blocks = config.include_time_blocks
    include_project_tasks = config.include_project_tasks

    if include is not None:
        requested = {part.strip().lower() for part in include.split(",") if part.strip()}
        if not requested or not requested.issubset(_VALID_INCLUDE_PARTS):
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Parâmetro include inválido. Use reminders, blocks e/ou tasks.",
            )
        include_reminders = "reminders" in requested
        include_time_blocks = "blocks" in requested
        include_project_tasks = "tasks" in requested

    options = CalendarFeedOptions(
        include_reminders=include_reminders,
        include_time_blocks=include_time_blocks,
        include_project_tasks=include_project_tasks,
        include_completed=config.include_completed,
        alarm_minutes_before=config.alarm_minutes_before,
    )
    content, etag = generate_calendar_ics(db, options)
    headers = {
        "ETag": etag,
        "Cache-Control": "private, no-cache",
        "Content-Disposition": 'inline; filename="cortex.ics"',
        "X-Robots-Tag": "noindex, nofollow",
    }

    if _etag_matches(request.headers.get("if-none-match"), etag):
        return Response(status_code=status.HTTP_304_NOT_MODIFIED, headers=headers)

    return Response(
        content=content,
        media_type="text/calendar; charset=utf-8",
        headers=headers,
    )
