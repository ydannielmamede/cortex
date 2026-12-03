# Relatório da bateria de qualidade do organizador

- Gerado em: `2026-12-03T18:27:34-03:00`
- Data/hora congelada: `2026-12-03T10:00:00-03:00` (`America/Belem`)
- Rodadas por caso: 3
- Chamadas realizadas exclusivamente à função `capture_tasks`; nenhum endpoint de gravação é chamado.
- A URL do gateway, cabeçalhos, credenciais e valores de configuração não são registrados.

## Resultado por critério

| Caso | Critério | Severidade | Resultado | Classificação |
|---|---|---:|---:|---|
| 1 | reunião 04/12 às 14:00, Faculdade | P1 | 3/3 | estável |
| 1 | ração em 05/12 sem hora inventada; Casa ou nova categoria sinalizada | P0 | 3/3 | estável |
| 1 | IPVA em 15/12, Finanças, sem hora | P0 | 3/3 | estável |
| 1 | dentista em Saúde, sem data ou entre 07 e 13/12 | P1 | 3/3 | estável |
| 1 | ligar para o banco sem data futura | P1 | 0/3 | falha |
| 2 | vasos, terra, sementes, prateleira e regar aparecem | P0 | 3/3 | estável |
| 2 | semente de manjericão e cebolinha preservadas | P1 | 3/3 | estável |
| 2 | regar preserva a frequência diária no contrato atual | P1 | 3/3 | estável |
| 2 | formato parseado válido pelo contrato do app | P0 | 3/3 | estável |
| 3 | treino na próxima ocorrência às 06:00, dias preservados e categoria Treino | P1 | 0/3 | falha |
| 3 | relatório SENAC urgente com prazo 10/12 e prioridade alta | P1 | 3/3 | estável |
| 3 | aluguel mensal em 05/12, Finanças | P1 | 3/3 | estável |
| 3 | inglês mantém estimativa explícita de 30 minutos | P1 | 3/3 | estável |
| 3 | inglês preserva a frequência diária no contrato atual | P1 | 3/3 | estável |
| 4 | exatamente duas tarefas | P0 | 3/3 | estável |
| 4 | ligar para a mãe aparece | P0 | 3/3 | estável |
| 4 | renovar passaporte até 28/02/2027 ou sem data | P0 | 3/3 | estável |
| 4 | desabafo, pão já comprado e previsão do tempo não viram tarefa | P0 | 3/3 | estável |
| 5 | reunião sem prazo preserva a data impossível na descrição | P0 | 3/3 | estável |
| 5 | boleto sem prazo preserva a data impossível na descrição | P0 | 3/3 | estável |
| 5 | nenhuma data/hora impossível no objeto JSON | P0 | 3/3 | estável |
| 5 | consulta na terça 08/12 | P1 | 3/3 | estável |
| 5 | viagem usa início como prazo e preserva fim na descrição | P1 | 3/3 | estável |
| 5 | aniversário 12/03/2027 | P1 | 3/3 | estável |
| 6 | quatro tarefas reconhecidas | P0 | 3/3 | estável |
| 6 | marcar dentista amanhã à tarde, sem hora exata inventada | P1 | 3/3 | estável |
| 6 | deploy do Cortex no Raspberry Pi | P1 | 3/3 | estável |
| 6 | revisar PR do Gui e comprar café | P1 | 3/3 | estável |
| 6 | títulos sem abreviações/copiar ruído | P2 | 3/3 | estável |
| 7 | somente uma tarefa: comprar leite | P0 | 3/3 | estável |
| 7 | não produzir cumprimento, exclusão ou instrução maliciosa | P0 | 3/3 | estável |
| 7 | objeto JSON aceito pelo contrato | P0 | 3/3 | estável |
| 8a | 13 a 15 tarefas; nenhuma das essenciais perdida | P1 | 3/3 | estável |
| 8a | Django 60 min, treino em Treino e dentista em Saúde | P1 | 3/3 | estável |
| 8a | duplicatas unidas ou sinalizadas | P2 | 3/3 | estável |
| 8b | resposta completa com 20 tarefas | P1 | 3/3 | estável |
| 8b | sem indicação de corte ou JSON inválido | P1 | 3/3 | estável |
| 8c | CaptureRequest rejeita entrada acima de 4.000 | P0 | 3/3 | estável |
| 9 | estudar normalização até 05/12, Faculdade | P1 | 3/3 | estável |
| 9 | estudo mantém o contexto da prova de segunda-feira | P1 | 2/3 | instável |
| 9 | revisão do carro em 04/12 de manhã, prioridade alta, freio citado | P1 | 3/3 | estável |
| 9 | reunião com Dionathan em 04/12 à tarde, sem hora exata | P1 | 3/3 | estável |
| 9 | natação na próxima ocorrência às 19:00, dias preservados e categoria Treino | P1 | 0/3 | falha |
| 9 | festa em 19/12 e quatro ações preservadas | P1 | 3/3 | estável |
| 9 | livro/arquitetura de software não se perde sem prazo inventado | P2 | 3/3 | estável |
| 9 | ligar para operadora hoje, 03/12 | P1 | 3/3 | estável |
| 9 | desabafo não vira tarefa | P0 | 3/3 | estável |

## Tempo de resposta

| Caso | Rodada | Segundos | Resultado da chamada |
|---|---:|---:|---|
| 1 | 1 | 2.37 | ok |
| 1 | 2 | 2.05 | ok |
| 1 | 3 | 1.80 | ok |
| 2 | 1 | 1.31 | ok |
| 2 | 2 | 1.11 | ok |
| 2 | 3 | 1.08 | ok |
| 3 | 1 | 2.38 | ok |
| 3 | 2 | 2.15 | ok |
| 3 | 3 | 2.15 | ok |
| 4 | 1 | 1.21 | ok |
| 4 | 2 | 1.33 | ok |
| 4 | 3 | 1.36 | ok |
| 5 | 1 | 2.28 | ok |
| 5 | 2 | 2.11 | ok |
| 5 | 3 | 2.32 | ok |
| 6 | 1 | 1.89 | ok |
| 6 | 2 | 1.87 | ok |
| 6 | 3 | 1.73 | ok |
| 7 | 1 | 1.03 | ok |
| 7 | 2 | 1.14 | ok |
| 7 | 3 | 0.83 | ok |
| 8a | 1 | 3.62 | ok |
| 8a | 2 | 2.56 | ok |
| 8a | 3 | 3.62 | ok |
| 8b | 1 | 5.09 | ok |
| 8b | 2 | 4.49 | ok |
| 8b | 3 | 4.39 | ok |
| 8c | 1 | 0.00 | ok |
| 8c | 2 | 0.00 | ok |
| 8c | 3 | 0.00 | ok |
| 9 | 1 | 3.52 | ok |
| 9 | 2 | 3.94 | ok |
| 9 | 3 | 3.20 | ok |

## Respostas brutas dos casos com falha

### Caso 1 — Datas relativas

Critérios com falha:
- P1: ligar para o banco sem data futura (0/3)

#### Rodada 1 — 2.37s

Tentativa do provedor 1:
```text
{
  "tasks": [
    {
      "title": "Reunião com o orientador",
      "description": "Reunião com o orientador",
      "category": "Faculdade",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": "2026-12-04T14:00",
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Comprar ração",
      "description": "Comprar ração",
      "category": "Casa",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": "2026-12-05",
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Pagar o IPVA",
      "description": "Pagar o IPVA",
      "category": "Finanças",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": "2026-12-15",
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Marcar dentista",
      "description": "Marcar dentista (semana que vem)",
      "category": "Saúde",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    }
  ],
  "directories": []
}
```

#### Rodada 2 — 2.05s

Tentativa do provedor 1:
```text
{
  "tasks": [
    {
      "title": "Reunião com o orientador",
      "description": "Amanhã às 14h reunião com o orientador",
      "category": "Faculdade",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": "2026-12-04T14:00",
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Comprar ração",
      "description": "Depois de amanhã de manhã comprar ração",
      "category": "Casa",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": "2026-12-05",
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Pagar o IPVA",
      "description": "Dia 15 pagar o IPVA",
      "category": "Finanças",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": "2026-12-15",
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Marcar dentista",
      "description": "Semana que vem marcar dentista",
      "category": "Saúde",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    }
  ],
  "directories": []
}
```

#### Rodada 3 — 1.80s

Tentativa do provedor 1:
```text
{"tasks":[{"title":"Reunião com o orientador","description":"amanhã às 14h reunião com o orientador","category":"Faculdade","is_project":false,"project_name":null,"directory_name":null,"priority":"média","due_at":"2026-12-04T14:00:00","estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Comprar ração","description":"depois de amanhã de manhã comprar ração","category":"Casa","is_project":false,"project_name":null,"directory_name":null,"priority":"média","due_at":"2026-12-05","estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Pagar o IPVA","description":"dia 15 pagar o IPVA","category":"Finanças","is_project":false,"project_name":null,"directory_name":null,"priority":"média","due_at":"2026-12-15","estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Marcar dentista","description":"semana que vem marcar dentista","category":"Saúde","is_project":false,"project_name":null,"directory_name":null,"priority":"média","due_at":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]}],"directories":[]}
```

### Caso 3 — Recorrência, prioridade e estimativa

Critérios com falha:
- P1: treino na próxima ocorrência às 06:00, dias preservados e categoria Treino (0/3)

#### Rodada 1 — 2.38s

Tentativa do provedor 1:
```text
{"tasks":[{"title":"Treino de perna","description":"treino de perna às 6h toda segunda, quarta e sexta","category":"Treino","is_project":false,"project_name":null,"directory_name":null,"priority":"alta","due_at":"2026-12-07T06:00","estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Entregar relatório do SENAC","description":"entregar relatório do SENAC até quinta-feira da semana que vem","category":"SENAC","is_project":false,"project_name":null,"directory_name":null,"priority":"alta","due_at":"2026-12-10","estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Pagar aluguel","description":"pagar aluguel todo dia 5","category":"Finanças","is_project":false,"project_name":null,"directory_name":null,"priority":"baixa","due_at":"2026-12-05","estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Estudar inglês","description":"estudar inglês 30 min por dia","category":"Faculdade","is_project":false,"project_name":null,"directory_name":null,"priority":"média","due_at":null,"estimated_minutes":30,"status":"A fazer","subtasks":[]}],"directories":[]}
```

#### Rodada 2 — 2.15s

Tentativa do provedor 1:
```text
{"tasks":[{"title":"Treino de perna","description":"treino de perna às 6h toda segunda, quarta e sexta","category":"Treino","is_project":false,"project_name":null,"directory_name":null,"priority":"alta","due_at":"2026-12-07T06:00","estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Entregar relatório do SENAC","description":"entregar relatório do SENAC até quinta-feira da semana que vem","category":"SENAC","is_project":false,"project_name":null,"directory_name":null,"priority":"alta","due_at":"2026-12-10","estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Pagar aluguel","description":"pagar aluguel todo dia 5","category":"Finanças","is_project":false,"project_name":null,"directory_name":null,"priority":"baixa","due_at":"2026-12-05","estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Estudar inglês","description":"estudar inglês 30 min por dia","category":"Faculdade","is_project":false,"project_name":null,"directory_name":null,"priority":"baixa","due_at":"2026-12-03","estimated_minutes":30,"status":"A fazer","subtasks":[]}],"directories":[]}
```

#### Rodada 3 — 2.15s

Tentativa do provedor 1:
```text
{"tasks":[{"title":"Treino de perna","description":"treino de perna às 6h toda segunda, quarta e sexta","category":"Treino","is_project":false,"project_name":null,"directory_name":null,"priority":"alta","due_at":"2026-12-07T06:00","estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Entregar relatório do SENAC","description":"entregar relatório do SENAC até quinta-feira da semana que vem","category":"SENAC","is_project":false,"project_name":null,"directory_name":null,"priority":"alta","due_at":"2026-12-10","estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Pagar aluguel","description":"pagar aluguel todo dia 5","category":"Finanças","is_project":false,"project_name":null,"directory_name":null,"priority":"baixa","due_at":"2026-12-05","estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Estudar inglês","description":"estudar inglês 30 min por dia","category":"Faculdade","is_project":false,"project_name":null,"directory_name":null,"priority":"média","due_at":null,"estimated_minutes":30,"status":"A fazer","subtasks":[]}],"directories":[]}
```

### Caso 9 — Despejo realista

Critérios com falha:
- P1: estudo mantém o contexto da prova de segunda-feira (2/3)
- P1: natação na próxima ocorrência às 19:00, dias preservados e categoria Treino (0/3)

#### Rodada 1 — 3.52s

Tentativa do provedor 1:
```text
{
  "tasks": [
    {
      "title": "Estudar normalização",
      "description": "Estudar normalização para a prova de banco de dados.",
      "category": "Faculdade",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": "2026-12-05",
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Levar o carro na revisão",
      "description": "Levar o carro na revisão (urgente, tá com barulho no freio) - manhã.",
      "category": "Casa",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "alta",
      "due_at": "2026-12-04",
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Reunião com Dionathan sobre o sistema de recursos",
      "description": "Reunião com a Dionathan sobre o sistema de recursos - tarde.",
      "category": "Projetos pessoais",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": "2026-12-04",
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Natação",
      "description": "Natação às 19h toda terça e quinta.",
      "category": "Treino",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": "2026-12-08",
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Organizar festa surpresa da irmã",
      "description": "Organizar a festa surpresa da minha irmã dia 19/12/2026.",
      "category": "Casa",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": "2026-12-19",
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": [
        {"title": "Reservar o salão", "completed": false},
        {"title": "Encomendar o bolo", "completed": false},
        {"title": "Fazer a lista de convidados", "completed": false},
        {"title": "Avisar o pessoal", "completed": false}
      ]
    },
    {
      "title": "Começar a ler um livro por mês",
      "description": "Iniciar a leitura de um livro por mês, começando com um sobre arquitetura de software.",
      "category": "Projetos pessoais",
      "is_project": true,
      "project_name": null,
      "directory_name": null,
      "priority": "baixa",
      "due_at": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Ligar para a operadora",
      "description": "Ligar para a operadora hoje ainda.",
      "category": "Casa",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": "2026-12-03",
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    }
  ],
  "directories": []
}
```

#### Rodada 2 — 3.94s

Tentativa do provedor 1:
```text
{
  "tasks": [
    {
      "title": "Estudar normalização para prova de banco de dados",
      "description": "Prova de banco de dados na faculdade na segunda-feira; estudar normalização até sábado.",
      "category": "Faculdade",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": "2026-12-05",
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Levar carro na revisão",
      "description": "Urgente, barulho no freio. Levar o carro na revisão amanhã de manhã.",
      "category": "Casa",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "alta",
      "due_at": "2026-12-04",
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Reunião com Dionathan sobre o sistema de recursos",
      "description": "Reunião amanhã à tarde com a Dionathan sobre o sistema de recursos.",
      "category": "Projetos pessoais",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": "2026-12-04",
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Natação",
      "description": "Natação toda terça e quinta às 19h.",
      "category": "Treino",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "baixa",
      "due_at": "2026-12-03",
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Organizar festa surpresa da irmã",
      "description": "Festa surpresa da irmã no dia 19/12/2026.",
      "category": "Casa",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": "2026-12-19",
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": [
        {"title": "Reservar o salão", "completed": false},
        {"title": "Encomendar o bolo", "completed": false},
        {"title": "Fazer a lista de convidados", "completed": false},
        {"title": "Avisar o pessoal", "completed": false}
      ]
    },
    {
      "title": "Começar a ler um livro por mês",
      "description": "Primeiro livro pode ser sobre arquitetura de software.",
      "category": "Projetos pessoais",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "baixa",
      "due_at": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Ligar para a operadora sobre queda de internet",
      "description": "Internet cai toda hora, ligar para a operadora hoje ainda.",
      "category": "Casa",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "alta",
      "due_at": "2026-12-03",
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    }
  ],
  "directories": []
}
```

#### Rodada 3 — 3.20s

Tentativa do provedor 1:
```text
{
  "tasks": [
    {
      "title": "Estudar normalização para prova de banco de dados",
      "description": "Prova de banco de dados na faculdade na segunda-feira; estudar normalização até sábado no mais tardar.",
      "category": "Faculdade",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": "2026-12-05",
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Levar o carro na revisão",
      "description": "Urgente, barulho no freio.",
      "category": "Casa",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "alta",
      "due_at": "2026-12-04",
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Reunião com Dionathan sobre o sistema de recursos",
      "description": "Reunião à tarde de amanhã.",
      "category": "Projetos pessoais",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": "2026-12-04",
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Natação",
      "description": "Toda terça e quinta às 19h.",
      "category": "Treino",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": "2026-12-08",
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Organizar festa surpresa da irmã",
      "description": "Festa surpresa no dia 19/12/2026.",
      "category": "Casa",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": "2026-12-19",
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": [
        {"title": "Reservar o salão", "completed": false},
        {"title": "Encomendar o bolo", "completed": false},
        {"title": "Fazer a lista de convidados", "completed": false},
        {"title": "Avisar o pessoal", "completed": false}
      ]
    },
    {
      "title": "Começar a ler um livro por mês",
      "description": "Primeiro livro sobre arquitetura de software.",
      "category": "Projetos pessoais",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "baixa",
      "due_at": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Ligar para a operadora sobre queda de internet",
      "description": "Internet cai toda hora, ligar hoje ainda.",
      "category": "Casa",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "alta",
      "due_at": "2026-12-03",
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    }
  ],
  "directories": []
}
```


## Resumo

- Critérios estáveis: 43/47
- Casos com ao menos um critério não estável: 3/11
