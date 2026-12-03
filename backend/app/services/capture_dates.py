import re
from calendar import monthrange
from datetime import date, datetime, time, timedelta
from zoneinfo import ZoneInfo

import dateparser

from backend.app.schemas.capture import InvalidDatePreview, RecurrencePreview, TaskPreview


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
            continue

        reference = task.date_reference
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
            continue

        if reference.type == "none" or not expression:
            task.due_at = None
            continue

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
            continue

        parsed_date = parsed.date()
        if reference.type == "past":
            if parsed_date >= local_now.date():
                raise ValueError("A expressão de data foi marcada como passada, mas indica hoje ou uma data futura.")
            task.due_at = datetime.combine(
                local_now.date(),
                explicit_time,
                tzinfo=local_now.tzinfo,
            )
            continue

        if parsed_date < local_now.date():
            raise ValueError("A expressão de data foi marcada como futura, mas indica uma data passada.")
        task.due_at = datetime.combine(parsed_date, explicit_time, tzinfo=local_now.tzinfo)
