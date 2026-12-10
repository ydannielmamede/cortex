"""Carrega a rotina semanal pessoal (blocos de rotina, orientações de dia e marcos recorrentes) no Cortex.

Idempotente: pode ser executado mais de uma vez sem duplicar blocos, notas ou lembretes.

Exemplos de uso:
  Docker Compose (volume cortex_data):
    docker compose exec app python scripts/seed_routine.py

  Ambiente local:
    .venv/bin/python scripts/seed_routine.py
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date, datetime, time, timedelta
from pathlib import Path
import sys
from zoneinfo import ZoneInfo

REPO_ROOT = Path(__file__).resolve().parents[1]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from sqlalchemy.orm import Session

from backend.app.core.config import settings
from backend.app.db.session import SessionLocal
from backend.app.models.models import (
    Category,
    RecurrenceRule,
    RoutineBlock,
    RoutineDayNote,
    Task,
    TaskPriority,
    TaskStatus,
)
from backend.app.schemas.recurrence import RecurrenceRuleIn
from backend.app.services.recurrence import create_recurrence_rule, generate_occurrences
from backend.app.services.routine import DEFAULT_ROUTINE_HORIZON_DAYS, apply_routine_horizon, format_weekdays
from backend.app.services.task_ordering import append_task_to_column
from backend.app.services.task_scheduling import local_now

ROUTINE_CATEGORY_NAME = "Rotina"
ROUTINE_CATEGORY_COLOR = "#0EA5E9"


def _hm(hour: int, minute: int = 0) -> int:
    return hour * 60 + minute


WEEKDAYS = [1, 2, 3, 4, 5]
SATURDAY = [6]
SUNDAY = [7]

ROUTINE_BLOCKS_SPEC: list[dict] = [
    # Segunda a sexta
    {"title": "Acordar e café da manhã", "weekdays": WEEKDAYS, "start": _hm(7, 30), "end": _hm(8, 30), "color": "#16A34A", "notes": None},
    {"title": "Academia, deslocamento e banho", "weekdays": WEEKDAYS, "start": _hm(8, 30), "end": _hm(9, 45), "color": "#EA580C", "notes": None},
    {"title": "Projetos pessoais", "weekdays": WEEKDAYS, "start": _hm(9, 45), "end": _hm(11, 15), "color": "#6366F1", "notes": None},
    {"title": "Pausa", "weekdays": WEEKDAYS, "start": _hm(11, 15), "end": _hm(11, 25), "color": "#14B8A6", "notes": "Pausa rápida de 10 minutos"},
    {"title": "Faculdade EAD", "weekdays": WEEKDAYS, "start": _hm(11, 25), "end": _hm(12, 25), "color": "#0284C7", "notes": None},
    {"title": "Margem livre e preparação", "weekdays": WEEKDAYS, "start": _hm(12, 25), "end": _hm(13, 0), "color": "#14B8A6", "notes": None},
    {"title": "Almoço", "weekdays": WEEKDAYS, "start": _hm(13, 0), "end": _hm(13, 40), "color": "#16A34A", "notes": None},
    {"title": "Curso técnico", "weekdays": WEEKDAYS, "start": _hm(14, 0), "end": _hm(18, 0), "color": "#0284C7", "notes": "Senac"},
    {"title": "Curso Full Stack", "weekdays": WEEKDAYS, "start": _hm(18, 0), "end": _hm(21, 0), "color": "#0284C7", "notes": "Senac"},
    {"title": "Deslocamento para casa", "weekdays": WEEKDAYS, "start": _hm(21, 0), "end": _hm(21, 25), "color": "#64748B", "notes": None},
    {"title": "Jantar e higiene", "weekdays": WEEKDAYS, "start": _hm(21, 25), "end": _hm(22, 10), "color": "#16A34A", "notes": None},
    {"title": "Jogos, séries ou lazer", "weekdays": WEEKDAYS, "start": _hm(22, 10), "end": _hm(22, 45), "color": "#9333EA", "notes": None},
    {"title": "Desaceleração e preparação para dormir", "weekdays": WEEKDAYS, "start": _hm(22, 45), "end": _hm(23, 30), "color": "#9333EA", "notes": None},
    # Sábado
    {"title": "Acordar e café da manhã", "weekdays": SATURDAY, "start": _hm(7, 30), "end": _hm(8, 30), "color": "#16A34A", "notes": None},
    {"title": "Academia e banho", "weekdays": SATURDAY, "start": _hm(8, 30), "end": _hm(9, 45), "color": "#EA580C", "notes": None},
    {"title": "Projetos pessoais", "weekdays": SATURDAY, "start": _hm(10, 0), "end": _hm(12, 0), "color": "#6366F1", "notes": None},
    {"title": "Faculdade EAD", "weekdays": SATURDAY, "start": _hm(12, 0), "end": _hm(13, 0), "color": "#0284C7", "notes": None},
    {"title": "Almoço, lazer e passeios", "weekdays": SATURDAY, "start": _hm(13, 0), "end": _hm(18, 0), "color": "#9333EA", "notes": "13h00 em diante — tempo livre"},
    # Domingo
    {"title": "Organização semanal", "weekdays": SUNDAY, "start": _hm(20, 0), "end": _hm(20, 30), "color": "#CA8A04", "notes": "20–30 minutos de organização semanal à noite"},
]

ROUTINE_DAY_NOTES_SPEC: dict[int, str] = {
    6: "A partir das 13h00: almoço, lazer e passeios.",
    7: "Dia livre para descanso, jogos, filmes e passeios. Sem academia e sem estudos obrigatórios.",
}

PUNCTUAL_REMINDERS_SPEC: list[dict] = [
    {
        "title": "Saída para o Senac",
        "description": "Marco da rotina semanal — saída às 13h50 para o curso técnico.",
        "weekdays": WEEKDAYS,
        "hour": 13,
        "minute": 50,
        "priority": TaskPriority.HIGH,
        "estimated_minutes": 10,
    },
    {
        "title": "Dormir",
        "description": "Horário alvo para dormir após a desaceleração noturna.",
        "weekdays": WEEKDAYS,
        "hour": 23,
        "minute": 30,
        "priority": TaskPriority.MEDIUM,
        "estimated_minutes": 0,
    },
    {
        "title": "Organização semanal",
        "description": "20–30 minutos de organização semanal à noite (revisar semana, projetos e prioridades).",
        "weekdays": SUNDAY,
        "hour": 20,
        "minute": 0,
        "priority": TaskPriority.MEDIUM,
        "estimated_minutes": 30,
    },
]


@dataclass(frozen=True)
class SeedRoutineSummary:
    routine_blocks_created: int
    day_notes_upserted: int
    reminders_created: int
    applied_dates: int
    time_blocks_created: int


def _next_matching_date(start: date, weekdays: list[int]) -> date:
    allowed = set(weekdays)
    candidate = start
    for _ in range(7):
        if candidate.isoweekday() in allowed:
            return candidate
        candidate += timedelta(days=1)
    return start


def seed_personal_routine(
    db: Session,
    *,
    today: date | None = None,
    horizon_days: int = DEFAULT_ROUTINE_HORIZON_DAYS,
) -> SeedRoutineSummary:
    base_date = today or local_now().date()
    tz = ZoneInfo(settings.tz)

    # 1. Blocos da rotina semanal
    routine_blocks_created = 0
    for item in ROUTINE_BLOCKS_SPEC:
        weekdays_str = format_weekdays(item["weekdays"])
        existing = (
            db.query(RoutineBlock)
            .filter(
                RoutineBlock.title == item["title"],
                RoutineBlock.weekdays == weekdays_str,
                RoutineBlock.start_minute == item["start"],
                RoutineBlock.end_minute == item["end"],
            )
            .first()
        )
        if existing is None:
            db.add(
                RoutineBlock(
                    title=item["title"],
                    weekdays=weekdays_str,
                    start_minute=item["start"],
                    end_minute=item["end"],
                    color=item["color"],
                    notes=item["notes"],
                    is_active=True,
                )
            )
            routine_blocks_created += 1

    # 2. Orientações dos dias (sábado e domingo)
    day_notes_upserted = 0
    for weekday, note_text in ROUTINE_DAY_NOTES_SPEC.items():
        existing_note = db.get(RoutineDayNote, weekday)
        if existing_note is None:
            db.add(RoutineDayNote(weekday=weekday, note=note_text))
            day_notes_upserted += 1
        elif existing_note.note != note_text:
            existing_note.note = note_text
            day_notes_upserted += 1

    # 3. Categoria "Rotina" (exclusiva de lembretes) + marcos pontuais recorrentes
    category = db.query(Category).filter(Category.name == ROUTINE_CATEGORY_NAME).first()
    if category is None:
        category = Category(name=ROUTINE_CATEGORY_NAME, color=ROUTINE_CATEGORY_COLOR)
        db.add(category)
        db.flush()

    reminders_created = 0
    for spec in PUNCTUAL_REMINDERS_SPEC:
        reminder = (
            db.query(Task)
            .filter(
                Task.is_reminder.is_(True),
                Task.category_id == category.id,
                Task.title == spec["title"],
            )
            .first()
        )
        first_date = _next_matching_date(base_date, spec["weekdays"])
        due_dt = datetime.combine(first_date, time(spec["hour"], spec["minute"]), tzinfo=tz)

        if reminder is None:
            reminder = Task(
                title=spec["title"],
                description=spec["description"],
                category_id=category.id,
                is_project=False,
                is_reminder=True,
                priority=spec["priority"],
                due_at=due_dt,
                estimated_minutes=spec["estimated_minutes"],
                status=TaskStatus.TODO,
            )
            db.add(reminder)
            db.flush()
            append_task_to_column(db, reminder)
            reminders_created += 1

        rule = (
            db.query(RecurrenceRule)
            .filter(RecurrenceRule.task_id == reminder.id)
            .first()
        )
        if rule is None:
            create_recurrence_rule(
                db,
                reminder.id,
                RecurrenceRuleIn(
                    kind="weekdays",
                    interval=1,
                    weekdays=spec["weekdays"],
                    start_date=first_date,
                    end_date=None,
                ),
                base_date,
                commit=False,
            )
        else:
            generate_occurrences(db, rule, base_date, commit=False)

    db.flush()

    # 4. Aplicar rotina na agenda do dia (hoje + próximos 14 dias)
    apply_result = apply_routine_horizon(
        db,
        base_date,
        horizon_days=horizon_days,
        force=True,
        commit=False,
    )
    db.commit()

    return SeedRoutineSummary(
        routine_blocks_created=routine_blocks_created,
        day_notes_upserted=day_notes_upserted,
        reminders_created=reminders_created,
        applied_dates=apply_result.applied_dates,
        time_blocks_created=apply_result.created_blocks,
    )


def main() -> int:
    db = SessionLocal()
    try:
        summary = seed_personal_routine(db)
    finally:
        db.close()

    print("Rotina pessoal aplicada com sucesso no Cortex:")
    print(f"  • Blocos de rotina criados: {summary.routine_blocks_created}")
    print(f"  • Orientações de dia gravadas: {summary.day_notes_upserted}")
    print(f"  • Marcos recorrentes criados: {summary.reminders_created}")
    print(f"  • Dias preenchidos na aba Dia: {summary.applied_dates}")
    print(f"  • Blocos de tempo criados na agenda: {summary.time_blocks_created}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
