from dataclasses import dataclass
from datetime import date, datetime, time, timedelta
import html
import logging
import re
from typing import Any
from zoneinfo import ZoneInfo

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from backend.app.core.config import settings as app_settings
from backend.app.models.models import (
    EisenhowerQuadrant,
    ProjectDirectory,
    RecurrenceRule,
    Task,
    TaskOccurrence,
    TaskStatus,
    TelegramNotificationLog,
    TimeBlock,
)
from backend.app.services.capture_dates import format_minutes_to_hhmm
from backend.app.services.eisenhower import attach_effective_quadrants
from backend.app.services.pomodoro import calculate_time_block_pomodoro_plan, get_or_create_settings
from backend.app.services.project_completion import refresh_project_completion
from backend.app.services.recurrence import generate_occurrences
from backend.app.services.task_scheduling import local_now, utc_now

logger = logging.getLogger(__name__)

NOTIFY_CALLBACK_PREFIX = "notify:"
DEFAULT_MORNING_SUMMARY_TIME = "08:00"
DEFAULT_ALERT_MINUTES_BEFORE = 15
MORNING_WINDOW_MINUTES = 180
LATE_ALERT_GRACE_MINUTES = 10
LOG_RETENTION_DAYS = 30

_HHMM_PATTERN = re.compile(r"^([01]\d|2[0-3]):([0-5]\d)$")
_WEEKDAYS_PT = (
    "segunda-feira",
    "terça-feira",
    "quarta-feira",
    "quinta-feira",
    "sexta-feira",
    "sábado",
    "domingo",
)


@dataclass(frozen=True)
class TelegramNotificationConfig:
    allowed_user_ids: set[int]
    morning_summary_enabled: bool = True
    morning_summary_time: str = DEFAULT_MORNING_SUMMARY_TIME
    reminder_alerts_enabled: bool = True
    alert_minutes_before: int = DEFAULT_ALERT_MINUTES_BEFORE


@dataclass(frozen=True)
class DueNotificationAlert:
    dedup_base: str
    kind: str  # "reminder_alert" | "time_block_alert"
    text: str
    reply_markup: dict[str, Any] | None = None


def parse_hhmm_minutes(raw: str | None) -> int | None:
    if not isinstance(raw, str):
        return None
    match = _HHMM_PATTERN.match(raw.strip())
    if not match:
        return None
    return int(match.group(1)) * 60 + int(match.group(2))


def validate_hhmm(raw: str) -> str:
    cleaned = (raw or "").strip()
    if parse_hhmm_minutes(cleaned) is None:
        raise ValueError("Informe um horário válido no formato HH:MM (ex.: 08:00).")
    return cleaned


def _as_local(value: datetime, tz: ZoneInfo) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=tz)
    return value.astimezone(tz)


def _is_all_day(dt_local: datetime) -> bool:
    return dt_local.hour == 0 and dt_local.minute == 0 and dt_local.second == 0


def _greeting_for_hour(hour: int) -> str:
    if hour < 12:
        return "Bom dia!"
    if hour < 18:
        return "Boa tarde!"
    return "Boa noite!"


def _resolve_task_project_id(db: Session, task: Task) -> int | None:
    if task.is_project:
        return None
    if task.directory_id is not None:
        directory = db.get(ProjectDirectory, task.directory_id)
        return directory.project_id if directory else None
    return task.parent_task_id


def _ensure_today_occurrences(db: Session, today: date) -> list[RecurrenceRule]:
    rules = (
        db.query(RecurrenceRule)
        .options(selectinload(RecurrenceRule.task).selectinload(Task.category))
        .all()
    )
    created_any = False
    for rule in rules:
        if generate_occurrences(db, rule, today, horizon_days=1, commit=False) > 0:
            created_any = True
    if created_any:
        db.commit()
    return rules


def format_morning_summary(db: Session, *, now: datetime | None = None) -> str:
    current = local_now(now)
    tz = current.tzinfo or ZoneInfo(app_settings.tz)
    today = current.date()

    rules = _ensure_today_occurrences(db, today)
    recurring_task_ids = {rule.task_id for rule in rules}
    rules_by_id = {rule.id: rule for rule in rules}

    open_tasks = (
        db.query(Task)
        .options(selectinload(Task.category))
        .filter(Task.is_project.is_(False), Task.status != TaskStatus.DONE)
        .all()
    )
    if open_tasks:
        attach_effective_quadrants(db, open_tasks)

    overdue_items: list[tuple[date, str]] = []
    today_reminders: list[tuple[str, str]] = []
    seen_ids: set[int] = set()

    for task in open_tasks:
        if task.id in recurring_task_ids:
            continue
        if task.due_at is not None:
            local_due = _as_local(task.due_at, tz)
            due_date = local_due.date()
            if due_date < today:
                overdue_items.append((due_date, f"• {html.escape(task.title)} <i>({due_date.strftime('%d/%m')})</i>"))
                seen_ids.add(task.id)
                continue
            if due_date == today and task.is_reminder:
                sort_key = "99:99" if _is_all_day(local_due) else local_due.strftime("%H:%M")
                time_prefix = "" if _is_all_day(local_due) else f"<b>{local_due.strftime('%H:%M')}</b> — "
                cat_suffix = f" <i>({html.escape(task.category.name)})</i>" if task.category else ""
                today_reminders.append((sort_key, f"• {time_prefix}{html.escape(task.title)}{cat_suffix}"))
                seen_ids.add(task.id)

    today_occurrences = (
        db.query(TaskOccurrence)
        .filter(
            TaskOccurrence.completed.is_(False),
            TaskOccurrence.occurrence_date == today,
        )
        .all()
    )
    for occ in today_occurrences:
        rule = rules_by_id.get(occ.rule_id)
        if rule is None or rule.task is None or rule.task.is_project or not rule.task.is_reminder:
            continue
        base_task = rule.task
        effective_due = occ.due_override or base_task.due_at
        time_prefix = ""
        sort_key = "99:99"
        if effective_due is not None:
            local_due = _as_local(effective_due, tz)
            if occ.due_override is not None and local_due.date() != today:
                continue
            if not _is_all_day(local_due):
                sort_key = local_due.strftime("%H:%M")
                time_prefix = f"<b>{local_due.strftime('%H:%M')}</b> — "
        title = occ.title_override or base_task.title
        today_reminders.append((sort_key, f"• {time_prefix}{html.escape(title)} <i>(recorrente)</i>"))

    overdue_items.sort(key=lambda item: item[0])
    today_reminders.sort(key=lambda item: item[0])

    today_blocks = (
        db.query(TimeBlock)
        .options(selectinload(TimeBlock.task))
        .filter(TimeBlock.block_date == today)
        .order_by(TimeBlock.start_minute.asc(), TimeBlock.id.asc())
        .all()
    )
    pomo_settings = get_or_create_settings(db) if today_blocks else None
    block_lines: list[str] = []
    for block in today_blocks:
        if block.task is not None and block.task.status == TaskStatus.DONE:
            continue
        label = html.escape(block.title or (block.task.title if block.task else "Bloco de tempo"))
        start_s = format_minutes_to_hhmm(block.start_minute)
        end_s = format_minutes_to_hhmm(block.end_minute)
        duration = max(1, block.end_minute - block.start_minute)
        planned_cycles = (
            calculate_time_block_pomodoro_plan(duration, pomo_settings)[0]
            if pomo_settings is not None
            else 1
        )
        cycles_text = "1 ciclo" if planned_cycles == 1 else f"{planned_cycles} ciclos"
        block_lines.append(f"• <b>{start_s}–{end_s}</b> — {label} <i>({cycles_text})</i>")

    priority_lines: list[str] = []
    for task in open_tasks:
        if task.id in seen_ids or task.id in recurring_task_ids:
            continue
        effective_q = getattr(task, "effective_eisenhower_quadrant", None) or task.eisenhower_quadrant
        if task.status == TaskStatus.IN_PROGRESS or effective_q == EisenhowerQuadrant.Q1:
            tag = "Em andamento" if task.status == TaskStatus.IN_PROGRESS else "Q1"
            priority_lines.append(f"• {html.escape(task.title)} <i>({tag})</i>")

    weekday_name = _WEEKDAYS_PT[today.weekday()].capitalize()
    lines = [
        f"☀️ <b>{_greeting_for_hour(current.hour)} Resumo de {weekday_name}, {today.strftime('%d/%m')}</b>",
    ]

    if not overdue_items and not today_reminders and not block_lines and not priority_lines:
        lines.extend([
            "",
            "Dia livre! Nenhuma pendência, lembrete ou bloco previsto para hoje.",
        ])
    else:
        if overdue_items:
            lines.extend(["", f"⚠️ <b>Atrasadas ({len(overdue_items)})</b>"])
            lines.extend(item[1] for item in overdue_items[:5])
            if len(overdue_items) > 5:
                lines.append(f"<i>… e mais {len(overdue_items) - 5} atrasada(s).</i>")

        if today_reminders:
            lines.extend(["", f"🗓️ <b>Lembretes de hoje ({len(today_reminders)})</b>"])
            lines.extend(item[1] for item in today_reminders[:8])
            if len(today_reminders) > 8:
                lines.append(f"<i>… e mais {len(today_reminders) - 8} lembrete(s).</i>")

        if block_lines:
            lines.extend(["", f"🎯 <b>Agenda do dia ({len(block_lines)})</b>"])
            lines.extend(block_lines[:6])

        if priority_lines:
            lines.extend(["", f"🔥 <b>Em foco ({len(priority_lines)})</b>"])
            lines.extend(priority_lines[:5])

    lines.extend([
        "",
        "<i>Use <code>/resumo</code> quando quiser atualizar ou envie um texto para capturar algo novo.</i>",
    ])
    return "\n".join(lines)


def _format_lead_label(minutes_until: float) -> str:
    rounded = max(0, int(round(minutes_until)))
    if rounded <= 1:
        return "agora"
    return f"em {rounded} min"


def collect_due_alerts(
    db: Session,
    *,
    now: datetime | None = None,
    alert_minutes_before: int = DEFAULT_ALERT_MINUTES_BEFORE,
) -> list[DueNotificationAlert]:
    current = local_now(now)
    tz = current.tzinfo or ZoneInfo(app_settings.tz)
    today = current.date()
    lead_minutes = max(0, min(60, int(alert_minutes_before)))

    alerts: list[DueNotificationAlert] = []
    rules = _ensure_today_occurrences(db, today)
    recurring_task_ids = {rule.task_id for rule in rules}
    rules_by_id = {rule.id: rule for rule in rules}

    # 1. Lembretes avulsos com horário marcado para hoje
    tasks = (
        db.query(Task)
        .options(selectinload(Task.category))
        .filter(
            Task.is_project.is_(False),
            Task.is_reminder.is_(True),
            Task.status != TaskStatus.DONE,
            Task.due_at.is_not(None),
        )
        .all()
    )
    for task in tasks:
        if task.id in recurring_task_ids:
            continue
        local_due = _as_local(task.due_at, tz)
        if local_due.date() != today or _is_all_day(local_due):
            continue
        minutes_until = (local_due - current).total_seconds() / 60.0
        if -LATE_ALERT_GRACE_MINUTES <= minutes_until <= lead_minutes:
            when = _format_lead_label(minutes_until)
            time_label = local_due.strftime("%H:%M")
            lines = [
                f"⏰ <b>Lembrete {when} ({time_label})</b>",
                html.escape(task.title),
            ]
            if task.category:
                lines.append(f"<i>Categoria: {html.escape(task.category.name)}</i>")
            alerts.append(
                DueNotificationAlert(
                    dedup_base=f"reminder:{task.id}:{local_due.strftime('%Y-%m-%dT%H:%M')}",
                    kind="reminder_alert",
                    text="\n".join(lines),
                    reply_markup={
                        "inline_keyboard": [
                            [
                                {"text": "✅ Concluir", "callback_data": f"{NOTIFY_CALLBACK_PREFIX}done_task:{task.id}"},
                                {"text": "📅 Adiar p/ amanhã", "callback_data": f"{NOTIFY_CALLBACK_PREFIX}postpone_task:{task.id}"},
                            ]
                        ]
                    },
                )
            )

    # 2. Ocorrências recorrentes com horário para hoje
    today_occurrences = (
        db.query(TaskOccurrence)
        .filter(
            TaskOccurrence.completed.is_(False),
            TaskOccurrence.occurrence_date == today,
        )
        .all()
    )
    for occ in today_occurrences:
        rule = rules_by_id.get(occ.rule_id)
        if rule is None or rule.task is None or rule.task.is_project or not rule.task.is_reminder:
            continue
        base_task = rule.task
        if occ.due_override is not None:
            local_due = _as_local(occ.due_override, tz)
        elif base_task.due_at is not None:
            base_local = _as_local(base_task.due_at, tz)
            if _is_all_day(base_local):
                continue
            local_due = datetime.combine(today, base_local.timetz().replace(tzinfo=None), tzinfo=tz)
        else:
            continue

        if local_due.date() != today or _is_all_day(local_due):
            continue
        minutes_until = (local_due - current).total_seconds() / 60.0
        if -LATE_ALERT_GRACE_MINUTES <= minutes_until <= lead_minutes:
            when = _format_lead_label(minutes_until)
            time_label = local_due.strftime("%H:%M")
            title = occ.title_override or base_task.title
            lines = [
                f"⏰ <b>Lembrete recorrente {when} ({time_label})</b>",
                html.escape(title),
            ]
            alerts.append(
                DueNotificationAlert(
                    dedup_base=f"occ:{occ.id}:{local_due.strftime('%Y-%m-%dT%H:%M')}",
                    kind="reminder_alert",
                    text="\n".join(lines),
                    reply_markup={
                        "inline_keyboard": [
                            [
                                {"text": "✅ Concluir", "callback_data": f"{NOTIFY_CALLBACK_PREFIX}done_occ:{occ.id}"},
                                {"text": "📅 Adiar p/ amanhã", "callback_data": f"{NOTIFY_CALLBACK_PREFIX}postpone_occ:{occ.id}"},
                            ]
                        ]
                    },
                )
            )

    # 3. Blocos de tempo de hoje
    blocks = (
        db.query(TimeBlock)
        .options(selectinload(TimeBlock.task))
        .filter(TimeBlock.block_date == today)
        .order_by(TimeBlock.start_minute.asc(), TimeBlock.id.asc())
        .all()
    )
    if blocks:
        pomo_settings = get_or_create_settings(db)
        for block in blocks:
            if block.task is not None and block.task.status == TaskStatus.DONE:
                continue
            start_h, start_m = divmod(block.start_minute, 60)
            block_start = datetime.combine(today, time(start_h, start_m), tzinfo=tz)
            minutes_until = (block_start - current).total_seconds() / 60.0
            if -LATE_ALERT_GRACE_MINUTES <= minutes_until <= lead_minutes:
                when = _format_lead_label(minutes_until)
                start_s = format_minutes_to_hhmm(block.start_minute)
                end_s = format_minutes_to_hhmm(block.end_minute)
                title = block.title or (block.task.title if block.task else "Bloco de tempo")
                duration = max(1, block.end_minute - block.start_minute)
                planned_cycles, focus_min = calculate_time_block_pomodoro_plan(duration, pomo_settings)
                cycle_word = "ciclo" if planned_cycles == 1 else "ciclos"
                lines = [
                    f"🎯 <b>Bloco de tempo {when} ({start_s}–{end_s})</b>",
                    html.escape(title),
                    f"<i>Pomodoro: {planned_cycles} {cycle_word} de {focus_min} min</i>",
                ]
                reply_markup = None
                if block.task is not None and block.task.status != TaskStatus.DONE:
                    reply_markup = {
                        "inline_keyboard": [
                            [
                                {
                                    "text": "✅ Concluir tarefa",
                                    "callback_data": f"{NOTIFY_CALLBACK_PREFIX}done_task:{block.task.id}",
                                }
                            ]
                        ]
                    }
                alerts.append(
                    DueNotificationAlert(
                        dedup_base=f"block:{block.id}:{today.isoformat()}:{block.start_minute}",
                        kind="time_block_alert",
                        text="\n".join(lines),
                        reply_markup=reply_markup,
                    )
                )

    return alerts


def _already_sent(db: Session, dedup_key: str) -> bool:
    return (
        db.query(TelegramNotificationLog.id)
        .filter(TelegramNotificationLog.dedup_key == dedup_key)
        .first()
        is not None
    )


def _record_sent(db: Session, dedup_key: str, kind: str, sent_at: datetime) -> None:
    db.add(TelegramNotificationLog(dedup_key=dedup_key, kind=kind, sent_at=sent_at))
    try:
        db.commit()
    except IntegrityError:
        db.rollback()


def _prune_old_logs(db: Session, now_utc: datetime) -> None:
    cutoff = now_utc - timedelta(days=LOG_RETENTION_DAYS)
    deleted = (
        db.query(TelegramNotificationLog)
        .filter(TelegramNotificationLog.sent_at < cutoff)
        .delete(synchronize_session=False)
    )
    if deleted:
        db.commit()


async def run_telegram_notification_tick(
    db: Session,
    client: Any,
    config: TelegramNotificationConfig,
    *,
    now: datetime | None = None,
) -> int:
    """Executa um ciclo do agendador de notificações e retorna quantas mensagens foram enviadas."""
    if not config.allowed_user_ids:
        return 0

    current = local_now(now)
    now_utc = utc_now() if now is None else current.astimezone(utc_now().tzinfo)
    today = current.date()
    now_minute = current.hour * 60 + current.minute
    sent_count = 0

    # 1. Resumo matinal no horário configurado (com janela de 3h para tolerar reinício curto)
    if config.morning_summary_enabled:
        target_minute = parse_hhmm_minutes(config.morning_summary_time)
        if target_minute is not None and target_minute <= now_minute < target_minute + MORNING_WINDOW_MINUTES:
            pending_users = [
                uid
                for uid in sorted(config.allowed_user_ids)
                if not _already_sent(db, f"morning:{today.isoformat()}:user:{uid}")
            ]
            if pending_users:
                summary_text = format_morning_summary(db, now=current)
                for uid in pending_users:
                    dedup_key = f"morning:{today.isoformat()}:user:{uid}"
                    try:
                        await client.send_message(uid, summary_text)
                    except Exception as error:
                        logger.warning("Falha ao enviar resumo matinal no Telegram para user %s: %s", uid, error)
                        continue
                    _record_sent(db, dedup_key, "morning_summary", now_utc)
                    sent_count += 1

    # 2. Alertas de lembretes com horário e blocos de tempo
    if config.reminder_alerts_enabled:
        alerts = collect_due_alerts(
            db,
            now=current,
            alert_minutes_before=config.alert_minutes_before,
        )
        for alert in alerts:
            for uid in sorted(config.allowed_user_ids):
                dedup_key = f"{alert.dedup_base}:user:{uid}"
                if _already_sent(db, dedup_key):
                    continue
                try:
                    await client.send_message(uid, alert.text, reply_markup=alert.reply_markup)
                except Exception as error:
                    logger.warning("Falha ao enviar alerta no Telegram para user %s: %s", uid, error)
                    continue
                _record_sent(db, dedup_key, alert.kind, now_utc)
                sent_count += 1

    _prune_old_logs(db, now_utc)
    return sent_count


def execute_notification_action(
    db: Session,
    action: str,
    item_id: int,
    *,
    now: datetime | None = None,
) -> tuple[bool, str, str]:
    """Executa ação de botão inline de notificação.

    Retorna (ok, toast_curto, sufixo_html_para_mensagem).
    """
    current = local_now(now)
    tz = current.tzinfo or ZoneInfo(app_settings.tz)
    tomorrow = current.date() + timedelta(days=1)

    if action == "done_task":
        task = db.get(Task, item_id)
        if not task or task.is_project:
            return False, "Tarefa não encontrada.", "⚠️ Tarefa não encontrada."
        if task.status == TaskStatus.DONE:
            return True, "Já estava concluída.", "✅ Já concluída no Cortex."
        task.status = TaskStatus.DONE
        task.completed_at = utc_now()
        project_id = _resolve_task_project_id(db, task)
        if project_id is not None:
            db.flush()
            refresh_project_completion(db, project_id)
        db.commit()
        return True, "Tarefa concluída!", f"✅ Concluída no Cortex: <b>{html.escape(task.title)}</b>"

    if action == "postpone_task":
        task = db.get(Task, item_id)
        if not task or task.is_project:
            return False, "Tarefa não encontrada.", "⚠️ Tarefa não encontrada."
        if task.due_at is not None:
            local_due = _as_local(task.due_at, tz)
            preserved_time = local_due.timetz().replace(tzinfo=None)
        else:
            preserved_time = time(0, 0)
        task.due_at = datetime.combine(tomorrow, preserved_time, tzinfo=tz)
        task.auto_rescheduled_at = None
        task.auto_promoted_at = None
        db.commit()
        time_note = "" if preserved_time == time(0, 0) else f" às {preserved_time.strftime('%H:%M')}"
        return (
            True,
            f"Adiada para amanhã ({tomorrow.strftime('%d/%m')}).",
            f"📅 Adiada para amanhã ({tomorrow.strftime('%d/%m')}{time_note}): <b>{html.escape(task.title)}</b>",
        )

    if action == "done_occ":
        occ = db.get(TaskOccurrence, item_id)
        if not occ:
            return False, "Ocorrência não encontrada.", "⚠️ Ocorrência não encontrada."
        occ.completed = True
        db.commit()
        return True, "Ocorrência concluída!", "✅ Ocorrência marcada como concluída no Cortex."

    if action == "postpone_occ":
        occ = db.get(TaskOccurrence, item_id)
        if not occ:
            return False, "Ocorrência não encontrada.", "⚠️ Ocorrência não encontrada."
        rule = db.get(RecurrenceRule, occ.rule_id)
        base_task = db.get(Task, rule.task_id) if rule else None
        preserved_time = time(0, 0)
        if occ.due_override is not None:
            preserved_time = _as_local(occ.due_override, tz).timetz().replace(tzinfo=None)
        elif base_task is not None and base_task.due_at is not None:
            preserved_time = _as_local(base_task.due_at, tz).timetz().replace(tzinfo=None)
        occ.due_override = datetime.combine(tomorrow, preserved_time, tzinfo=tz)
        db.commit()
        time_note = "" if preserved_time == time(0, 0) else f" às {preserved_time.strftime('%H:%M')}"
        return (
            True,
            f"Adiada para amanhã ({tomorrow.strftime('%d/%m')}).",
            f"📅 Ocorrência adiada para amanhã ({tomorrow.strftime('%d/%m')}{time_note}).",
        )

    return False, "Ação inválida.", "⚠️ Ação inválida."
