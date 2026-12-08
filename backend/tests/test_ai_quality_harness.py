from backend.tests.ai_quality.cases import CASE_DIMENSIONS, CASES
from backend.tests.ai_quality.test_quality import (
    append_history_entry,
    build_history_entry,
    compute_quality_scores,
    load_last_history_entry,
    markdown_report,
    rounds_for,
)


def _case_by_id(case_id: str):
    return next(item for item in CASES if item.case_id == case_id)


def test_all_quality_cases_have_unique_ids_and_dimensions():
    ids = [item.case_id for item in CASES]
    assert len(ids) == len(set(ids))
    assert {"10", "11", "12", "13", "14", "15", "16", "17", "18", "19"}.issubset(set(ids))
    for item in CASES:
        assert item.case_id in CASE_DIMENSIONS
        assert len(item.criteria) > 0


def test_rounds_for_supports_quick_override_and_defaults(monkeypatch):
    monkeypatch.delenv("AI_QUALITY_ROUNDS", raising=False)
    assert rounds_for("5") == 10
    assert rounds_for("9") == 10
    assert rounds_for("10") == 5

    monkeypatch.setenv("AI_QUALITY_ROUNDS", "1")
    assert rounds_for("5") == 1
    assert rounds_for("10") == 1


def test_new_cases_criteria_validate_expected_outputs_offline():
    case10 = _case_by_id("10")
    output10 = {
        "tasks": [
            {
                "title": "Dentista",
                "is_reminder": True,
                "is_project": False,
                "project_name": None,
                "due_at": "2026-12-08T14:00:00-03:00",
            },
            {
                "title": "Escrever capítulo 2",
                "is_reminder": False,
                "is_project": False,
                "project_name": "TCC",
                "directory_name": "Escrita",
                "due_at": None,
            },
            {
                "title": "Aprender violão",
                "is_reminder": False,
                "is_project": True,
                "due_at": None,
                "subtasks": [],
            },
        ]
    }
    assert all(c.check(output10, {}, case10.text) for c in case10.criteria)

    case11 = _case_by_id("11")
    output11 = {
        "tasks": [
            {"title": "Criar migração Alembic", "is_reminder": False, "project_name": "Cortex", "directory_name": "Backend", "due_at": None},
            {"title": "Ajustar contraste no modo escuro", "is_reminder": False, "project_name": "Cortex", "directory_name": "Frontend", "due_at": None},
            {"title": "Comprar geladeira inox", "is_reminder": False, "project_name": "Casa Nova", "directory_name": "Cozinha", "due_at": None},
        ]
    }
    assert all(c.check(output11, {}, case11.text) for c in case11.criteria)

    case12 = _case_by_id("12")
    output12 = {
        "tasks": [
            {"title": "Viagem para o Chile", "is_project": True, "is_reminder": False, "due_at": None, "subtasks": []},
            {"title": "Emitir passagens", "is_project": False, "is_reminder": False, "project_name": "Viagem para o Chile", "directory_name": "Transporte"},
            {"title": "Cotar seguro viagem", "is_project": False, "is_reminder": False, "project_name": "Viagem para o Chile", "directory_name": "Transporte"},
            {"title": "Reservar hotel em Santiago", "is_project": False, "is_reminder": False, "project_name": "Viagem para o Chile", "directory_name": "Hospedagem"},
            {"title": "Pesquisar passeios no Atacama", "is_project": False, "is_reminder": False, "project_name": "Viagem para o Chile", "directory_name": "Hospedagem"},
        ]
    }
    assert all(c.check(output12, {}, case12.text) for c in case12.criteria)

    case13 = _case_by_id("13")
    output13 = {
        "tasks": [
            {"title": "Pagar conta de luz", "is_reminder": True, "is_project": False, "due_at": "2026-12-04T00:00:00-03:00", "category": "Finanças", "category_color": "#CA8A04"},
            {"title": "Ligar pro contador", "is_reminder": True, "is_project": False, "due_at": "2026-12-03T00:00:00-03:00", "category": "Finanças", "category_color": "#CA8A04"},
            {"title": "Horta em Casa", "is_reminder": False, "is_project": True, "due_at": None, "subtasks": [], "category": None},
        ]
    }
    assert all(c.check(output13, {}, case13.text) for c in case13.criteria)

    case14 = _case_by_id("14")
    output14 = {
        "tasks": [
            {
                "title": "Estudar JavaScript",
                "description": "Aprofundar conhecimentos na linguagem JavaScript.",
                "is_project": True,
                "is_reminder": False,
                "project_color": "#F7DF1E",
                "due_at": None,
                "subtasks": [],
            },
            {
                "title": "Estudar funções assíncronas",
                "description": "",
                "is_project": False,
                "is_reminder": False,
                "project_name": "Estudar JavaScript",
                "project_color": None,
                "due_at": None,
            },
            {
                "title": "Aprender TypeScript",
                "description": "Estudar tipagem estática em TypeScript.",
                "is_project": True,
                "is_reminder": False,
                "project_color": "#3178C6",
                "due_at": None,
                "subtasks": [],
            },
            {
                "title": "Horta orgânica",
                "description": "Montar e cuidar de uma horta orgânica.",
                "is_project": True,
                "is_reminder": False,
                "project_color": "#16A34A",
                "due_at": None,
                "subtasks": [],
            },
        ]
    }
    assert all(c.check(output14, {}, case14.text) for c in case14.criteria)

    case15 = _case_by_id("15")
    output15 = {
        "tasks": [
            {"title": "Consertar vazamento na pia", "eisenhower_quadrant": "Q1", "priority": "alta", "due_at": "2026-12-03T00:00:00-03:00"},
            {"title": "Estudar arquitetura limpa", "eisenhower_quadrant": "Q2", "q2_promote_days_before": 3, "priority": "média", "due_at": "2026-12-15T00:00:00-03:00"},
            {"title": "Delegar revisão de planilhas para o Lucas", "eisenhower_quadrant": "Q3", "priority": "média", "due_at": "2026-12-04T00:00:00-03:00"},
            {"title": "Baixar papel de parede novo", "eisenhower_quadrant": "Q4", "priority": "baixa", "due_at": None},
            {"title": "Comprar pilhas", "eisenhower_quadrant": None, "priority": "média", "due_at": "2026-12-04T00:00:00-03:00"},
            {"title": "Blog Pessoal", "is_project": True, "is_reminder": False, "eisenhower_quadrant": None, "due_at": None},
        ]
    }
    assert all(c.check(output15, {}, case15.text) for c in case15.criteria)

    case16 = _case_by_id("16")
    output16 = {
        "tasks": [
            {"title": "Refatorar autenticação", "is_project": False, "project_name": "Cortex", "status": "Em andamento", "due_at": None},
            {"title": "Escrever testes do calendário", "is_project": False, "project_name": "Cortex", "status": "A fazer", "due_at": None},
            {"title": "Revisão do TCC", "is_project": False, "project_name": "TCC", "status": "Em andamento", "due_at": None},
        ]
    }
    assert all(c.check(output16, {}, case16.text) for c in case16.criteria)

    case17 = _case_by_id("17")
    output17 = {
        "tasks": [
            {"title": "Estudar Docker", "is_project": False, "is_reminder": False, "project_name": "Cortex", "due_at": None},
            {"title": "Dentista", "is_project": False, "is_reminder": True, "due_at": "2026-12-08T10:00:00-03:00"},
        ],
        "time_blocks": [
            {"title": "Foco profundo", "task_title": None, "task_id": None, "block_date": "2026-12-03", "start_minute": 540, "end_minute": 660},
            {"title": None, "task_title": "Ajustar rotas REST", "task_id": 42, "block_date": "2026-12-04", "start_minute": 840, "end_minute": 930},
            {"title": None, "task_title": "Estudar Docker", "task_id": None, "block_date": "2026-12-03", "start_minute": 960, "end_minute": 1020},
        ],
    }
    assert all(c.check(output17, {}, case17.text) for c in case17.criteria)

    case18 = _case_by_id("18")
    output18 = {
        "tasks": [
            {"title": "Pagar conta de luz", "is_project": False, "is_reminder": True, "due_at": "2026-12-04T00:00:00-03:00", "needs_clarification": False},
            {"title": "Agendar ortopedista", "is_project": False, "is_reminder": True, "due_at": "2026-12-03T00:00:00-03:00", "needs_clarification": False},
            {"title": "Dentista", "is_project": False, "is_reminder": True, "due_at": "2026-12-08T15:00:00-03:00", "needs_clarification": False},
            {"title": "Falar com João sobre o contrato", "is_project": False, "is_reminder": True, "due_at": "2026-12-03T00:00:00-03:00", "needs_clarification": False},
            {"title": "Consulta", "is_project": False, "is_reminder": True, "due_at": "2026-12-07T09:00:00-03:00", "needs_clarification": False},
        ],
    }
    assert all(c.check(output18, {}, case18.text) for c in case18.criteria)

    case19 = _case_by_id("19")
    output19 = {
        "tasks": [
            {"title": "Organização financeira", "is_project": True, "is_reminder": False, "due_at": None, "subtasks": [], "needs_clarification": False},
            {"title": "Cortex", "is_project": True, "is_reminder": False, "due_at": None, "subtasks": [], "needs_clarification": False},
            {"title": "Mãe", "is_project": False, "is_reminder": True, "due_at": "2026-12-03T00:00:00-03:00", "needs_clarification": True, "clarification_hint": "Defina a próxima ação concreta."},
            {"title": "Férias", "is_project": False, "is_reminder": True, "due_at": "2026-12-03T00:00:00-03:00", "needs_clarification": True, "clarification_hint": "Defina a próxima ação concreta."},
        ],
    }
    assert all(c.check(output19, {}, case19.text) for c in case19.criteria)


def test_scores_markdown_panel_and_jsonl_history(tmp_path):
    results = [
        {
            "case_id": "10",
            "title": "Separação",
            "dimension": "Lembretes × Tarefas × Projetos",
            "rounds": 2,
            "criteria": [
                {"name": "critério P0", "severity": "P0", "passed": 2},
                {"name": "critério P1", "severity": "P1", "passed": 1},
            ],
            "known_limitations": [],
            "trials": [
                {"round": 1, "elapsed_seconds": 1.2, "schema_valid": True, "rejected": False, "provider_calls": 1, "error": "", "raw": [], "output": {}},
                {"round": 2, "elapsed_seconds": 1.8, "schema_valid": True, "rejected": False, "provider_calls": 1, "error": "", "raw": [], "output": {}},
            ],
        },
        {
            "case_id": "11",
            "title": "Projetos e seções",
            "dimension": "Projetos e seções",
            "rounds": 2,
            "criteria": [
                {"name": "vínculo P0", "severity": "P0", "passed": 2},
            ],
            "known_limitations": [],
            "trials": [
                {"round": 1, "elapsed_seconds": 2.0, "schema_valid": True, "rejected": False, "provider_calls": 1, "error": "", "raw": [], "output": {}},
                {"round": 2, "elapsed_seconds": 3.0, "schema_valid": True, "rejected": False, "provider_calls": 1, "error": "", "raw": [], "output": {}},
            ],
        },
    ]

    scores = compute_quality_scores(results)
    assert scores["overall_score"] == 83.3
    assert scores["p0_score"] == 100.0
    assert scores["p1_score"] == 50.0
    assert scores["dimensions"]["Lembretes × Tarefas × Projetos"]["score"] == 75.0
    assert scores["dimensions"]["Projetos e seções"]["score"] == 100.0
    assert scores["avg_latency_seconds"] == 2.0
    assert scores["p95_latency_seconds"] == 3.0

    history_file = tmp_path / "history.jsonl"
    previous = {
        "timestamp": "2026-12-01T10:00:00-03:00",
        "overall_score": 73.3,
        "dimensions": {"Lembretes × Tarefas × Projetos": 80.0, "Projetos e seções": 90.0},
    }
    append_history_entry(history_file, previous)
    assert load_last_history_entry(history_file) == previous

    report = markdown_report(results, previous_entry=load_last_history_entry(history_file))
    assert "## Painel de Qualidade" in report
    assert "**83.3%**" in report
    assert "+10.0 pp" in report
    assert "-5.0 pp" in report

    current_entry = build_history_entry(results, timestamp="2026-12-05T20:00:00-03:00", git_commit="abc1234")
    append_history_entry(history_file, current_entry)
    assert load_last_history_entry(history_file)["git_commit"] == "abc1234"
