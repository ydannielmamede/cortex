from datetime import datetime
from zoneinfo import ZoneInfo

from backend.app.schemas.capture import DateReference, InvalidDatePreview, RecurrencePreview, TaskPreview
from backend.app.services.capture_dates import resolve_task_dates


TZ = ZoneInfo("America/Belem")
NOW = datetime(2026, 12, 3, 10, 0, tzinfo=TZ)


def task(**values):
    return TaskPreview(
        title="Ação",
        category="Casa",
        priority="média",
        **values,
    )


def test_past_pending_action_is_scheduled_for_today():
    item = task(date_reference=DateReference(expression="ontem", type="past"))

    resolve_task_dates([item], NOW, "America/Belem")

    assert item.due_at == datetime(2026, 12, 3, 0, 0, tzinfo=TZ)


def test_past_pending_action_keeps_explicit_time_on_today():
    item = task(date_reference=DateReference(expression="ontem às 14h", type="past"))

    resolve_task_dates([item], NOW, "America/Belem")

    assert item.due_at == datetime(2026, 12, 3, 14, 0, tzinfo=TZ)


def test_past_type_does_not_override_a_future_date_expression():
    item = task(date_reference=DateReference(expression="amanhã", type="past"))

    resolve_task_dates([item], NOW, "America/Belem")

    assert item.due_at == datetime(2026, 12, 4, 0, 0, tzinfo=TZ)


def test_future_type_does_not_override_a_past_pending_date_expression():
    item = task(date_reference=DateReference(expression="ontem", type="future"))

    resolve_task_dates([item], NOW, "America/Belem")

    assert item.due_at == datetime(2026, 12, 3, 0, 0, tzinfo=TZ)


def test_future_date_with_exact_time_is_resolved_deterministically():
    item = task(date_reference=DateReference(expression="amanhã às 14h", type="future"))

    resolve_task_dates([item], NOW, "America/Belem")

    assert item.due_at == datetime(2026, 12, 4, 14, 0, tzinfo=TZ)


def test_day_of_month_without_month_uses_the_next_matching_date():
    item = task(date_reference=DateReference(expression="dia 15", type="future"))

    resolve_task_dates([item], NOW, "America/Belem")

    assert item.due_at == datetime(2026, 12, 15, 0, 0, tzinfo=TZ)


def test_numeric_date_without_year_uses_next_occurrence_even_when_type_says_past():
    item = task(date_reference=DateReference(expression="12/03", type="past"))

    resolve_task_dates([item], NOW, "America/Belem")

    assert item.due_at == datetime(2027, 3, 12, 0, 0, tzinfo=TZ)


def test_date_range_uses_start_as_deadline_and_preserves_end_in_description():
    item = task(date_reference=DateReference(expression="20 a 27 de dezembro", type="future"))

    resolve_task_dates([item], NOW, "America/Belem")

    assert item.due_at == datetime(2026, 12, 20, 0, 0, tzinfo=TZ)
    assert "27 de dezembro" in item.description


def test_weekday_in_next_week_does_not_resolve_to_current_week():
    item = task(date_reference=DateReference(expression="quinta-feira da semana que vem", type="future"))
    now = datetime(2026, 12, 1, 10, 0, tzinfo=TZ)

    resolve_task_dates([item], now, "America/Belem")

    assert item.due_at == datetime(2026, 12, 10, 0, 0, tzinfo=TZ)


def test_time_without_a_date_does_not_create_a_deadline():
    item = task(date_reference=DateReference(expression="às 14h", type="future"))

    resolve_task_dates([item], NOW, "America/Belem")

    assert item.due_at is None


def test_day_period_does_not_create_default_time():
    item = task(date_reference=DateReference(expression="depois de amanhã de manhã", type="future"))

    resolve_task_dates([item], NOW, "America/Belem")

    assert item.due_at == datetime(2026, 12, 5, 0, 0, tzinfo=TZ)


def test_invalid_date_is_kept_as_expression_without_due_date():
    item = task(
        date_reference=DateReference(),
        invalid_date=InvalidDatePreview(expression="31 de novembro às 25h"),
    )

    resolve_task_dates([item], NOW, "America/Belem")

    assert item.due_at is None
    assert item.invalid_date.expression == "31 de novembro às 25h"


def test_invalid_date_and_time_are_flagged_even_if_the_model_omits_invalid_date():
    item = task(
        date_reference=DateReference(
            expression="reunião 31 de novembro às 25h",
            type="future",
        ),
    )

    resolve_task_dates([item], NOW, "America/Belem")

    assert item.due_at is None
    assert item.invalid_date.expression == "reunião 31 de novembro às 25h"


def test_unrecognized_date_is_kept_without_deadline_and_marked_for_manual_review():
    item = task(date_reference=DateReference(expression="algum dia qualquer", type="future"))

    resolve_task_dates([item], NOW, "America/Belem")

    assert item.due_at is None
    assert item.invalid_date.expression == "algum dia qualquer"


def test_weekly_recurrence_selects_nearest_future_weekday_and_keeps_days():
    item = task(
        date_reference=DateReference(expression="toda segunda, quarta e sexta às 6h", type="future"),
        recurrence=RecurrencePreview(
            frequency="weekly",
            weekdays=[1, 3, 5],
        ),
    )

    resolve_task_dates([item], NOW, "America/Belem")

    assert item.due_at == datetime(2026, 12, 4, 6, 0, tzinfo=TZ)
    assert item.recurrence.start_date.isoformat() == "2026-12-04"


def test_weekly_recurrence_uses_explicit_time_from_description_as_fallback():
    item = task(
        description="Natação às 19h toda terça e quinta.",
        recurrence=RecurrencePreview(frequency="weekly", weekdays=[2, 4]),
    )

    resolve_task_dates([item], NOW, "America/Belem")

    assert item.due_at == datetime(2026, 12, 3, 19, 0, tzinfo=TZ)


def test_monthly_day_31_skips_months_without_day_31():
    item = task(
        recurrence=RecurrencePreview(
            frequency="monthly",
            day_of_month=31,
        ),
    )
    now = datetime(2027, 2, 1, 10, 0, tzinfo=TZ)

    resolve_task_dates([item], now, "America/Belem")

    assert item.due_at == datetime(2027, 3, 31, 0, 0, tzinfo=TZ)
