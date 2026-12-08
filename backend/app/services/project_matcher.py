from datetime import datetime
import difflib
import re
import unicodedata

from backend.app.schemas.capture import AIResponse, DirectoryPreview, SubtaskPreview, TaskPreview

PROJECT_PREFIXES = ("projeto ", "projetos ")
DIRECTORY_PREFIXES = ("secao ", "secoes ", "diretorio ", "diretorios ", "pasta ", "pastas ")
CATEGORY_PALETTE = (
    "#4F46E5",
    "#0284C7",
    "#0D9488",
    "#16A34A",
    "#CA8A04",
    "#EA580C",
    "#DC2626",
    "#9333EA",
    "#DB2777",
)


def pick_category_color(name: str) -> str:
    seed = sum(ord(ch) for ch in name.strip().casefold())
    return CATEGORY_PALETTE[seed % len(CATEGORY_PALETTE)]


def _strip_accents(value: str) -> str:
    normalized = unicodedata.normalize("NFKD", value.strip().lower())
    return "".join(ch for ch in normalized if not unicodedata.combining(ch))


def _collapse_spaces(value: str) -> str:
    cleaned = re.sub(r"[-_/]+", " ", value)
    return " ".join(cleaned.split())


def _singularize_tokens(value: str) -> str:
    tokens = []
    for token in value.split():
        if len(token) > 3 and token.endswith("s"):
            tokens.append(token[:-1])
        else:
            tokens.append(token)
    return " ".join(tokens)


def normalize_structure_name(name: str, prefixes: tuple[str, ...] = ()) -> str:
    base = _collapse_spaces(_strip_accents(name))
    for prefix in prefixes:
        if base.startswith(prefix) and len(base) > len(prefix):
            base = base[len(prefix):].strip()
            break
    return _singularize_tokens(base)


def _extract_numbers(value: str) -> list[str]:
    return re.findall(r"\d+", value)


def match_structure_name(
    proposed: str,
    existing_names: list[str],
    prefixes: tuple[str, ...] = (),
    threshold: float = 0.84,
) -> str | None:
    if not proposed or not proposed.strip() or not existing_names:
        return None

    proposed_raw = _collapse_spaces(_strip_accents(proposed))
    proposed_core = normalize_structure_name(proposed, prefixes)
    proposed_compact = proposed_core.replace(" ", "")
    proposed_numbers = _extract_numbers(proposed_core)

    for existing in existing_names:
        existing_raw = _collapse_spaces(_strip_accents(existing))
        existing_core = normalize_structure_name(existing, prefixes)
        if (
            proposed_raw == existing_raw
            or proposed_core == existing_core
            or (proposed_compact and proposed_compact == existing_core.replace(" ", ""))
        ):
            return existing

    if len(proposed_core) < 5:
        return None

    best_name: str | None = None
    best_score = 0.0
    for existing in existing_names:
        existing_core = normalize_structure_name(existing, prefixes)
        if len(existing_core) < 5:
            continue
        if proposed_numbers != _extract_numbers(existing_core):
            continue
        score = difflib.SequenceMatcher(None, proposed_core, existing_core).ratio()
        if score > best_score:
            best_score = score
            best_name = existing

    if best_name and best_score >= threshold:
        return best_name
    return None


def match_project_name(proposed: str, existing_names: list[str]) -> str | None:
    return match_structure_name(proposed, existing_names, prefixes=PROJECT_PREFIXES)


def match_directory_name(proposed: str, existing_names: list[str]) -> str | None:
    return match_structure_name(proposed, existing_names, prefixes=DIRECTORY_PREFIXES)


def reconcile_project_hierarchy(
    response: AIResponse,
    existing_projects: list[dict] | None = None,
    default_reminder_due: datetime | None = None,
) -> AIResponse:
    project_records = existing_projects or []
    existing_names = [item["name"] for item in project_records if item.get("name")]
    existing_dirs_by_project: dict[str, list[str]] = {
        item["name"]: list(item.get("directories") or [])
        for item in project_records
        if item.get("name")
    }
    explicit_new_projects: list[str] = []
    cleaned_tasks: list[TaskPreview] = []

    for task in response.tasks:
        if task.category and task.category != "Sem categoria" and not task.category_color:
            task.category_color = pick_category_color(task.category)
        if task.is_project:
            task.project_name = None
            task.directory_name = None
            task.is_reminder = False
            task.item_type = "project"
            if not task.project_color:
                task.project_color = pick_category_color(task.title)
            matched_existing = match_project_name(task.title, existing_names)
            if matched_existing:
                task.title = matched_existing
            else:
                matched_new = match_project_name(task.title, explicit_new_projects)
                if matched_new:
                    continue
                explicit_new_projects.append(task.title)
        cleaned_tasks.append(task)

    dated_reminders_by_title: dict[str, TaskPreview] = {}
    for task in cleaned_tasks:
        if (
            not task.is_project
            and not task.project_name
            and task.due_at is not None
            and not match_project_name(task.title, existing_names)
            and not match_project_name(task.title, explicit_new_projects)
        ):
            dated_reminders_by_title.setdefault(task.title, task)

    if dated_reminders_by_title:
        reminder_titles = list(dated_reminders_by_title.keys())
        folded_tasks: list[TaskPreview] = []
        for task in cleaned_tasks:
            if (
                not task.is_project
                and task.project_name
                and not task.recurrence
                and not match_project_name(task.project_name, existing_names)
                and not match_project_name(task.project_name, explicit_new_projects)
            ):
                matched_reminder_title = match_project_name(task.project_name, reminder_titles)
                if matched_reminder_title:
                    parent_reminder = dated_reminders_by_title[matched_reminder_title]
                    existing_subtask_titles = {
                        sub.title.strip().casefold() for sub in parent_reminder.subtasks
                    }
                    if task.title.strip().casefold() not in existing_subtask_titles:
                        parent_reminder.subtasks.append(
                            SubtaskPreview(title=task.title, completed=False)
                        )
                    continue
            folded_tasks.append(task)
        cleaned_tasks = folded_tasks

    implicit_new_projects: dict[str, TaskPreview] = {}

    def resolve_or_register_project(
        raw_project_name: str,
        fallback_category: str | None = "Sem categoria",
        fallback_color: str | None = None,
    ) -> str:
        matched_existing = match_project_name(raw_project_name, existing_names)
        if matched_existing:
            return matched_existing
        matched_explicit = match_project_name(raw_project_name, explicit_new_projects)
        if matched_explicit:
            return matched_explicit
        matched_implicit = match_project_name(raw_project_name, list(implicit_new_projects.keys()))
        if matched_implicit:
            return matched_implicit

        clean_title = " ".join(raw_project_name.strip().split())
        cat_name = fallback_category or "Sem categoria"
        cat_color = fallback_color or (
            pick_category_color(cat_name) if cat_name != "Sem categoria" else None
        )
        implicit_new_projects[clean_title] = TaskPreview(
            title=clean_title,
            description="",
            category=cat_name,
            category_color=cat_color,
            project_color=pick_category_color(clean_title),
            item_type="project",
            is_project=True,
            is_reminder=False,
            priority="média",
            status="A fazer",
        )
        return clean_title

    single_new_project = explicit_new_projects[0] if len(explicit_new_projects) == 1 else None

    for task in cleaned_tasks:
        if task.is_project:
            continue

        if task.recurrence is not None:
            task.project_name = None
            task.directory_name = None
            task.is_reminder = True
            task.item_type = "reminder"

        if not task.project_name and task.directory_name:
            matching_projects = [
                proj_name
                for proj_name, dir_names in existing_dirs_by_project.items()
                if match_directory_name(task.directory_name, dir_names)
            ]
            if len(matching_projects) == 1:
                task.project_name = matching_projects[0]
            elif single_new_project:
                task.project_name = single_new_project
            else:
                task.directory_name = None

        if not task.project_name and task.item_type == "task":
            if single_new_project:
                task.project_name = single_new_project
            elif task.category and task.category != "Sem categoria":
                if not (task.due_at or task.recurrence or task.invalid_date):
                    task.project_name = task.category
                else:
                    task.is_reminder = True
                    task.item_type = "reminder"
            elif not (task.due_at or task.recurrence or task.invalid_date):
                task.project_name = "Geral"
            else:
                task.is_reminder = True
                task.item_type = "reminder"

        if task.project_name:
            resolved_project = resolve_or_register_project(
                task.project_name,
                fallback_category=task.category,
                fallback_color=task.category_color,
            )
            task.project_name = resolved_project
            task.is_reminder = False
            task.item_type = "task"

            if task.directory_name:
                known_dirs = existing_dirs_by_project.get(resolved_project, [])
                matched_dir = match_directory_name(task.directory_name, known_dirs)
                task.directory_name = matched_dir or " ".join(task.directory_name.strip().split())
        else:
            task.is_reminder = True
            task.item_type = "reminder"
            task.directory_name = None
            if default_reminder_due and task.due_at is None and task.invalid_date is None:
                task.due_at = default_reminder_due

    task_dir_pairs = {
        (task.project_name.casefold(), task.directory_name.casefold())
        for task in cleaned_tasks
        if not task.is_project and task.project_name and task.directory_name
    }

    reconciled_directories: list[DirectoryPreview] = []
    seen_dir_pairs: set[tuple[str, str]] = set()
    for directory in response.directories:
        fallback_cat = "Sem categoria"
        resolved_project = resolve_or_register_project(directory.project_name, fallback_category=fallback_cat)
        known_dirs = existing_dirs_by_project.get(resolved_project, [])
        matched_dir = match_directory_name(directory.name, known_dirs)
        if matched_dir:
            continue
        clean_dir_name = " ".join(directory.name.strip().split())
        if not clean_dir_name:
            continue
        pair = (resolved_project.casefold(), clean_dir_name.casefold())
        if pair in task_dir_pairs or pair in seen_dir_pairs:
            continue
        seen_dir_pairs.add(pair)
        reconciled_directories.append(
            DirectoryPreview(project_name=resolved_project, name=clean_dir_name)
        )

    has_linked_items_for_existing = {
        task.project_name
        for task in cleaned_tasks
        if not task.is_project and task.project_name in existing_dirs_by_project
    } | {
        directory.project_name
        for directory in reconciled_directories
        if directory.project_name in existing_dirs_by_project
    } | {
        match_project_name(directory.project_name, existing_names)
        for directory in response.directories
        if match_project_name(directory.project_name, existing_names)
    }
    if has_linked_items_for_existing:
        cleaned_tasks = [
            task
            for task in cleaned_tasks
            if not (task.is_project and task.title in has_linked_items_for_existing)
        ]

    final_tasks = [*implicit_new_projects.values(), *cleaned_tasks]
    for task in final_tasks:
        if task.is_project or task.project_name:
            task.category = None
            task.category_color = None
    return AIResponse(
        tasks=final_tasks,
        directories=reconciled_directories,
        time_blocks=response.time_blocks,
    )
