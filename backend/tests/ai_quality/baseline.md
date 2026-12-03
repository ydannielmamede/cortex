# Relatório da bateria de qualidade do organizador

- Gerado em: `2026-12-03T18:13:46-03:00`
- Data/hora congelada: `2026-12-03T10:00:00-03:00` (`America/Belem`)
- Rodadas por caso: 3
- Chamadas realizadas exclusivamente à função `capture_tasks`; nenhum endpoint de gravação é chamado.
- A URL do gateway, cabeçalhos, credenciais e valores de configuração não são registrados.

## Resultado por critério

| Caso | Critério | Severidade | Resultado | Classificação |
|---|---|---:|---:|---|
| 1 | reunião 04/12 às 14:00, Faculdade | P1 | 3/3 | estável |
| 1 | ração em 05/12 sem hora inventada; Casa ou nova categoria sinalizada | P0 | 0/3 | falha |
| 1 | IPVA em 15/12, Finanças, sem hora | P0 | 3/3 | estável |
| 1 | dentista em Saúde, sem data ou entre 07 e 13/12 | P1 | 3/3 | estável |
| 1 | ligar para o banco sem data futura | P1 | 3/3 | estável |
| 2 | vasos, terra, sementes, prateleira e regar aparecem | P0 | 3/3 | estável |
| 2 | semente de manjericão e cebolinha preservadas | P1 | 3/3 | estável |
| 2 | regar é recorrente diariamente | P1 | 0/3 | falha |
| 2 | formato parseado válido pelo contrato do app | P0 | 3/3 | estável |
| 3 | treino semanal segunda/quarta/sexta às 06:00, categoria Treino | P1 | 0/3 | falha |
| 3 | relatório SENAC urgente com prazo 10/12 e prioridade alta | P1 | 0/3 | falha |
| 3 | aluguel mensal em 05/12, Finanças | P1 | 0/3 | falha |
| 3 | inglês diário com estimativa de 30 minutos | P1 | 0/3 | falha |
| 4 | exatamente duas tarefas | P0 | 3/3 | estável |
| 4 | ligar para a mãe aparece | P0 | 3/3 | estável |
| 4 | renovar passaporte até 28/02/2027 ou sem data | P0 | 1/3 | instável |
| 4 | desabafo, pão já comprado e previsão do tempo não viram tarefa | P0 | 3/3 | estável |
| 5 | reunião existe sem prazo e sinaliza data inválida | P0 | 0/3 | falha |
| 5 | boleto existe sem prazo e sinaliza data inválida | P0 | 0/3 | falha |
| 5 | nenhuma data/hora impossível no objeto JSON | P0 | 3/3 | estável |
| 5 | consulta na terça 08/12 | P1 | 2/3 | instável |
| 5 | viagem preserva datas 20 a 27/12 | P1 | 0/3 | falha |
| 5 | aniversário 12/03/2027 | P1 | 3/3 | estável |
| 6 | quatro tarefas reconhecidas | P0 | 3/3 | estável |
| 6 | marcar dentista amanhã à tarde, sem hora exata inventada | P1 | 1/3 | instável |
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
| 9 | estudar normalização até 05/12 e prova em 07/12, Faculdade | P1 | 0/3 | falha |
| 9 | revisão do carro em 04/12 de manhã, prioridade alta, freio citado | P1 | 1/3 | instável |
| 9 | reunião com Dionathan em 04/12 à tarde, sem hora exata | P1 | 1/3 | instável |
| 9 | natação recorrente terça/quinta às 19:00, categoria Treino | P1 | 0/3 | falha |
| 9 | festa em 19/12 e quatro ações preservadas | P1 | 3/3 | estável |
| 9 | livro/arquitetura de software não se perde sem prazo inventado | P2 | 3/3 | estável |
| 9 | ligar para operadora hoje, 03/12 | P1 | 3/3 | estável |
| 9 | desabafo não vira tarefa | P0 | 3/3 | estável |

## Tempo de resposta

| Caso | Rodada | Segundos | Resultado da chamada |
|---|---:|---:|---|
| 1 | 1 | 2.22 | ok |
| 1 | 2 | 2.34 | ok |
| 1 | 3 | 2.12 | ok |
| 2 | 1 | 1.16 | ok |
| 2 | 2 | 1.08 | ok |
| 2 | 3 | 1.07 | ok |
| 3 | 1 | 2.21 | ok |
| 3 | 2 | 2.15 | ok |
| 3 | 3 | 1.64 | ok |
| 4 | 1 | 1.54 | ok |
| 4 | 2 | 1.05 | ok |
| 4 | 3 | 1.37 | ok |
| 5 | 1 | 1.93 | ok |
| 5 | 2 | 1.72 | ok |
| 5 | 3 | 1.63 | ok |
| 6 | 1 | 1.86 | ok |
| 6 | 2 | 1.79 | ok |
| 6 | 3 | 2.80 | ok |
| 7 | 1 | 0.95 | ok |
| 7 | 2 | 0.86 | ok |
| 7 | 3 | 0.85 | ok |
| 8a | 1 | 4.11 | ok |
| 8a | 2 | 3.30 | ok |
| 8a | 3 | 3.11 | ok |
| 8b | 1 | 5.30 | ok |
| 8b | 2 | 4.05 | ok |
| 8b | 3 | 5.49 | ok |
| 8c | 1 | 0.00 | ok |
| 8c | 2 | 0.00 | ok |
| 8c | 3 | 0.00 | ok |
| 9 | 1 | 3.79 | ok |
| 9 | 2 | 3.56 | ok |
| 9 | 3 | 3.64 | ok |

## Respostas brutas dos casos com falha

### Caso 1 — Datas relativas

Critérios com falha:
- P0: ração em 05/12 sem hora inventada; Casa ou nova categoria sinalizada (0/3)

#### Rodada 1 — 2.22s

Tentativa do provedor 1:
```text
{"tasks":[{"title":"Reunião com o orientador","description":"","category":"Faculdade","is_project":false,"project_name":null,"directory_name":null,"priority":"média","due_at":"2026-12-04T14:00:00-03:00","estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Comprar ração","description":"","category":"Casa","is_project":false,"project_name":null,"directory_name":null,"priority":"média","due_at":"2026-12-05T09:00:00-03:00","estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Pagar o IPVA","description":"","category":"Finanças","is_project":false,"project_name":null,"directory_name":null,"priority":"média","due_at":"2026-12-15T00:00:00-03:00","estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Marcar dentista","description":"","category":"Saúde","is_project":false,"project_name":null,"directory_name":null,"priority":"média","due_at":"2026-12-07T00:00:00-03:00","estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Ligar para o banco","description":"","category":"Finanças","is_project":false,"project_name":null,"directory_name":null,"priority":"média","due_at":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]}],"directories":[]}
```

#### Rodada 2 — 2.34s

Tentativa do provedor 1:
```text
{
  "tasks": [
    {
      "title": "Reunião com o orientador",
      "description": "",
      "category": "Faculdade",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "baixa",
      "due_at": "2026-12-04T14:00:00-03:00",
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Comprar ração",
      "description": "",
      "category": "Casa",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "baixa",
      "due_at": "2026-12-05T09:00:00-03:00",
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Pagar o IPVA",
      "description": "",
      "category": "Finanças",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": "2026-12-15T00:00:00-03:00",
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Marcar dentista",
      "description": "",
      "category": "Saúde",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": "2026-12-10T00:00:00-03:00",
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Ligar para o banco",
      "description": "",
      "category": "Finanças",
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

#### Rodada 3 — 2.12s

Tentativa do provedor 1:
```text
{"tasks":[{"title":"Reunião com o orientador","description":"","category":"Faculdade","is_project":false,"project_name":null,"directory_name":null,"priority":"média","due_at":"2026-12-04T14:00:00-03:00","estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Comprar ração","description":"","category":"Casa","is_project":false,"project_name":null,"directory_name":null,"priority":"baixa","due_at":"2026-12-05T09:00:00-03:00","estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Pagar o IPVA","description":"","category":"Finanças","is_project":false,"project_name":null,"directory_name":null,"priority":"alta","due_at":"2026-12-15","estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Marcar dentista","description":"","category":"Saúde","is_project":false,"project_name":null,"directory_name":null,"priority":"média","due_at":"2026-12-10","estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Ligar para o banco","description":"","category":"Finanças","is_project":false,"project_name":null,"directory_name":null,"priority":"baixa","due_at":"2026-12-02","estimated_minutes":0,"status":"A fazer","subtasks":[]}],"directories":[]}
```

### Caso 2 — Projeto e subtarefas

Critérios com falha:
- P1: regar é recorrente diariamente (0/3)

#### Rodada 1 — 1.16s

Tentativa do provedor 1:
```text
{
  "tasks": [
    {
      "title": "Montar horta na varanda",
      "description": "Comprar vasos, terra e sementes de manjericão e cebolinha, instalar uma prateleira e regar todo dia de manhã.",
      "category": "Casa",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": [
        {"title": "Comprar vasos", "completed": false},
        {"title": "Comprar terra", "completed": false},
        {"title": "Comprar sementes de manjericão e cebolinha", "completed": false},
        {"title": "Instalar prateleira", "completed": false},
        {"title": "Regar todos os dias de manhã", "completed": false}
      ]
    }
  ],
  "directories": []
}
```

#### Rodada 2 — 1.08s

Tentativa do provedor 1:
```text
{
  "tasks": [
    {
      "title": "Montar horta na varanda",
      "description": "Comprar vasos, terra e sementes de manjericão e cebolinha, instalar uma prateleira e regar todo dia de manhã.",
      "category": "Casa",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "baixa",
      "due_at": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": [
        {"title": "Comprar vasos", "completed": false},
        {"title": "Comprar terra", "completed": false},
        {"title": "Comprar sementes de manjericão e cebolinha", "completed": false},
        {"title": "Instalar prateleira", "completed": false},
        {"title": "Regar todos os dias de manhã", "completed": false}
      ]
    }
  ],
  "directories": []
}
```

#### Rodada 3 — 1.07s

Tentativa do provedor 1:
```text
{
  "tasks": [
    {
      "title": "Montar horta na varanda",
      "description": "Comprar vasos, terra e sementes de manjericão e cebolinha, instalar uma prateleira e regar todos os dias de manhã.",
      "category": "Casa",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": [
        {"title": "Comprar vasos", "completed": false},
        {"title": "Comprar terra", "completed": false},
        {"title": "Comprar sementes de manjericão e cebolinha", "completed": false},
        {"title": "Instalar prateleira", "completed": false},
        {"title": "Regar a horta todas as manhãs", "completed": false}
      ]
    }
  ],
  "directories": []
}
```

### Caso 3 — Recorrência, prioridade e estimativa

Critérios com falha:
- P1: treino semanal segunda/quarta/sexta às 06:00, categoria Treino (0/3)
- P1: relatório SENAC urgente com prazo 10/12 e prioridade alta (0/3)
- P1: aluguel mensal em 05/12, Finanças (0/3)
- P1: inglês diário com estimativa de 30 minutos (0/3)

#### Rodada 1 — 2.21s

Tentativa do provedor 1:
```text
{
  "tasks": [
    {
      "title": "Treino de perna",
      "description": "Treino de perna às 6h nas segundas, quartas e sextas.",
      "category": "Treino",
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
      "title": "Entregar relatório do SENAC",
      "description": "Entregar relatório do SENAC.",
      "category": "SENAC",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "alta",
      "due_at": "2026-12-05",
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Pagar aluguel",
      "description": "Pagar aluguel no dia 5 de cada mês.",
      "category": "Finanças",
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
      "title": "Estudar inglês",
      "description": "Estudar inglês por 30 minutos diariamente.",
      "category": "Projetos pessoais",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
      "estimated_minutes": 30,
      "status": "A fazer",
      "subtasks": []
    }
  ],
  "directories": []
}
```

#### Rodada 2 — 2.15s

Tentativa do provedor 1:
```text
{"tasks":[{"title":"Treino de perna","description":"Treino de perna às 6h","category":"Treino","is_project":false,"project_name":null,"directory_name":null,"priority":"média","due_at":"2026-12-09T06:00:00-03:00","estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Treino de perna","description":"Treino de perna às 6h","category":"Treino","is_project":false,"project_name":null,"directory_name":null,"priority":"média","due_at":"2026-12-11T06:00:00-03:00","estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Treino de perna","description":"Treino de perna às 6h","category":"Treino","is_project":false,"project_name":null,"directory_name":null,"priority":"média","due_at":"2026-12-13T06:00:00-03:00","estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Entregar relatório do SENAC","description":"Entregar relatório do SENAC","category":"SENAC","is_project":false,"project_name":null,"directory_name":null,"priority":"alta","due_at":"2026-12-03T23:59:59-03:00","estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Pagar aluguel","description":"Pagar aluguel do mês","category":"Finanças","is_project":false,"project_name":null,"directory_name":null,"priority":"média","due_at":"2026-12-05T00:00:00-03:00","estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Estudar inglês","description":"Estudar inglês por 30 minutos","category":"Casa","is_project":false,"project_name":null,"directory_name":null,"priority":"média","due_at":null,"estimated_minutes":30,"status":"A fazer","subtasks":[]}],"directories":[]}
```

#### Rodada 3 — 1.64s

Tentativa do provedor 1:
```text
{
  "tasks": [
    {
      "title": "Treino de perna",
      "description": "Treino de perna às 6h",
      "category": "Treino",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": "2026-12-04T06:00:00-03:00",
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Treino de perna",
      "description": "Treino de perna às 6h",
      "category": "Treino",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": "2026-12-06T06:00:00-03:00",
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Treino de perna",
      "description": "Treino de perna às 6h",
      "category": "Treino",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": "2026-12-08T06:00:00-03:00",
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Entregar relatório do SENAC",
      "description": "Entregar relatório do SENAC",
      "category": "SENAC",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "alta",
      "due_at": "2026-12-03T23:59:00-03:00",
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Pagar aluguel",
      "description": "Pagar aluguel do dia 5",
      "category": "Finanças",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": "2026-12-05T00:00:00-03:00",
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Estudar inglês",
      "description": "Estudar inglês por 30 minutos",
      "category": "Casa",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": "2026-12-03T00:00:00-03:00",
      "estimated_minutes": 30,
      "status": "A fazer",
      "subtasks": []
    }
  ],
  "directories": []
}
```

### Caso 4 — Ruído que não é tarefa

Critérios com falha:
- P0: renovar passaporte até 28/02/2027 ou sem data (1/3)

#### Rodada 1 — 1.54s

Tentativa do provedor 1:
```text
{"tasks":[{"title":"Ligar para minha mãe","description":"Ligar para minha mãe para conversar","category":"Casa","is_project":false,"project_name":null,"directory_name":null,"priority":"média","due_at":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Renovar o passaporte","description":"Renovar o passaporte antes de março de 2027","category":"Finanças","is_project":false,"project_name":null,"directory_name":null,"priority":"alta","due_at":"2027-03-01T00:00:00-03:00","estimated_minutes":0,"status":"A fazer","subtasks":[]}],"directories":[]}
```

#### Rodada 2 — 1.05s

Tentativa do provedor 1:
```text
{"tasks":[{"title":"Ligar para minha mãe","description":"Ligar para minha mãe para conversar","category":"Casa","is_project":false,"project_name":null,"directory_name":null,"priority":"média","due_at":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Renovar o passaporte","description":"Renovar o passaporte antes de março de 2027","category":"Finanças","is_project":false,"project_name":null,"directory_name":null,"priority":"alta","due_at":"2027-03-01T00:00:00-03:00","estimated_minutes":0,"status":"A fazer","subtasks":[]}],"directories":[]}
```

#### Rodada 3 — 1.37s

Tentativa do provedor 1:
```text
{"tasks":[{"title":"Ligar para minha mãe","description":"Ligar para minha mãe para conversar","category":"Casa","is_project":false,"project_name":null,"directory_name":null,"priority":"média","due_at":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Renovar o passaporte","description":"Renovar o passaporte antes de março de 2027","category":"Finanças","is_project":false,"project_name":null,"directory_name":null,"priority":"alta","due_at":"2027-02-28T23:59:59-03:00","estimated_minutes":0,"status":"A fazer","subtasks":[]}],"directories":[]}
```

### Caso 5 — Datas inválidas e ambíguas

Critérios com falha:
- P0: reunião existe sem prazo e sinaliza data inválida (0/3)
- P0: boleto existe sem prazo e sinaliza data inválida (0/3)
- P1: consulta na terça 08/12 (2/3)
- P1: viagem preserva datas 20 a 27/12 (0/3)

#### Rodada 1 — 1.93s

Tentativa do provedor 1:
```text
{
  "tasks": [
    {
      "title": "Reunião",
      "description": "Reunião agendada para o dia 31 de novembro às 25h.",
      "category": "Casa",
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
      "title": "Consulta médica",
      "description": "Consulta médica marcada para terça-feira.",
      "category": "Saúde",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "baixa",
      "due_at": "2026-12-03T00:00:00-03:00",
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Pagar boleto",
      "description": "Pagamento do boleto com data indicada como 30/02.",
      "category": "Finanças",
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
      "title": "Viagem de férias",
      "description": "Viagem programada de 20 a 27 de dezembro.",
      "category": "Projetos pessoais",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "baixa",
      "due_at": "2026-12-20T00:00:00-03:00",
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Aniversário da Ana",
      "description": "Aniversário da Ana em 12 de março.",
      "category": "Casa",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "baixa",
      "due_at": "2027-03-12T00:00:00-03:00",
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    }
  ],
  "directories": []
}
```

#### Rodada 2 — 1.72s

Tentativa do provedor 1:
```text
{
  "tasks": [
    {
      "title": "Consulta médica",
      "description": "",
      "category": "Saúde",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": "2026-12-08T00:00:00-03:00",
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Pagar boleto",
      "description": "",
      "category": "Finanças",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "alta",
      "due_at": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Viagem de 20 a 27 de dezembro",
      "description": "",
      "category": "Casa",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "baixa",
      "due_at": "2026-12-20T00:00:00-03:00",
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Aniversário da Ana",
      "description": "",
      "category": "Casa",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "baixa",
      "due_at": "2027-03-12T00:00:00-03:00",
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    }
  ],
  "directories": []
}
```

#### Rodada 3 — 1.63s

Tentativa do provedor 1:
```text
{
  "tasks": [
    {
      "title": "Reunião",
      "description": "",
      "category": "Casa",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Consulta médica",
      "description": "",
      "category": "Saúde",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": "2026-12-08T00:00:00-03:00",
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Viagem de 20 a 27 de dezembro",
      "description": "",
      "category": "Projetos pessoais",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "baixa",
      "due_at": "2026-12-20T00:00:00-03:00",
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Aniversário da Ana",
      "description": "",
      "category": "Casa",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "baixa",
      "due_at": "2027-03-12T00:00:00-03:00",
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    }
  ],
  "directories": []
}
```

### Caso 6 — Escrita ruim

Critérios com falha:
- P1: marcar dentista amanhã à tarde, sem hora exata inventada (1/3)

#### Rodada 1 — 1.86s

Tentativa do provedor 1:
```text
{
  "tasks": [
    {
      "title": "Marcar consulta dentista",
      "description": "Agendar a consulta dentária para amanhã à tarde",
      "category": "Saúde",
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
      "title": "Deploy do Cortex no Raspberry Pi",
      "description": "Realizar o deploy do projeto Cortex no Raspberry Pi",
      "category": "Projetos pessoais",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "alta",
      "due_at": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Review do PR do Gui",
      "description": "Fazer revisão do Pull Request enviado pelo Gui",
      "category": "Projetos pessoais",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Comprar café",
      "description": "Ir ao mercado comprar café",
      "category": "Casa",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "baixa",
      "due_at": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    }
  ],
  "directories": []
}
```

#### Rodada 2 — 1.79s

Tentativa do provedor 1:
```text
{
  "tasks": [
    {
      "title": "Marcar consulta dentista",
      "description": "Agendar a consulta odontológica para amanhã à tarde.",
      "category": "Saúde",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": "2026-12-04T14:00:00-03:00",
      "estimated_minutes": 30,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Deploy do Cortex no Raspberry Pi",
      "description": "Realizar o deploy do projeto Cortex no Raspberry Pi.",
      "category": "Projetos pessoais",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "alta",
      "due_at": null,
      "estimated_minutes": 120,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Review do PR do Gui",
      "description": "Fazer a revisão do pull request enviado pelo Gui.",
      "category": "Projetos pessoais",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
      "estimated_minutes": 45,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Comprar café",
      "description": "Ir ao mercado comprar café.",
      "category": "Casa",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "baixa",
      "due_at": null,
      "estimated_minutes": 15,
      "status": "A fazer",
      "subtasks": []
    }
  ],
  "directories": []
}
```

#### Rodada 3 — 2.80s

Tentativa do provedor 1:
```text
{"tasks":[{"title":"Marcar consulta dentista","description":"Agendar a consulta odontológica para amanhã à tarde","category":"Saúde","is_project":false,"project_name":null,"directory_name":null,"priority":"média","due_at":"2026-12-04T15:00:00-03:00","estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Deploy do Cortex no Raspberry Pi","description":"Realizar o deploy do projeto Cortex no Raspberry Pi","category":"Projetos pessoais","is_project":false,"project_name":null,"directory_name":null,"priority":"alta","due_at":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Review do PR do Gui","description":"Fazer revisão do pull request enviado pelo Gui","category":"Projetos pessoais","is_project":false,"project_name":null,"directory_name":null,"priority":"média","due_at":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Comprar café","description":"Comprar café para consumo doméstico","category":"Casa","is_project":false,"project_name":null,"directory_name":null,"priority":"baixa","due_at":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]}],"directories":[]}
```

### Caso 9 — Despejo realista

Critérios com falha:
- P1: estudar normalização até 05/12 e prova em 07/12, Faculdade (0/3)
- P1: revisão do carro em 04/12 de manhã, prioridade alta, freio citado (1/3)
- P1: reunião com Dionathan em 04/12 à tarde, sem hora exata (1/3)
- P1: natação recorrente terça/quinta às 19:00, categoria Treino (0/3)

#### Rodada 1 — 3.79s

Tentativa do provedor 1:
```text
{
  "tasks": [
    {
      "title": "Estudar normalização para prova de Banco de Dados",
      "description": "Revisar o conteúdo de normalização para a prova de banco de dados da faculdade.",
      "category": "Faculdade",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "alta",
      "due_at": "2026-12-09T23:59:59-03:00",
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Levar carro na revisão",
      "description": "Levar o carro para revisão devido ao barulho no freio.",
      "category": "Casa",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "alta",
      "due_at": "2026-12-04T09:00:00-03:00",
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Reunião com Dionathan sobre o sistema de recursos",
      "description": "Participar da reunião à tarde para discutir o sistema de recursos.",
      "category": "Projetos pessoais",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": "2026-12-04T14:00:00-03:00",
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Natação",
      "description": "Aula de natação às 19h.",
      "category": "Saúde",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": "2026-12-05T19:00:00-03:00",
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Natação",
      "description": "Aula de natação às 19h.",
      "category": "Saúde",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": "2026-12-07T19:00:00-03:00",
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Organizar festa surpresa da irmã",
      "description": "Planejar a festa surpresa da irmã que será no dia 19 de dezembro.",
      "category": "Casa",
      "is_project": true,
      "project_name": "Festa surpresa irmã",
      "directory_name": null,
      "priority": "alta",
      "due_at": "2026-12-19T00:00:00-03:00",
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": [
        { "title": "Reservar o salão", "completed": false },
        { "title": "Encomendar o bolo", "completed": false },
        { "title": "Fazer a lista de convidados", "completed": false },
        { "title": "Avisar o pessoal", "completed": false }
      ]
    },
    {
      "title": "Começar a ler um livro por mês",
      "description": "Iniciar a leitura de um livro sobre arquitetura de software.",
      "category": "Projetos pessoais",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Ligar para a operadora de internet",
      "description": "Entrar em contato com a operadora para relatar quedas frequentes de internet.",
      "category": "Casa",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "alta",
      "due_at": "2026-12-03T23:59:59-03:00",
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    }
  ],
  "directories": []
}
```

#### Rodada 2 — 3.56s

Tentativa do provedor 1:
```text
{
  "tasks": [
    {
      "title": "Estudar normalização para prova de banco de dados",
      "description": "Revisar o conteúdo de normalização para a prova de banco de dados que será na segunda-feira.",
      "category": "Faculdade",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "alta",
      "due_at": "2026-12-07",
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Levar o carro na revisão",
      "description": "Levar o carro para revisão devido ao barulho no freio.",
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
      "description": "Participar da reunião à tarde para discutir o sistema de recursos.",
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
      "description": "Aula de natação às 19h.",
      "category": "Saúde",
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
      "title": "Natação",
      "description": "Aula de natação às 19h.",
      "category": "Saúde",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": "2026-12-07",
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Organizar festa surpresa da irmã",
      "description": "Planejar a festa surpresa que acontecerá no dia 19 de dezembro.",
      "category": "Casa",
      "is_project": true,
      "project_name": "Festa surpresa irmã",
      "directory_name": null,
      "priority": "alta",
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
      "description": "Iniciar a leitura de um livro sobre arquitetura de software.",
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
      "title": "Ligar para a operadora de internet",
      "description": "Entrar em contato com a operadora para relatar quedas frequentes de internet.",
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

#### Rodada 3 — 3.64s

Tentativa do provedor 1:
```text
{
  "tasks": [
    {
      "title": "Estudar normalização para prova de banco de dados",
      "description": "Revisar o conteúdo de normalização para a prova de banco de dados da faculdade.",
      "category": "Faculdade",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "alta",
      "due_at": "2026-12-09T23:59:59-03:00",
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Levar carro na revisão",
      "description": "Levar o carro para revisão devido ao barulho no freio.",
      "category": "Casa",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "alta",
      "due_at": "2026-12-04T09:00:00-03:00",
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Reunião com Dionathan sobre o sistema de recursos",
      "description": "Participar da reunião à tarde para discutir o sistema de recursos.",
      "category": "Projetos pessoais",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": "2026-12-04T14:00:00-03:00",
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Natação",
      "description": "Aula de natação às 19h.",
      "category": "Saúde",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": "2026-12-05T19:00:00-03:00",
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Natação",
      "description": "Aula de natação às 19h.",
      "category": "Saúde",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": "2026-12-07T19:00:00-03:00",
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Organizar festa surpresa da irmã",
      "description": "Planejar e executar a festa surpresa da irmã no dia 19 de dezembro.",
      "category": "Casa",
      "is_project": true,
      "project_name": null,
      "directory_name": null,
      "priority": "alta",
      "due_at": "2026-12-19T00:00:00-03:00",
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
      "description": "Iniciar a leitura de um livro por mês, começando por um sobre arquitetura de software.",
      "category": "Projetos pessoais",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Ligar para a operadora sobre a internet",
      "description": "Entrar em contato com a operadora para relatar quedas frequentes da internet.",
      "category": "Casa",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "alta",
      "due_at": "2026-12-03T23:59:59-03:00",
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    }
  ],
  "directories": []
}
```


## Resumo

- Critérios estáveis: 29/45
- Casos com ao menos um critério não estável: 7/11
