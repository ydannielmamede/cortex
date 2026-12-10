"""Limpeza em lote de lembretes, tarefas, blocos de tempo (e itens opcionais) do Cortex.

Exemplos de uso:
  Local (padrão: apaga lembretes, tarefas e blocos de tempo; mantém projetos e configs):
    .venv/bin/python scripts/clear_data.py

  Docker:
    docker compose exec app python scripts/clear_data.py

  Incluindo projetos (e diretórios):
    docker compose exec app python scripts/clear_data.py --include-projects

  Simulação sem alterar o banco:
    .venv/bin/python scripts/clear_data.py --dry-run

  Limpar tudo (lembretes, tarefas, blocos, projetos, categorias e histórico Pomodoro):
    docker compose exec app python scripts/clear_data.py --all
"""

from __future__ import annotations

import argparse
from pathlib import Path
import sys
from typing import Callable, Sequence

REPO_ROOT = Path(__file__).resolve().parents[1]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from backend.app.core.config import settings
from backend.app.db.session import SessionLocal
from backend.app.services.data_cleanup import (
    CONFIRM_PHRASE,
    DataCleanupScope,
    DataCounts,
    clear_cortex_data,
    create_sqlite_backup,
    get_data_summary,
)


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description=(
            "Apaga em lote lembretes, tarefas e blocos de tempo do Cortex. "
            "Integrações, ajustes do Pomodoro e templates de projeto são sempre preservados."
        )
    )
    parser.add_argument(
        "--include-projects",
        action="store_true",
        help="Apaga também projetos e seus tópicos/diretórios (inclui tarefas vinculadas).",
    )
    parser.add_argument(
        "--include-categories",
        action="store_true",
        help="Apaga também categorias de lembretes.",
    )
    parser.add_argument(
        "--include-pomodoro",
        action="store_true",
        help="Apaga também o histórico de sessões Pomodoro (mantém configurações).",
    )
    parser.add_argument(
        "--all",
        action="store_true",
        help="Inclui lembretes, tarefas, blocos de tempo, projetos, categorias e histórico Pomodoro.",
    )
    parser.add_argument(
        "--keep-reminders",
        action="store_true",
        help="Mantém lembretes (e suas recorrências).",
    )
    parser.add_argument(
        "--keep-tasks",
        action="store_true",
        help="Mantém tarefas de projeto (ignorado se --include-projects ou --all for usado).",
    )
    parser.add_argument(
        "--keep-time-blocks",
        action="store_true",
        help="Mantém blocos de tempo livres (blocos ligados a itens apagados ainda são removidos).",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Mostra o que seria apagado sem fazer backup nem alterar o banco.",
    )
    parser.add_argument(
        "--no-backup",
        action="store_true",
        help="Pula a geração de backup consistente via sqlite3.Connection.backup().",
    )
    parser.add_argument(
        "--backup-dir",
        type=Path,
        default=None,
        help="Diretório opcional para salvar o backup antes da limpeza.",
    )
    parser.add_argument(
        "-y",
        "--yes",
        action="store_true",
        help="Confirma automaticamente sem pedir digitação interativa.",
    )
    return parser


def resolve_scope(args: argparse.Namespace) -> DataCleanupScope:
    if args.all:
        return DataCleanupScope(
            reminders=True,
            tasks=True,
            time_blocks=True,
            projects=True,
            categories=True,
            pomodoro_sessions=True,
        ).normalized()

    return DataCleanupScope(
        reminders=not args.keep_reminders,
        tasks=not args.keep_tasks,
        time_blocks=not args.keep_time_blocks,
        projects=bool(args.include_projects),
        categories=bool(args.include_categories),
        pomodoro_sessions=bool(args.include_pomodoro),
    ).normalized()


def _format_plan(counts: DataCounts, scope: DataCleanupScope) -> str:
    rows = [
        ("Lembretes", counts.reminders, scope.reminders),
        ("Tarefas de projeto", counts.tasks, scope.tasks),
        ("Blocos de tempo", counts.time_blocks, scope.time_blocks),
        ("Projetos (e tópicos)", counts.projects, scope.projects),
        ("Categorias", counts.categories, scope.categories),
        ("Histórico Pomodoro", counts.pomodoro_sessions, scope.pomodoro_sessions),
    ]
    lines = ["Resumo atual no banco:"]
    for label, amount, will_delete in rows:
        action = "APAGAR" if will_delete else "manter"
        lines.append(f"  - {label}: {amount} [{action}]")
    lines.append("Sempre preservados: integrações (IA/Telegram/Calendário), ajustes do Pomodoro e templates de projeto.")
    return "\n".join(lines)


def _format_deleted(deleted: DataCounts) -> str:
    parts = [
        f"lembretes={deleted.reminders}",
        f"tarefas={deleted.tasks}",
        f"blocos_de_tempo={deleted.time_blocks}",
        f"projetos={deleted.projects}",
        f"diretorios={deleted.directories}",
        f"subtarefas={deleted.subtasks}",
        f"regras_recorrencia={deleted.recurrence_rules}",
        f"ocorrencias={deleted.task_occurrences}",
        f"categorias={deleted.categories}",
        f"sessoes_pomodoro={deleted.pomodoro_sessions}",
    ]
    return "Limpeza concluída: " + ", ".join(parts)


def run_cli(
    argv: Sequence[str] | None = None,
    *,
    session_factory=SessionLocal,
    database_url: str | None = None,
    input_fn: Callable[[str], str] = input,
    output_fn: Callable[[str], None] = print,
) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    scope = resolve_scope(args)

    if not scope.has_any_selected():
        output_fn("Nenhum tipo de dado foi selecionado para apagar. Nada foi alterado.")
        return 1

    with session_factory() as db:
        summary = get_data_summary(db)

    output_fn(_format_plan(summary, scope))

    if args.dry_run:
        output_fn("Modo --dry-run ativo: nenhuma alteração foi feita.")
        return 0

    if not args.yes:
        typed = input_fn(f"\nDigite {CONFIRM_PHRASE} para confirmar a exclusão: ").strip().upper()
        if typed != CONFIRM_PHRASE:
            output_fn("Operação cancelada. Nenhum dado foi apagado.")
            return 1

    target_database_url = database_url if database_url is not None else settings.database_url
    if not args.no_backup:
        backup_path = create_sqlite_backup(target_database_url, backup_dir=args.backup_dir)
        if backup_path is not None:
            output_fn(f"Backup consistente criado em: {backup_path}")

    with session_factory() as db:
        deleted = clear_cortex_data(db, scope)

    output_fn(_format_deleted(deleted))
    return 0


def main() -> None:
    raise SystemExit(run_cli())


if __name__ == "__main__":
    main()
