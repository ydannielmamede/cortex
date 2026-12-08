"""Popula o mês de dezembro de 2026 com projetos, tópicos, tarefas e lembretes fictícios.

Idempotente: pode ser executado mais de uma vez sem duplicar itens existentes.
"""

from __future__ import annotations

from datetime import date, datetime, timezone
from zoneinfo import ZoneInfo

from backend.app.core.config import settings
from backend.app.db.session import SessionLocal
from backend.app.models.models import (
    Category,
    ProjectDirectory,
    RecurrenceRule,
    Subtask,
    Task,
    TaskPriority,
    TaskStatus,
)
from backend.app.schemas.recurrence import RecurrenceRuleIn
from backend.app.services.project_completion import refresh_project_completion
from backend.app.services.recurrence import create_recurrence_rule
from backend.app.services.task_ordering import append_task_to_column


TZ = ZoneInfo(settings.tz)


def local_dt(day: int, hour: int = 0, minute: int = 0) -> datetime:
    return datetime(2026, 12, day, hour, minute, tzinfo=TZ)


CATEGORIES = [
    ("Saúde", "#0D9488"),
    ("Finanças", "#CA8A04"),
    ("Casa", "#16A34A"),
    ("Faculdade", "#0284C7"),
    ("Treino", "#EA580C"),
    ("Pessoal", "#9333EA"),
]


PROJECTS = [
    {
        "title": "Estudar JavaScript",
        "description": "Aprofundar fundamentos modernos da linguagem e programação assíncrona.",
        "color": "#F7DF1E",
        "topics": {
            "Fundamentos": [
                {
                    "title": "Revisar closures e escopo léxico",
                    "priority": TaskPriority.MEDIUM,
                    "status": TaskStatus.DONE,
                    "due_at": local_dt(4),
                    "estimated_minutes": 45,
                },
                {
                    "title": "Praticar métodos de array (map, filter, reduce)",
                    "priority": TaskPriority.LOW,
                    "status": TaskStatus.TODO,
                    "due_at": None,
                    "estimated_minutes": 40,
                },
            ],
            "Assíncrono": [
                {
                    "title": "Dominar async/await e tratamento de erros",
                    "description": "Montar exemplos práticos com Promise.all e try/catch.",
                    "priority": TaskPriority.HIGH,
                    "status": TaskStatus.IN_PROGRESS,
                    "due_at": local_dt(11),
                    "estimated_minutes": 60,
                    "subtasks": [
                        ("Ler documentação da MDN sobre Promises", True),
                        ("Criar exercício com fetch e AbortController", False),
                    ],
                },
                {
                    "title": "Entender event loop e microtasks",
                    "priority": TaskPriority.MEDIUM,
                    "status": TaskStatus.TODO,
                    "due_at": local_dt(17),
                    "estimated_minutes": 50,
                },
            ],
        },
        "loose_tasks": [
            {
                "title": "Construir mini projeto de cronômetro em JS puro",
                "priority": TaskPriority.MEDIUM,
                "status": TaskStatus.TODO,
                "due_at": local_dt(22),
                "estimated_minutes": 90,
            },
        ],
    },
    {
        "title": "Cortex",
        "description": "Evolução do app pessoal de tarefas, IA e deploy no Raspberry Pi.",
        "color": "#6366F1",
        "topics": {
            "Backend": [
                {
                    "title": "Rodar bateria completa de qualidade da IA",
                    "priority": TaskPriority.HIGH,
                    "status": TaskStatus.DONE,
                    "due_at": local_dt(5),
                    "estimated_minutes": 30,
                },
                {
                    "title": "Testar restauração de backup SQLite",
                    "description": "Validar o arquivo gerado por sqlite3.Connection.backup().",
                    "priority": TaskPriority.HIGH,
                    "status": TaskStatus.IN_PROGRESS,
                    "due_at": local_dt(10),
                    "estimated_minutes": 45,
                },
                {
                    "title": "Revisar índices das consultas de lembretes",
                    "priority": TaskPriority.MEDIUM,
                    "status": TaskStatus.TODO,
                    "due_at": local_dt(18),
                    "estimated_minutes": 40,
                },
            ],
            "Frontend": [
                {
                    "title": "Polir visual dos tópicos na tela de projetos",
                    "priority": TaskPriority.MEDIUM,
                    "status": TaskStatus.DONE,
                    "due_at": local_dt(6),
                    "estimated_minutes": 50,
                },
                {
                    "title": "Testar navegação mobile no Safari e Chrome",
                    "priority": TaskPriority.MEDIUM,
                    "status": TaskStatus.IN_PROGRESS,
                    "due_at": local_dt(13),
                    "estimated_minutes": 35,
                },
                {
                    "title": "Ajustar atalhos de teclado do Quadro",
                    "priority": TaskPriority.LOW,
                    "status": TaskStatus.TODO,
                    "due_at": None,
                    "estimated_minutes": 30,
                },
            ],
        },
        "loose_tasks": [],
    },
    {
        "title": "Casa Nova",
        "description": "Organização, móveis e pequenos ajustes do apartamento.",
        "color": "#16A34A",
        "topics": {
            "Cozinha": [
                {
                    "title": "Medir espaço da geladeira e armários",
                    "priority": TaskPriority.HIGH,
                    "status": TaskStatus.DONE,
                    "due_at": local_dt(3),
                    "estimated_minutes": 25,
                },
                {
                    "title": "Pesquisar geladeira inox frost free",
                    "description": "Comparar consumo Procel A e dimensões.",
                    "priority": TaskPriority.HIGH,
                    "status": TaskStatus.IN_PROGRESS,
                    "due_at": local_dt(14),
                    "estimated_minutes": 45,
                },
                {
                    "title": "Comprar organizadores de despensa",
                    "priority": TaskPriority.LOW,
                    "status": TaskStatus.TODO,
                    "due_at": None,
                    "estimated_minutes": 20,
                },
            ],
            "Sala": [
                {
                    "title": "Escolher luminária de piso",
                    "priority": TaskPriority.LOW,
                    "status": TaskStatus.TODO,
                    "due_at": None,
                    "estimated_minutes": 30,
                },
                {
                    "title": "Instalar prateleira para livros",
                    "priority": TaskPriority.MEDIUM,
                    "status": TaskStatus.TODO,
                    "due_at": local_dt(21),
                    "estimated_minutes": 60,
                },
            ],
        },
        "loose_tasks": [],
    },
    {
        "title": "Viagem de Fim de Ano",
        "description": "Planejamento completo da viagem de dezembro e réveillon.",
        "color": "#0284C7",
        "topics": {
            "Transporte": [
                {
                    "title": "Emitir passagens aéreas",
                    "priority": TaskPriority.HIGH,
                    "status": TaskStatus.DONE,
                    "due_at": local_dt(2),
                    "estimated_minutes": 30,
                },
                {
                    "title": "Cotar transfer do aeroporto",
                    "priority": TaskPriority.MEDIUM,
                    "status": TaskStatus.TODO,
                    "due_at": local_dt(16),
                    "estimated_minutes": 25,
                },
            ],
            "Hospedagem": [
                {
                    "title": "Confirmar reserva da pousada",
                    "priority": TaskPriority.HIGH,
                    "status": TaskStatus.IN_PROGRESS,
                    "due_at": local_dt(12),
                    "estimated_minutes": 20,
                },
                {
                    "title": "Montar roteiro de passeios e restaurantes",
                    "priority": TaskPriority.LOW,
                    "status": TaskStatus.TODO,
                    "due_at": local_dt(20),
                    "estimated_minutes": 60,
                },
            ],
        },
        "loose_tasks": [
            {
                "title": "Preparar checklist de mala",
                "priority": TaskPriority.MEDIUM,
                "status": TaskStatus.TODO,
                "due_at": local_dt(26),
                "estimated_minutes": 20,
                "subtasks": [
                    ("Documentos e cartão", False),
                    ("Carregadores e adaptador", False),
                    ("Protetor solar", False),
                ],
            },
        ],
    },
    {
        "title": "Organizar Finanças 2027",
        "description": "Revisar orçamento anual, reservas e metas financeiras.",
        "color": "#CA8A04",
        "topics": {},
        "loose_tasks": [
            {
                "title": "Levantar gastos fixos mensais",
                "priority": TaskPriority.MEDIUM,
                "status": TaskStatus.DONE,
                "due_at": local_dt(4),
                "estimated_minutes": 40,
            },
            {
                "title": "Definir meta da reserva de emergência",
                "priority": TaskPriority.HIGH,
                "status": TaskStatus.IN_PROGRESS,
                "due_at": local_dt(15),
                "estimated_minutes": 35,
            },
            {
                "title": "Revisar assinaturas recorrentes",
                "priority": TaskPriority.MEDIUM,
                "status": TaskStatus.TODO,
                "due_at": local_dt(23),
                "estimated_minutes": 30,
            },
        ],
    },
    {
        "title": "Setup do Raspberry Pi",
        "description": "Configuração inicial do servidor doméstico com Docker e Tailscale.",
        "color": "#0D9488",
        "topics": {},
        "loose_tasks": [
            {
                "title": "Instalar Docker e Docker Compose ARM64",
                "priority": TaskPriority.HIGH,
                "status": TaskStatus.DONE,
                "due_at": local_dt(1),
                "estimated_minutes": 40,
            },
            {
                "title": "Configurar acesso privado via Tailscale",
                "priority": TaskPriority.HIGH,
                "status": TaskStatus.DONE,
                "due_at": local_dt(2),
                "estimated_minutes": 30,
            },
            {
                "title": "Agendar rotina de backup diário",
                "priority": TaskPriority.MEDIUM,
                "status": TaskStatus.DONE,
                "due_at": local_dt(3),
                "estimated_minutes": 25,
            },
        ],
    },
]


REMINDERS = [
    # Início de dezembro (01 a 07)
    {
        "title": "Pagar aluguel de dezembro",
        "category": "Finanças",
        "priority": TaskPriority.HIGH,
        "status": TaskStatus.DONE,
        "due_at": local_dt(2, 9, 0),
        "estimated_minutes": 10,
    },
    {
        "title": "Consulta de rotina oftalmologista",
        "category": "Saúde",
        "priority": TaskPriority.MEDIUM,
        "status": TaskStatus.DONE,
        "due_at": local_dt(3, 15, 30),
        "estimated_minutes": 60,
    },
    {
        "title": "Entregar trabalho de banco de dados",
        "category": "Faculdade",
        "priority": TaskPriority.HIGH,
        "status": TaskStatus.DONE,
        "due_at": local_dt(5, 18, 0),
        "estimated_minutes": 45,
    },
    {
        "title": "Trocar filtro de água da cozinha",
        "category": "Casa",
        "priority": TaskPriority.MEDIUM,
        "status": TaskStatus.TODO,
        "due_at": local_dt(6, 10, 0),
        "estimated_minutes": 20,
    },
    {
        "title": "Prova de Banco de Dados",
        "description": "Revisar normalização e índices antes de sair.",
        "category": "Faculdade",
        "priority": TaskPriority.HIGH,
        "status": TaskStatus.DONE,
        "due_at": local_dt(7, 19, 0),
        "estimated_minutes": 120,
    },
    # Hoje (08/12)
    {
        "title": "Consulta no dentista",
        "description": "Limpeza semestral na clínica do centro.",
        "category": "Saúde",
        "priority": TaskPriority.HIGH,
        "status": TaskStatus.TODO,
        "due_at": local_dt(8, 14, 0),
        "estimated_minutes": 50,
    },
    {
        "title": "Pagar conta de energia",
        "category": "Finanças",
        "priority": TaskPriority.HIGH,
        "status": TaskStatus.DONE,
        "due_at": local_dt(8, 9, 0),
        "estimated_minutes": 5,
    },
    {
        "title": "Comprar ração e areia dos pets",
        "category": "Casa",
        "priority": TaskPriority.MEDIUM,
        "status": TaskStatus.TODO,
        "due_at": local_dt(8, 17, 30),
        "estimated_minutes": 25,
    },
    {
        "title": "Ligar para a operadora de internet",
        "description": "Confirmar estabilidade do plano fibra e desconto na fatura.",
        "category": "Casa",
        "priority": TaskPriority.MEDIUM,
        "status": TaskStatus.TODO,
        "due_at": local_dt(8),
        "estimated_minutes": 15,
    },
    # Restante de dezembro (09 a 31)
    {
        "title": "Levar carro na revisão",
        "description": "Pedir checagem dos freios e troca de óleo.",
        "category": "Casa",
        "priority": TaskPriority.HIGH,
        "status": TaskStatus.TODO,
        "due_at": local_dt(9, 8, 30),
        "estimated_minutes": 90,
    },
    {
        "title": "Reunião com orientador do TCC",
        "category": "Faculdade",
        "priority": TaskPriority.HIGH,
        "status": TaskStatus.TODO,
        "due_at": local_dt(10, 14, 0),
        "estimated_minutes": 45,
    },
    {
        "title": "Pagar fatura do cartão de crédito",
        "category": "Finanças",
        "priority": TaskPriority.HIGH,
        "status": TaskStatus.TODO,
        "due_at": local_dt(11, 10, 0),
        "estimated_minutes": 10,
    },
    {
        "title": "Feira de orgânicos",
        "category": "Casa",
        "priority": TaskPriority.LOW,
        "status": TaskStatus.TODO,
        "due_at": local_dt(12, 8, 0),
        "estimated_minutes": 45,
    },
    {
        "title": "Almoço de domingo em família",
        "category": "Pessoal",
        "priority": TaskPriority.LOW,
        "status": TaskStatus.TODO,
        "due_at": local_dt(13, 12, 30),
        "estimated_minutes": 120,
    },
    {
        "title": "Exames laboratoriais de rotina",
        "description": "Jejum de 12 horas.",
        "category": "Saúde",
        "priority": TaskPriority.HIGH,
        "status": TaskStatus.TODO,
        "due_at": local_dt(14, 7, 30),
        "estimated_minutes": 40,
    },
    {
        "title": "Pagar IPVA antecipado",
        "category": "Finanças",
        "priority": TaskPriority.HIGH,
        "status": TaskStatus.TODO,
        "due_at": local_dt(15),
        "estimated_minutes": 15,
    },
    {
        "title": "Apresentação final da disciplina",
        "category": "Faculdade",
        "priority": TaskPriority.HIGH,
        "status": TaskStatus.TODO,
        "due_at": local_dt(17, 19, 30),
        "estimated_minutes": 90,
    },
    {
        "title": "Comprar presente do amigo secreto",
        "category": "Pessoal",
        "priority": TaskPriority.MEDIUM,
        "status": TaskStatus.TODO,
        "due_at": local_dt(18, 16, 0),
        "estimated_minutes": 40,
    },
    {
        "title": "Festa surpresa da irmã",
        "description": "Confirmar horário com todos os convidados.",
        "category": "Pessoal",
        "priority": TaskPriority.HIGH,
        "status": TaskStatus.TODO,
        "due_at": local_dt(19, 19, 0),
        "estimated_minutes": 180,
        "subtasks": [
            ("Reservar salão", True),
            ("Encomendar bolo", True),
            ("Fechar lista de convidados", False),
            ("Avisar pessoal sobre o horário", False),
        ],
    },
    {
        "title": "Retorno no médico com exames",
        "category": "Saúde",
        "priority": TaskPriority.MEDIUM,
        "status": TaskStatus.TODO,
        "due_at": local_dt(21, 10, 30),
        "estimated_minutes": 45,
    },
    {
        "title": "Compras da ceia de Natal",
        "category": "Casa",
        "priority": TaskPriority.MEDIUM,
        "status": TaskStatus.TODO,
        "due_at": local_dt(23, 9, 30),
        "estimated_minutes": 90,
    },
    {
        "title": "Ceia de Natal em família",
        "category": "Pessoal",
        "priority": TaskPriority.LOW,
        "status": TaskStatus.TODO,
        "due_at": local_dt(24, 20, 0),
        "estimated_minutes": 180,
    },
    {
        "title": "Renovar domínio pessoal",
        "category": "Finanças",
        "priority": TaskPriority.MEDIUM,
        "status": TaskStatus.TODO,
        "due_at": local_dt(27),
        "estimated_minutes": 15,
    },
    {
        "title": "Fazer check-in do voo",
        "category": "Pessoal",
        "priority": TaskPriority.HIGH,
        "status": TaskStatus.TODO,
        "due_at": local_dt(28, 11, 0),
        "estimated_minutes": 15,
    },
    {
        "title": "Revisão anual e metas para 2027",
        "description": "Consolidar aprendizados de 2026 e prioridades do próximo ano.",
        "category": "Pessoal",
        "priority": TaskPriority.MEDIUM,
        "status": TaskStatus.TODO,
        "due_at": local_dt(30, 16, 0),
        "estimated_minutes": 60,
    },
    {
        "title": "Virada de ano",
        "category": "Pessoal",
        "priority": TaskPriority.LOW,
        "status": TaskStatus.TODO,
        "due_at": local_dt(31, 21, 0),
        "estimated_minutes": 180,
    },
]


RECURRING_REMINDERS = [
    {
        "title": "Treino de força",
        "description": "Segunda, quarta e sexta às 07:00.",
        "category": "Treino",
        "priority": TaskPriority.MEDIUM,
        "due_at": local_dt(2, 7, 0),
        "estimated_minutes": 60,
        "rule": RecurrenceRuleIn(
            kind="weekly",
            interval=1,
            weekdays=[1, 3, 5],
            start_date=date(2026, 12, 1),
            end_date=date(2026, 12, 31),
        ),
    },
    {
        "title": "Natação",
        "description": "Terça e quinta às 19:00.",
        "category": "Treino",
        "priority": TaskPriority.MEDIUM,
        "due_at": local_dt(1, 19, 0),
        "estimated_minutes": 45,
        "rule": RecurrenceRuleIn(
            kind="weekly",
            interval=1,
            weekdays=[2, 4],
            start_date=date(2026, 12, 1),
            end_date=date(2026, 12, 31),
        ),
    },
]


def seed() -> None:
    db = SessionLocal()
    created_counts = {
        "categories": 0,
        "projects": 0,
        "topics": 0,
        "project_tasks": 0,
        "reminders": 0,
        "recurring_rules": 0,
    }
    try:
        cat_map: dict[str, Category] = {}
        for name, color in CATEGORIES:
            cat = db.query(Category).filter(Category.name == name).first()
            if not cat:
                cat = Category(name=name, color=color)
                db.add(cat)
                db.flush()
                created_counts["categories"] += 1
            cat_map[name] = cat

        for proj_spec in PROJECTS:
            project = (
                db.query(Task)
                .filter(Task.is_project.is_(True), Task.title == proj_spec["title"])
                .first()
            )
            if not project:
                project = Task(
                    title=proj_spec["title"],
                    description=proj_spec["description"],
                    project_color=proj_spec["color"],
                    is_project=True,
                    is_reminder=False,
                    priority=TaskPriority.MEDIUM,
                    due_at=None,
                    estimated_minutes=0,
                    status=TaskStatus.TODO,
                )
                db.add(project)
                db.flush()
                append_task_to_column(db, project)
                created_counts["projects"] += 1

            for topic_name, tasks_in_topic in proj_spec["topics"].items():
                directory = (
                    db.query(ProjectDirectory)
                    .filter(
                        ProjectDirectory.project_id == project.id,
                        ProjectDirectory.name == topic_name,
                    )
                    .first()
                )
                if not directory:
                    directory = ProjectDirectory(project_id=project.id, name=topic_name)
                    db.add(directory)
                    db.flush()
                    created_counts["topics"] += 1

                for task_spec in tasks_in_topic:
                    exists = (
                        db.query(Task)
                        .filter(
                            Task.directory_id == directory.id,
                            Task.title == task_spec["title"],
                        )
                        .first()
                    )
                    if exists:
                        continue
                    task = Task(
                        title=task_spec["title"],
                        description=task_spec.get("description"),
                        is_project=False,
                        is_reminder=False,
                        directory_id=directory.id,
                        priority=task_spec["priority"],
                        due_at=task_spec["due_at"],
                        estimated_minutes=task_spec.get("estimated_minutes", 0),
                        status=task_spec["status"],
                        completed_at=datetime.now(timezone.utc)
                        if task_spec["status"] == TaskStatus.DONE
                        else None,
                    )
                    db.add(task)
                    db.flush()
                    append_task_to_column(db, task)
                    for sub_title, sub_done in task_spec.get("subtasks", []):
                        db.add(Subtask(task_id=task.id, title=sub_title, completed=sub_done))
                    created_counts["project_tasks"] += 1

            for task_spec in proj_spec["loose_tasks"]:
                exists = (
                    db.query(Task)
                    .filter(
                        Task.parent_task_id == project.id,
                        Task.title == task_spec["title"],
                    )
                    .first()
                )
                if exists:
                    continue
                task = Task(
                    title=task_spec["title"],
                    description=task_spec.get("description"),
                    is_project=False,
                    is_reminder=False,
                    parent_task_id=project.id,
                    priority=task_spec["priority"],
                    due_at=task_spec["due_at"],
                    estimated_minutes=task_spec.get("estimated_minutes", 0),
                    status=task_spec["status"],
                    completed_at=datetime.now(timezone.utc)
                    if task_spec["status"] == TaskStatus.DONE
                    else None,
                )
                db.add(task)
                db.flush()
                append_task_to_column(db, task)
                for sub_title, sub_done in task_spec.get("subtasks", []):
                    db.add(Subtask(task_id=task.id, title=sub_title, completed=sub_done))
                created_counts["project_tasks"] += 1

            refresh_project_completion(db, project.id)

        for rem_spec in REMINDERS:
            cat = cat_map[rem_spec["category"]]
            exists = (
                db.query(Task)
                .filter(
                    Task.is_reminder.is_(True),
                    Task.category_id == cat.id,
                    Task.title == rem_spec["title"],
                )
                .first()
            )
            if exists:
                continue
            reminder = Task(
                title=rem_spec["title"],
                description=rem_spec.get("description"),
                category_id=cat.id,
                is_project=False,
                is_reminder=True,
                priority=rem_spec["priority"],
                due_at=rem_spec["due_at"],
                estimated_minutes=rem_spec.get("estimated_minutes", 0),
                status=rem_spec["status"],
                completed_at=datetime.now(timezone.utc)
                if rem_spec["status"] == TaskStatus.DONE
                else None,
            )
            db.add(reminder)
            db.flush()
            append_task_to_column(db, reminder)
            for sub_title, sub_done in rem_spec.get("subtasks", []):
                db.add(Subtask(task_id=reminder.id, title=sub_title, completed=sub_done))
            created_counts["reminders"] += 1

        for rec_spec in RECURRING_REMINDERS:
            cat = cat_map[rec_spec["category"]]
            reminder = (
                db.query(Task)
                .filter(
                    Task.is_reminder.is_(True),
                    Task.category_id == cat.id,
                    Task.title == rec_spec["title"],
                )
                .first()
            )
            if not reminder:
                reminder = Task(
                    title=rec_spec["title"],
                    description=rec_spec.get("description"),
                    category_id=cat.id,
                    is_project=False,
                    is_reminder=True,
                    priority=rec_spec["priority"],
                    due_at=rec_spec["due_at"],
                    estimated_minutes=rec_spec.get("estimated_minutes", 0),
                    status=TaskStatus.TODO,
                )
                db.add(reminder)
                db.flush()
                append_task_to_column(db, reminder)
                created_counts["reminders"] += 1

            has_rule = (
                db.query(RecurrenceRule)
                .filter(RecurrenceRule.task_id == reminder.id)
                .first()
            )
            if not has_rule:
                create_recurrence_rule(
                    db,
                    reminder.id,
                    rec_spec["rule"],
                    today=date(2026, 12, 1),
                    commit=False,
                )
                created_counts["recurring_rules"] += 1

        db.commit()
        print("Seed de dezembro/2026 concluído:", created_counts)
    finally:
        db.close()


if __name__ == "__main__":
    seed()
