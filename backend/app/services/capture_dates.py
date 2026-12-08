import re
from calendar import monthrange
from datetime import date, datetime, time, timedelta
from zoneinfo import ZoneInfo

import dateparser

from backend.app.schemas.capture import InvalidDatePreview, RecurrencePreview, TaskPreview, TimeBlockPreview
from backend.app.schemas.time_blocks import MIN_BLOCK_DURATION_MINUTES, MINUTES_PER_DAY


_TIME_RANGE = re.compile(
    r"(?:das?\s+|de\s+)?(?P<start>\d{1,2}(?:h(?:\d{2})?|:\d{2}))"
    r"\s*(?:às|as|a|até|ate|-|–)\s*"
    r"(?P<end>\d{1,2}(?:h(?:\d{2})?|:\d{2}))",
    re.IGNORECASE,
)
DEFAULT_TIME_BLOCK_MINUTES = 60


_EXPLICIT_TIME = re.compile(
    r"\b(?:às?\s*)?(?P<hour>[01]?\d|2[0-3])(?:h(?P<minute>[0-5]\d)?|:(?P<minute_colon>[0-5]\d))\b",
    re.IGNORECASE,
)
_TIME_CANDIDATE = re.compile(
    r"\b(?:às?\s*)?(?P<hour>\d{1,2})(?:h(?P<minute>\d{2})?|:(?P<minute_colon>\d{2}))\b",
    re.IGNORECASE,
)
_NUMERIC_DATE = re.compile(r"\b(?P<day>\d{1,2})/(?P<month>\d{1,2})(?:/(?P<year>\d{4}))?\b")
_ISO_DATE = re.compile(r"\b(?P<year>\d{4})-(?P<month>\d{2})-(?P<day>\d{2})\b")
_DAY_OF_MONTH = re.compile(r"\bdia\s+(?P<day>\d{1,2})\b", re.IGNORECASE)
_MONTH_DATE = re.compile(
    r"\b(?P<day>\d{1,2})\s+de\s+(?P<month>"
    r"janeiro|fevereiro|março|marco|abril|maio|junho|julho|agosto|"
    r"setembro|outubro|novembro|dezembro)(?:\s+de\s+(?P<year>\d{4}))?\b",
    re.IGNORECASE,
)
_MONTH_DATE_RANGE = re.compile(
    r"\b(?P<start_day>\d{1,2})\s+a\s+(?P<end_day>\d{1,2})\s+de\s+(?P<month>"
    r"janeiro|fevereiro|março|marco|abril|maio|junho|julho|agosto|"
    r"setembro|outubro|novembro|dezembro)(?:\s+de\s+(?P<year>\d{4}))?\b",
    re.IGNORECASE,
)
_WEEKDAY = re.compile(
    r"\b(?:segunda|terça|terca|quarta|quinta|sexta|sábado|sabado|domingo)(?:-feira)?\b",
    re.IGNORECASE,
)
_NEXT_WEEK = re.compile(r"\b(?:da\s+)?semana que vem\b", re.IGNORECASE)
_DAY_PERIOD = re.compile(
    r"\b(?:de\s+manhã|pela\s+manhã|à\s+tarde|de\s+tarde|à\s+noite|de\s+noite)\b",
    re.IGNORECASE,
)
_RELATIVE_DAY = re.compile(r"\b(depois de amanhã|anteontem|amanhã|ontem|hoje)\b", re.IGNORECASE)
_WEEKDAY_ISO = {
    "segunda": 1,
    "terça": 2,
    "terca": 2,
    "quarta": 3,
    "quinta": 4,
    "sexta": 5,
    "sábado": 6,
    "sabado": 6,
    "domingo": 7,
}
_MONTH_NUMBER = {
    "janeiro": 1,
    "fevereiro": 2,
    "março": 3,
    "marco": 3,
    "abril": 4,
    "maio": 5,
    "junho": 6,
    "julho": 7,
    "agosto": 8,
    "setembro": 9,
    "outubro": 10,
    "novembro": 11,
    "dezembro": 12,
}


def _has_impossible_date(expression: str) -> bool:
    for match in _NUMERIC_DATE.finditer(expression):
        day, month = int(match.group("day")), int(match.group("month"))
        year = int(match.group("year")) if match.group("year") else 2000
        if month < 1 or month > 12 or day < 1 or day > monthrange(year, month)[1]:
            return True

    for match in _ISO_DATE.finditer(expression):
        try:
            date(int(match.group("year")), int(match.group("month")), int(match.group("day")))
        except ValueError:
            return True

    for match in _MONTH_DATE.finditer(expression):
        day = int(match.group("day"))
        month = _MONTH_NUMBER[match.group("month").casefold()]
        year = int(match.group("year")) if match.group("year") else 2000
        if day < 1 or day > monthrange(year, month)[1]:
            return True

    for match in _MONTH_DATE_RANGE.finditer(expression):
        month = _MONTH_NUMBER[match.group("month").casefold()]
        year = int(match.group("year")) if match.group("year") else 2000
        max_day = monthrange(year, month)[1]
        if any(int(match.group(key)) > max_day for key in ("start_day", "end_day")):
            return True
    return False


def _has_impossible_time(expression: str) -> bool:
    for match in _TIME_CANDIDATE.finditer(expression):
        hour = int(match.group("hour"))
        minute = int(match.group("minute") or match.group("minute_colon") or 0)
        if hour > 23 or minute > 59:
            return True
    return False


def _explicit_time(expression: str) -> time:
    match = _EXPLICIT_TIME.search(expression)
    if not match:
        return time.min
    hour = int(match.group("hour"))
    minute = int(match.group("minute") or match.group("minute_colon") or 0)
    return time(hour, minute)


def _parse_expression(expression: str, now: datetime) -> datetime | None:
    relative_day = _RELATIVE_DAY.search(expression)
    if relative_day:
        offsets = {
            "depois de amanhã": 2,
            "anteontem": -2,
            "amanhã": 1,
            "ontem": -1,
            "hoje": 0,
        }
        return datetime.combine(
            now.date() + timedelta(days=offsets[relative_day.group().casefold()]),
            time.min,
            tzinfo=now.tzinfo,
        )

    weekday = _WEEKDAY.search(expression)
    if weekday:
        key = weekday.group().casefold().removesuffix("-feira")
        target = _WEEKDAY_ISO[key]
        if _NEXT_WEEK.search(expression):
            days_ahead = 7 - now.weekday() + target - 1
        else:
            days_ahead = (target - now.isoweekday()) % 7
            if days_ahead == 0:
                days_ahead = 0 if _explicit_time(expression) >= now.timetz().replace(tzinfo=None) else 7
        return datetime.combine(now.date() + timedelta(days=days_ahead), time.min, tzinfo=now.tzinfo)

    explicit_time = _explicit_time(expression)
    date_range = _MONTH_DATE_RANGE.search(expression)
    if date_range:
        month = _MONTH_NUMBER[date_range.group("month").casefold()]
        parsed_date = _date_in_month(
            month,
            int(date_range.group("start_day")),
            now,
            int(date_range.group("year")) if date_range.group("year") else None,
            explicit_time,
            bool(_EXPLICIT_TIME.search(expression)),
        )
        return datetime.combine(parsed_date, time.min, tzinfo=now.tzinfo)

    month_date = _MONTH_DATE.search(expression)
    if month_date:
        month = _MONTH_NUMBER[month_date.group("month").casefold()]
        parsed_date = _date_in_month(
            month,
            int(month_date.group("day")),
            now,
            int(month_date.group("year")) if month_date.group("year") else None,
            explicit_time,
            bool(_EXPLICIT_TIME.search(expression)),
        )
        return datetime.combine(parsed_date, time.min, tzinfo=now.tzinfo)

    numeric_date = _NUMERIC_DATE.search(expression)
    if numeric_date:
        parsed_date = _date_in_month(
            int(numeric_date.group("month")),
            int(numeric_date.group("day")),
            now,
            int(numeric_date.group("year")) if numeric_date.group("year") else None,
            explicit_time,
            bool(_EXPLICIT_TIME.search(expression)),
        )
        return datetime.combine(parsed_date, time.min, tzinfo=now.tzinfo)

    day_of_month = _DAY_OF_MONTH.search(expression)
    if day_of_month:
        day = int(day_of_month.group("day"))
        year, month = now.year, now.month
        for _ in range(24):
            if day <= monthrange(year, month)[1]:
                candidate = date(year, month, day)
                if candidate >= now.date() and not _time_is_past_on_date(
                    candidate,
                    now,
                    explicit_time,
                    bool(_EXPLICIT_TIME.search(expression)),
                ):
                    return datetime.combine(candidate, time.min, tzinfo=now.tzinfo)
            if month == 12:
                year, month = year + 1, 1
            else:
                month += 1
        return None

    date_expression = _EXPLICIT_TIME.sub("", expression)
    date_expression = _DAY_PERIOD.sub("", date_expression).strip()
    if not date_expression:
        return None
    parsed = dateparser.parse(
        date_expression,
        languages=["pt"],
        settings={
            "RELATIVE_BASE": now,
            "TIMEZONE": str(now.tzinfo),
            "TO_TIMEZONE": str(now.tzinfo),
            "RETURN_AS_TIMEZONE_AWARE": True,
            "PREFER_DATES_FROM": "future",
            "DATE_ORDER": "DMY",
        },
    )
    return parsed.astimezone(now.tzinfo) if parsed else None


def _time_is_past_on_date(
    candidate: date,
    now: datetime,
    requested_time: time,
    has_explicit_time: bool,
) -> bool:
    return (
        candidate == now.date()
        and has_explicit_time
        and requested_time < now.timetz().replace(tzinfo=None)
    )


def _date_in_month(
    month: int,
    day: int,
    now: datetime,
    year: int | None,
    requested_time: time,
    has_explicit_time: bool,
) -> date:
    if year is not None:
        return date(year, month, day)

    candidate_year = now.year
    for _ in range(12):
        if day <= monthrange(candidate_year, month)[1]:
            candidate = date(candidate_year, month, day)
            if candidate >= now.date() and not _time_is_past_on_date(
                candidate,
                now,
                requested_time,
                has_explicit_time,
            ):
                return candidate
        candidate_year += 1
    raise ValueError("Não foi possível calcular a próxima data.")


def _next_month_date(today: date, day_of_month: int) -> date:
    year, month = today.year, today.month
    for _ in range(24):
        if day_of_month <= monthrange(year, month)[1]:
            candidate = date(year, month, day_of_month)
            if candidate >= today:
                return candidate
        if month == 12:
            year, month = year + 1, 1
        else:
            month += 1
    raise ValueError("Não foi possível calcular a próxima ocorrência mensal.")


def _recurrence_start(
    recurrence: RecurrencePreview,
    now: datetime,
    occurrence_time: time,
) -> date:
    today = now.date()
    frequency = recurrence.frequency
    interval = recurrence.interval

    if frequency == "monthly":
        candidate = _next_month_date(today, recurrence.day_of_month or today.day)
        if candidate == today and occurrence_time < now.timetz().replace(tzinfo=None):
            candidate = _next_month_date(today + timedelta(days=1), recurrence.day_of_month or today.day)
        return candidate

    if frequency == "weekly":
        weekdays = set(recurrence.weekdays)
        week_start = today - timedelta(days=today.weekday())
        for offset in range(7 * interval * 2):
            candidate = today + timedelta(days=offset)
            week_number = (candidate - week_start).days // 7
            time_is_future = candidate > today or occurrence_time >= now.timetz().replace(tzinfo=None)
            if candidate.isoweekday() in weekdays and week_number % interval == 0 and time_is_future:
                return candidate
        raise ValueError("Não foi possível calcular a próxima ocorrência semanal.")

    weekdays = set(range(1, 6)) if frequency == "weekdays" else set()
    for offset in range(max(interval, 1) * 8 + 7):
        candidate = today + timedelta(days=offset)
        if frequency in ("daily", "every_n_days"):
            matches = (candidate - today).days % interval == 0
        else:
            matches = candidate.isoweekday() in weekdays
        time_is_future = candidate > today or occurrence_time >= now.timetz().replace(tzinfo=None)
        if matches and time_is_future:
            return candidate
    raise ValueError("Não foi possível calcular a próxima ocorrência.")


def resolve_task_dates(tasks: list[TaskPreview], now: datetime, timezone: str) -> None:
    local_now = now.astimezone(ZoneInfo(timezone))
    for task in tasks:
        try:
            _resolve_task_date(task, local_now)
        except (ValueError, OverflowError):
            task.due_at = None
            expression = task.date_reference.expression or task.description or "Regra de repetição"
            task.invalid_date = task.invalid_date or InvalidDatePreview(expression=expression[:120])


def _resolve_task_date(task: TaskPreview, local_now: datetime) -> None:
    expression = task.date_reference.expression
    time_expression = expression or ""
    if task.recurrence and not _EXPLICIT_TIME.search(time_expression):
        time_expression = task.description or time_expression
    if expression and _has_impossible_date(expression):
        task.invalid_date = task.invalid_date or InvalidDatePreview(expression=expression)
    if time_expression and _has_impossible_time(time_expression):
        time_match = _TIME_CANDIDATE.search(time_expression)
        invalid_time = time_match.group() if time_match else time_expression
        task.invalid_date = task.invalid_date or InvalidDatePreview(expression=invalid_time)
    if task.invalid_date:
        task.due_at = None
        return

    explicit_time = _explicit_time(time_expression) if time_expression else time.min

    if task.recurrence:
        recurrence = task.recurrence
        if recurrence.frequency == "weekdays" and not recurrence.weekdays:
            recurrence.weekdays = [1, 2, 3, 4, 5]
        start_date = _recurrence_start(recurrence, local_now, explicit_time)
        if recurrence.end_date and recurrence.end_date < start_date:
            raise ValueError("A data final da repetição é anterior à próxima ocorrência.")
        recurrence.start_date = start_date
        task.due_at = datetime.combine(start_date, explicit_time, tzinfo=local_now.tzinfo)
        return

    if not expression:
        task.due_at = None
        return

    date_range = _MONTH_DATE_RANGE.search(expression)
    if date_range:
        end_day = date_range.group("end_day")
        month_name = date_range.group("month")
        description = task.description or ""
        if end_day not in description or month_name.casefold() not in description.casefold():
            task.description = f"{description}\nPeríodo informado: {expression}".strip()

    parsed = _parse_expression(expression, local_now)
    if not parsed:
        task.due_at = None
        task.invalid_date = InvalidDatePreview(expression=expression[:120])
        return

    parsed_date = parsed.date()
    due_date = local_now.date() if parsed_date < local_now.date() else parsed_date
    task.due_at = datetime.combine(due_date, explicit_time, tzinfo=local_now.tzinfo)


def parse_time_to_minutes(value: str | None, *, allow_midnight_end: bool = False) -> int | None:
    if not isinstance(value, str):
        return None
    cleaned = value.strip()
    if not cleaned:
        return None
    match = re.fullmatch(
        r"(?:às?\s*)?(?P<hour>\d{1,2})(?:h(?P<minute>\d{2})?|:(?P<minute_colon>\d{2}))",
        cleaned,
        flags=re.IGNORECASE,
    )
    if not match:
        return None
    hour = int(match.group("hour"))
    minute = int(match.group("minute") or match.group("minute_colon") or 0)
    if allow_midnight_end and hour == 24 and minute == 0:
        return MINUTES_PER_DAY
    if hour < 0 or hour > 23 or minute < 0 or minute > 59:
        return None
    return hour * 60 + minute


def format_minutes_to_hhmm(minutes: int) -> str:
    if minutes == MINUTES_PER_DAY:
        return "24:00"
    hours, mins = divmod(minutes, 60)
    return f"{hours:02d}:{mins:02d}"


def resolve_time_block_schedules(
    time_blocks: list[TimeBlockPreview],
    tasks: list[TaskPreview],
    now: datetime,
    timezone: str,
) -> None:
    local_now = now.astimezone(ZoneInfo(timezone))
    tasks_by_title = {
        task.title.strip().casefold(): task
        for task in tasks
        if not task.is_project
    }

    for block in time_blocks:
        linked_task = (
            tasks_by_title.get(block.task_title.strip().casefold())
            if block.task_title
            else None
        )
        expression = (block.date_reference.expression or "").strip()

        if expression and _has_impossible_date(expression):
            block.block_date = None
            block.invalid_time = block.invalid_time or expression[:120]
        elif block.block_date is None:
            if expression:
                date_only_expr = _TIME_RANGE.sub("", expression).strip()
                parsed = _parse_expression(date_only_expr or expression, local_now)
                if parsed is not None:
                    parsed_date = parsed.date()
                    block.block_date = local_now.date() if parsed_date < local_now.date() else parsed_date
                else:
                    block.block_date = (
                        linked_task.due_at.astimezone(local_now.tzinfo).date()
                        if linked_task and linked_task.due_at
                        else local_now.date()
                    )
            else:
                block.block_date = (
                    linked_task.due_at.astimezone(local_now.tzinfo).date()
                    if linked_task and linked_task.due_at
                    else local_now.date()
                )

        if block.invalid_time:
            block.start_minute = None
            block.end_minute = None
            continue

        start_minute = (
            block.start_minute
            if block.start_minute is not None
            else parse_time_to_minutes(block.start_time)
        )
        end_minute = (
            block.end_minute
            if block.end_minute is not None
            else parse_time_to_minutes(block.end_time, allow_midnight_end=True)
        )

        if (start_minute is None or end_minute is None) and expression:
            range_match = _TIME_RANGE.search(expression)
            if range_match:
                if start_minute is None:
                    start_minute = parse_time_to_minutes(range_match.group("start"))
                if end_minute is None:
                    end_minute = parse_time_to_minutes(range_match.group("end"), allow_midnight_end=True)
            elif start_minute is None and _EXPLICIT_TIME.search(expression):
                extracted = _explicit_time(expression)
                start_minute = extracted.hour * 60 + extracted.minute

        if start_minute is None:
            block.start_minute = None
            block.end_minute = None
            block.invalid_time = block.invalid_time or "Horário de início não informado"
            continue

        if end_minute is None:
            duration = block.duration_minutes
            if not duration or duration < MIN_BLOCK_DURATION_MINUTES:
                if linked_task and linked_task.estimated_minutes >= MIN_BLOCK_DURATION_MINUTES:
                    duration = min(linked_task.estimated_minutes, MINUTES_PER_DAY - start_minute)
                else:
                    duration = DEFAULT_TIME_BLOCK_MINUTES
            end_minute = min(MINUTES_PER_DAY, start_minute + duration)

        if (
            start_minute < 0
            or start_minute >= MINUTES_PER_DAY
            or end_minute <= start_minute
            or end_minute > MINUTES_PER_DAY
            or (end_minute - start_minute) < MIN_BLOCK_DURATION_MINUTES
        ):
            block.start_minute = None
            block.end_minute = None
            block.invalid_time = f"{format_minutes_to_hhmm(max(0, min(start_minute, MINUTES_PER_DAY - 1)))}–{format_minutes_to_hhmm(max(0, min(end_minute, MINUTES_PER_DAY)))}"
            continue

        block.start_minute = start_minute
        block.end_minute = end_minute
        block.start_time = format_minutes_to_hhmm(start_minute)
        block.end_time = format_minutes_to_hhmm(end_minute)
        block.duration_minutes = end_minute - start_minute
