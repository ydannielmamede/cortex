from dataclasses import dataclass
from datetime import date, datetime, time, timedelta, timezone
import hashlib
from zoneinfo import ZoneInfo

from sqlalchemy.orm import Session, selectinload

from backend.app.core.config import settings as app_settings
from backend.app.models.models import (
    ProjectDirectory,
    RecurrenceRule,
    Task,
    TaskOccurrence,
    TaskStatus,
    TimeBlock,
)
from backend.app.services.pomodoro import (
    calculate_time_block_pomodoro_plan,
    get_or_create_settings,
    get_time_block_focus_totals,
)
from backend.app.services.recurrence import recurrence_dates
from backend.app.services.task_scheduling import local_now

PAST_WINDOW_DAYS = 30
FUTURE_WINDOW_DAYS = 120
DEFAULT_TIMED_REMINDER_MINUTES = 30


@dataclass(frozen=True)
class CalendarFeedOptions:
    include_reminders: bool = True
    include_time_blocks: bool = True
    include_project_tasks: bool = True
    include_completed: bool = False
    alarm_minutes_before: int | None = 15


def escape_ics_text(value: str) -> str:
    return (
        value.replace("\\", "\\\\")
        .replace("\r\n", "\n")
        .replace("\r", "\n")
        .replace("\n", "\\n")
        .replace(";", "\\;")
        .replace(",", "\\,")
    )


def fold_ics_line(line: str, max_octets: int = 75) -> str:
    """Dobra linhas longas conforme RFC 5545 sem partir caracteres UTF-8."""
    raw_bytes = line.encode("utf-8")
    if len(raw_bytes) <= max_octets:
        return line

    chunks: list[str] = []
    current_chars: list[str] = []
    current_size = 0
    limit = max_octets

    for ch in line:
        ch_size = len(ch.encode("utf-8"))
        if current_chars and current_size + ch_size > limit:
            chunks.append("".join(current_chars))
            current_chars = [ch]
            current_size = ch_size
            # Linhas de continuação começam com 1 espaço (1 octeto)
            limit = max_octets - 1
        else:
            current_chars.append(ch)
            current_size += ch_size

    if current_chars:
        chunks.append("".join(current_chars))

    return "\r\n ".join(chunks)


def _format_utc(dt: datetime) -> str:
    if dt.tzinfo is None:
        utc_dt = dt.replace(tzinfo=timezone.utc)
    else:
        utc_dt = dt.astimezone(timezone.utc)
    return utc_dt.strftime("%Y%m%dT%H%M%SZ")


def _format_date(value: date) -> str:
    return value.strftime("%Y%m%d")


def _is_all_day_due(due_at: datetime, tz: ZoneInfo) -> tuple[bool, datetime]:
    if due_at.tzinfo is None:
        local_dt = due_at.replace(tzinfo=tz)
    else:
        local_dt = due_at.astimezone(tz)
    is_all_day = local_dt.hour == 0 and local_dt.minute == 0 and local_dt.second == 0
    return is_all_day, local_dt


def _duration_for_task(task: Task) -> int:
    if task.estimated_minutes and task.estimated_minutes > 0:
        return max(15, min(240, int(task.estimated_minutes)))
    return DEFAULT_TIMED_REMINDER_MINUTES


def _resolve_project_map(db: Session, tasks: list[Task]) -> dict[int, Task]:
    if not tasks:
        return {}
    directory_ids = {t.directory_id for t in tasks if t.directory_id is not None}
    dir_project_ids: dict[int, int] = {}
    if directory_ids:
        dirs = db.query(ProjectDirectory).filter(ProjectDirectory.id.in_(directory_ids)).all()
        dir_project_ids = {d.id: d.project_id for d in dirs}

    project_ids: set[int] = set()
    task_to_project: dict[int, int] = {}
    for task in tasks:
        pid = dir_project_ids.get(task.directory_id) if task.directory_id is not None else task.parent_task_id
        if pid is not None:
            project_ids.add(pid)
            task_to_project[task.id] = pid

    if not project_ids:
        return {}
    projects = db.query(Task).filter(Task.id.in_(project_ids)).all()
    by_id = {p.id: p for p in projects}
    return {tid: by_id[pid] for tid, pid in task_to_project.items() if pid in by_id}


def _append_vevent(
    lines: list[str],
    *,
    uid: str,
    dtstamp: datetime,
    summary: str,
    description_parts: list[str],
    categories: list[str],
    all_day_date: date | None = None,
    start_dt: datetime | None = None,
    end_dt: datetime | None = None,
    alarm_minutes_before: int | None = None,
) -> None:
    lines.append("BEGIN:VEVENT")
    lines.append(f"UID:{uid}")
    lines.append(f"DTSTAMP:{_format_utc(dtstamp)}")

    if all_day_date is not None:
        lines.append(f"DTSTART;VALUE=DATE:{_format_date(all_day_date)}")
        lines.append(f"DTEND;VALUE=DATE:{_format_date(all_day_date + timedelta(days=1))}")
    elif start_dt is not None and end_dt is not None:
        lines.append(f"DTSTART:{_format_utc(start_dt)}")
        lines.append(f"DTEND:{_format_utc(end_dt)}")

    lines.append(f"SUMMARY:{escape_ics_text(summary)}")
    clean_desc = "\n".join(part.strip() for part in description_parts if part and part.strip())
    if clean_desc:
        lines.append(f"DESCRIPTION:{escape_ics_text(clean_desc)}")
    clean_cats = [c.strip() for c in categories if c and c.strip()]
    if clean_cats:
        lines.append(f"CATEGORIES:{','.join(escape_ics_text(c) for c in clean_cats)}")
    lines.append("STATUS:CONFIRMED")

    if alarm_minutes_before is not None and alarm_minutes_before > 0 and start_dt is not None:
        lines.append("BEGIN:VALARM")
        lines.append("ACTION:DISPLAY")
        lines.append(f"DESCRIPTION:{escape_ics_text(summary)}")
        lines.append(f"TRIGGER:-PT{int(alarm_minutes_before)}M")
        lines.append("END:VALARM")

    lines.append("END:VEVENT")


def generate_calendar_ics(
    db: Session,
    options: CalendarFeedOptions | None = None,
    *,
    now: datetime | None = None,
    calendar_name: str = "Cortex",
) -> tuple[str, str]:
    """Gera o conteúdo completo RFC 5545 (.ics) e retorna (conteudo, etag)."""
    opts = options or CalendarFeedOptions()
    current_local = local_now(now)
    tz = current_local.tzinfo or ZoneInfo(app_settings.tz)
    today = current_local.date()
    window_start = today - timedelta(days=PAST_WINDOW_DAYS)
    window_end = today + timedelta(days=FUTURE_WINDOW_DAYS)

    lines: list[str] = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//Cortex//Calendario Pessoal//PT-BR",
        "CALSCALE:GREGORIAN",
        "METHOD:PUBLISH",
        f"X-WR-CALNAME:{escape_ics_text(calendar_name)}",
        f"X-WR-TIMEZONE:{app_settings.tz}",
        "REFRESH-INTERVAL;VALUE=DURATION:PT15M",
        "X-PUBLISHED-TTL:PT15M",
    ]

    rules = (
        db.query(RecurrenceRule)
        .options(selectinload(RecurrenceRule.task).selectinload(Task.category))
        .all()
    )
    recurring_task_ids = {rule.task_id for rule in rules}

    if opts.include_reminders or opts.include_project_tasks:
        tasks = (
            db.query(Task)
            .options(selectinload(Task.category))
            .filter(Task.is_project.is_(False), Task.due_at.is_not(None))
            .order_by(Task.due_at.asc(), Task.id.asc())
            .all()
        )
        project_map = _resolve_project_map(db, tasks)

        for task in tasks:
            if task.id in recurring_task_ids:
                continue
            is_completed = task.status == TaskStatus.DONE
            if is_completed and not opts.include_completed:
                continue
            if task.is_reminder and not opts.include_reminders:
                continue
            if not task.is_reminder and not opts.include_project_tasks:
                continue

            is_all_day, local_due = _is_all_day_due(task.due_at, tz)
            due_date = local_due.date()
            if due_date < window_start or due_date > window_end:
                continue

            prefix = "✓ " if is_completed else ("" if task.is_reminder else "[Prazo] ")
            summary = f"{prefix}{task.title}"
            project = project_map.get(task.id)
            desc_parts: list[str] = []
            if task.description:
                desc_parts.append(task.description)
            if project:
                desc_parts.append(f"Projeto: {project.title}")
            elif task.category:
                desc_parts.append(f"Categoria: {task.category.name}")
            desc_parts.append(f"Prioridade: {task.priority.value} · Status: {task.status.value}")

            categories: list[str] = []
            if task.is_reminder:
                categories.append(task.category.name if task.category else "Lembrete")
            elif project:
                categories.append(project.title)
            else:
                categories.append("Tarefa")

            uid_prefix = "cortex-reminder" if task.is_reminder else "cortex-task"
            dtstamp = task.completed_at or task.created_at

            if is_all_day:
                _append_vevent(
                    lines,
                    uid=f"{uid_prefix}-{task.id}@cortex",
                    dtstamp=dtstamp,
                    summary=summary,
                    description_parts=desc_parts,
                    categories=categories,
                    all_day_date=due_date,
                )
            else:
                duration_min = _duration_for_task(task)
                _append_vevent(
                    lines,
                    uid=f"{uid_prefix}-{task.id}@cortex",
                    dtstamp=dtstamp,
                    summary=summary,
                    description_parts=desc_parts,
                    categories=categories,
                    start_dt=local_due,
                    end_dt=local_due + timedelta(minutes=duration_min),
                    alarm_minutes_before=None if is_completed else opts.alarm_minutes_before,
                )

    if opts.include_reminders and rules:
        rule_ids = [rule.id for rule in rules]
        persisted_occurrences = (
            db.query(TaskOccurrence)
            .filter(
                TaskOccurrence.rule_id.in_(rule_ids),
                TaskOccurrence.occurrence_date >= window_start,
                TaskOccurrence.occurrence_date <= window_end,
            )
            .all()
        )
        occ_by_key = {(occ.rule_id, occ.occurrence_date): occ for occ in persisted_occurrences}

        for rule in rules:
            base_task = rule.task
            if base_task is None or base_task.is_project or not base_task.is_reminder:
                continue

            generated_dates = set(recurrence_dates(rule, window_start, window_end))
            persisted_dates = {
                occ.occurrence_date
                for (rid, _), occ in occ_by_key.items()
                if rid == rule.id
            }
            all_dates = sorted(generated_dates | persisted_dates)

            base_is_all_day = True
            base_time = time(0, 0)
            if base_task.due_at is not None:
                base_is_all_day, base_local = _is_all_day_due(base_task.due_at, tz)
                base_time = base_local.timetz().replace(tzinfo=None)

            for occ_date in all_dates:
                occ = occ_by_key.get((rule.id, occ_date))
                is_completed = bool(occ.completed) if occ is not None else False
                if is_completed and not opts.include_completed:
                    continue

                title = (occ.title_override if occ and occ.title_override else base_task.title)
                summary = f"✓ {title}" if is_completed else title
                desc_parts = []
                if base_task.description:
                    desc_parts.append(base_task.description)
                if base_task.category:
                    desc_parts.append(f"Categoria: {base_task.category.name}")
                desc_parts.append("Lembrete recorrente")

                categories = [base_task.category.name if base_task.category else "Lembrete"]
                uid = f"cortex-rec-{rule.id}-{occ_date.isoformat()}@cortex"
                dtstamp = base_task.created_at

                if occ is not None and occ.due_override is not None:
                    occ_all_day, occ_local = _is_all_day_due(occ.due_override, tz)
                elif base_is_all_day:
                    occ_all_day = True
                    occ_local = datetime.combine(occ_date, time(0, 0), tzinfo=tz)
                else:
                    occ_all_day = False
                    occ_local = datetime.combine(occ_date, base_time, tzinfo=tz)

                if occ_all_day:
                    _append_vevent(
                        lines,
                        uid=uid,
                        dtstamp=dtstamp,
                        summary=summary,
                        description_parts=desc_parts,
                        categories=categories,
                        all_day_date=occ_local.date(),
                    )
                else:
                    duration_min = _duration_for_task(base_task)
                    _append_vevent(
                        lines,
                        uid=uid,
                        dtstamp=dtstamp,
                        summary=summary,
                        description_parts=desc_parts,
                        categories=categories,
                        start_dt=occ_local,
                        end_dt=occ_local + timedelta(minutes=duration_min),
                        alarm_minutes_before=None if is_completed else opts.alarm_minutes_before,
                    )

    if opts.include_time_blocks:
        blocks = (
            db.query(TimeBlock)
            .options(selectinload(TimeBlock.task).selectinload(Task.category))
            .filter(TimeBlock.block_date >= window_start, TimeBlock.block_date <= window_end)
            .order_by(TimeBlock.block_date.asc(), TimeBlock.start_minute.asc(), TimeBlock.id.asc())
            .all()
        )
        if blocks:
            linked_tasks = [b.task for b in blocks if b.task is not None]
            block_project_map = _resolve_project_map(db, linked_tasks)
            pomo_settings = get_or_create_settings(db)
            block_focus_totals = get_time_block_focus_totals(db, [b.id for b in blocks])

            for block in blocks:
                is_completed = bool(block.task and block.task.status == TaskStatus.DONE)
                if is_completed and not opts.include_completed:
                    continue

                display_title = block.title or (block.task.title if block.task else "Bloco de tempo")
                summary = f"✓ {display_title}" if is_completed else display_title

                start_h, start_m = divmod(block.start_minute, 60)
                start_local = datetime.combine(block.block_date, time(start_h, start_m), tzinfo=tz)
                duration_min = max(1, block.end_minute - block.start_minute)
                end_local = start_local + timedelta(minutes=duration_min)

                planned_cycles, focus_min = calculate_time_block_pomodoro_plan(duration_min, pomo_settings)
                done_cycles, focused_min = block_focus_totals.get(block.id, (0, 0))

                desc_parts = []
                if block.notes:
                    desc_parts.append(block.notes)
                if block.task is not None:
                    project = block_project_map.get(block.task.id)
                    if project:
                        desc_parts.append(f"Projeto: {project.title}")
                    if block.title and block.title != block.task.title:
                        desc_parts.append(f"Tarefa: {block.task.title}")
                cycle_label = "ciclo" if planned_cycles == 1 else "ciclos"
                pomo_line = f"Pomodoro: {done_cycles}/{planned_cycles} {cycle_label} ({focus_min} min)"
                if focused_min > 0:
                    pomo_line += f" · {focused_min} min focados"
                desc_parts.append(pomo_line)

                categories = ["Bloco de tempo"]
                if block.task is not None:
                    project = block_project_map.get(block.task.id)
                    if project:
                        categories.append(project.title)

                _append_vevent(
                    lines,
                    uid=f"cortex-block-{block.id}@cortex",
                    dtstamp=block.created_at,
                    summary=summary,
                    description_parts=desc_parts,
                    categories=categories,
                    start_dt=start_local,
                    end_dt=end_local,
                    alarm_minutes_before=None if is_completed else opts.alarm_minutes_before,
                )

    lines.append("END:VCALENDAR")
    folded = [fold_ics_line(line) for line in lines]
    content = "\r\n".join(folded) + "\r\n"
    etag = f'"{hashlib.sha256(content.encode("utf-8")).hexdigest()[:24]}"'
    return content, etag
