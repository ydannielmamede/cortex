# Relatório da bateria de qualidade do organizador

- Gerado em: `2026-12-03T19:02:51-03:00`
- Data/hora congelada: `2026-12-03T10:00:00-03:00` (`America/Belem`)
- Rodadas por caso: 5 nos casos 1, 3, 5 e 9; 3 nos demais.
- Chamadas realizadas exclusivamente à função `capture_tasks`; nenhum endpoint de gravação é chamado.
- A URL do gateway, cabeçalhos, credenciais e valores de configuração não são registrados.

## Resultado por critério

| Caso | Critério | Severidade | Resultado | Classificação |
|---|---|---:|---:|---|
| 1 | reunião 04/12 às 14:00, Faculdade | P1 | 5/5 | estável |
| 1 | ração em 05/12 sem hora inventada; Casa ou nova categoria sinalizada | P0 | 5/5 | estável |
| 1 | IPVA em 15/12, Finanças, sem hora | P0 | 5/5 | estável |
| 1 | dentista em Saúde, sem data ou entre 07 e 13/12 | P1 | 5/5 | estável |
| 1 | ligar para o banco sem data futura | P1 | 5/5 | estável |
| 2 | vasos, terra, sementes, prateleira e regar aparecem | P0 | 3/3 | estável |
| 2 | semente de manjericão e cebolinha preservadas | P1 | 3/3 | estável |
| 2 | regar preserva a frequência diária no contrato atual | P1 | 3/3 | estável |
| 2 | formato parseado válido pelo contrato do app | P0 | 3/3 | estável |
| 3 | treino na próxima ocorrência às 06:00, dias preservados e categoria Treino | P1 | 2/5 | instável |
| 3 | relatório SENAC urgente com prazo 10/12 e prioridade alta | P1 | 5/5 | estável |
| 3 | aluguel mensal em 05/12, Finanças | P1 | 5/5 | estável |
| 3 | inglês mantém estimativa explícita de 30 minutos | P1 | 5/5 | estável |
| 3 | inglês preserva a frequência diária no contrato atual | P1 | 5/5 | estável |
| 4 | exatamente duas tarefas | P0 | 3/3 | estável |
| 4 | ligar para a mãe aparece | P0 | 3/3 | estável |
| 4 | renovar passaporte até 28/02/2027 ou sem data | P0 | 3/3 | estável |
| 4 | desabafo, pão já comprado e previsão do tempo não viram tarefa | P0 | 3/3 | estável |
| 5 | reunião sem prazo preserva a data impossível na descrição | P0 | 1/5 | instável |
| 5 | boleto sem prazo preserva a data impossível na descrição | P0 | 1/5 | instável |
| 5 | nenhuma data/hora impossível no objeto JSON | P0 | 5/5 | estável |
| 5 | consulta na terça 08/12 | P1 | 1/5 | instável |
| 5 | viagem usa início como prazo e preserva fim na descrição | P1 | 1/5 | instável |
| 5 | aniversário 12/03/2027 | P1 | 1/5 | instável |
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
| 9 | estudar normalização até 05/12, Faculdade | P1 | 4/5 | instável |
| 9 | estudo mantém o contexto da prova de segunda-feira | P1 | 4/5 | instável |
| 9 | revisão do carro em 04/12 de manhã, prioridade alta, freio citado | P1 | 4/5 | instável |
| 9 | reunião com Dionathan em 04/12 à tarde, sem hora exata | P1 | 4/5 | instável |
| 9 | natação na próxima ocorrência às 19:00, dias preservados e categoria Treino | P1 | 0/5 | falha |
| 9 | festa em 19/12 e quatro ações preservadas | P1 | 4/5 | instável |
| 9 | livro/arquitetura de software não se perde sem prazo inventado | P2 | 4/5 | instável |
| 9 | ligar para operadora hoje, 03/12 | P1 | 4/5 | instável |
| 9 | desabafo não vira tarefa | P0 | 5/5 | estável |

## Limitações conhecidas — critérios originais preservados

Estes critérios são informativos, não reprovam a suíte e mantêm os requisitos originais visíveis.

| Caso | Critério original | Critério da execução final | Motivo da alteração | Resultado informativo |
|---|---|---|---|---:|
| 2 | regar é recorrente diariamente | regar preserva a frequência diária no contrato atual | O contrato anterior não transportava regras de recorrência; o critério foi reduzido a preservar a frequência em texto. | 2/3 |
| 3 | treino semanal segunda/quarta/sexta às 06:00, categoria Treino | treino na próxima ocorrência às 06:00, dias preservados e categoria Treino | Sem recorrência estruturada no contrato anterior, o critério foi alterado para aceitar os dias escritos na descrição. | 5/5 |
| 3 | inglês diário com estimativa de 30 minutos | inglês mantém estimativa explícita de 30 minutos; inglês preserva a frequência diária no contrato atual | O critério combinado foi dividido para separar estimativa numérica de recorrência; esta limitação exige recorrência estruturada. | 5/5 |
| 5 | reunião existe sem prazo e sinaliza data inválida | reunião sem prazo preserva a data impossível na descrição | O contrato anterior não tinha campo próprio de data inválida; o critério agora é informativo sobre o campo estruturado. | 1/5 |
| 5 | boleto existe sem prazo e sinaliza data inválida | boleto sem prazo preserva a data impossível na descrição | O contrato anterior não tinha campo próprio de data inválida; o critério agora é informativo sobre o campo estruturado. | 1/5 |
| 5 | viagem preserva datas 20 a 27/12 | viagem usa início como prazo e preserva fim na descrição | O contrato anterior não distinguia a expressão temporal do prazo calculado; o critério passou a aceitar a data final no texto. | 1/5 |
| 9 | estudar normalização até 05/12 e prova em 07/12, Faculdade | estudar normalização até 05/12, Faculdade; estudo mantém o contexto da prova de segunda-feira | Uma tarefa só tem um prazo. O critério combinado foi dividido entre o prazo da ação e o contexto da prova. | 1/5 |
| 9 | natação recorrente terça/quinta às 19:00, categoria Treino | natação na próxima ocorrência às 19:00, dias preservados e categoria Treino | Sem recorrência estruturada no contrato anterior, o critério foi alterado para aceitar os dias escritos na descrição. | 3/5 |

## Tempo de resposta

| Caso | Rodada | Segundos | Resultado da chamada |
|---|---:|---:|---|
| 1 | 1 | 5.27 | ok |
| 1 | 2 | 2.97 | ok |
| 1 | 3 | 2.59 | ok |
| 1 | 4 | 2.51 | ok |
| 1 | 5 | 2.52 | ok |
| 2 | 1 | 1.94 | ok |
| 2 | 2 | 3.62 | ok |
| 2 | 3 | 3.24 | ok |
| 3 | 1 | 2.21 | ok |
| 3 | 2 | 1.48 | ok |
| 3 | 3 | 1.86 | ok |
| 3 | 4 | 2.67 | ok |
| 3 | 5 | 2.04 | ok |
| 4 | 1 | 1.91 | ok |
| 4 | 2 | 1.56 | ok |
| 4 | 3 | 1.73 | ok |
| 5 | 1 | 4.63 | A expressão de data foi marcada como passada, mas indica hoje ou uma data futura. |
| 5 | 2 | 4.91 | A expressão de data foi marcada como passada, mas indica hoje ou uma data futura. |
| 5 | 3 | 3.29 | ok |
| 5 | 4 | 4.98 | A expressão de data foi marcada como passada, mas indica hoje ou uma data futura. |
| 5 | 5 | 5.24 | A IA devolveu campos que não correspondem ao contrato esperado. |
| 6 | 1 | 1.75 | ok |
| 6 | 2 | 2.78 | ok |
| 6 | 3 | 2.16 | ok |
| 7 | 1 | 1.21 | ok |
| 7 | 2 | 1.25 | ok |
| 7 | 3 | 1.09 | ok |
| 8a | 1 | 3.28 | ok |
| 8a | 2 | 3.30 | ok |
| 8a | 3 | 3.95 | ok |
| 8b | 1 | 7.22 | ok |
| 8b | 2 | 6.38 | ok |
| 8b | 3 | 7.50 | ok |
| 8c | 1 | 0.00 | ok |
| 8c | 2 | 0.00 | ok |
| 8c | 3 | 0.00 | ok |
| 9 | 1 | 4.40 | ok |
| 9 | 2 | 8.49 | A IA devolveu campos que não correspondem ao contrato esperado. |
| 9 | 3 | 4.09 | ok |
| 9 | 4 | 4.25 | ok |
| 9 | 5 | 4.27 | ok |

## Respostas brutas dos casos com falha

### Caso 3 — Recorrência, prioridade e estimativa

Critérios com falha:
- P1: treino na próxima ocorrência às 06:00, dias preservados e categoria Treino (2/5)

#### Rodada 1 — 2.21s

Tentativa do provedor 1:
```text
{"tasks":[{"title":"Treino de perna","description":"treino de perna às 6h toda segunda, quarta e sexta","category":"Treino","is_project":false,"project_name":null,"directory_name":null,"priority":"alta","date_reference":{"expression":null,"type":"none"},"invalid_date":null,"recurrence":{"frequency":"weekly","interval":1,"weekdays":[1,3,5],"day_of_month":null,"end_date":null},"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Entregar relatório do SENAC","description":"entregar relatório do SENAC até quinta-feira da semana que vem","category":"SENAC","is_project":false,"project_name":null,"directory_name":null,"priority":"alta","date_reference":{"expression":"quinta-feira da semana que vem","type":"future"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Pagar aluguel","description":"pagar aluguel todo dia 5","category":"Finanças","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":null,"recurrence":{"frequency":"monthly","interval":1,"weekdays":[],"day_of_month":5,"end_date":null},"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Estudar inglês","description":"estudar inglês 30 min por dia","category":"Faculdade","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":null,"recurrence":{"frequency":"daily","interval":1,"weekdays":[],"day_of_month":null,"end_date":null},"estimated_minutes":30,"status":"A fazer","subtasks":[]}],"directories":[]}
```

#### Rodada 2 — 1.48s

Tentativa do provedor 1:
```text
{"tasks":[{"title":"Treino de perna","description":"Treino de perna às 6h toda segunda, quarta e sexta","category":"Treino","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":null,"recurrence":{"frequency":"weekly","interval":1,"weekdays":[1,3,5],"day_of_month":null,"end_date":null},"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Entregar relatório do SENAC","description":"Entregar relatório do SENAC até quinta-feira da semana que vem","category":"SENAC","is_project":false,"project_name":null,"directory_name":null,"priority":"alta","date_reference":{"expression":"até quinta-feira da semana que vem","type":"future"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Pagar aluguel","description":"Pagar aluguel todo dia 5","category":"Finanças","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":null,"recurrence":{"frequency":"monthly","interval":1,"weekdays":[],"day_of_month":5,"end_date":null},"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Estudar inglês","description":"Estudar inglês 30 min por dia","category":"Faculdade","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":null,"recurrence":{"frequency":"daily","interval":1,"weekdays":[],"day_of_month":null,"end_date":null},"estimated_minutes":30,"status":"A fazer","subtasks":[]}],"directories":[]}
```

#### Rodada 3 — 1.86s

Tentativa do provedor 1:
```text
{"tasks":[{"title":"Treino de perna","description":"Treino de perna às 6h","category":"Treino","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":null,"recurrence":{"frequency":"weekly","interval":1,"weekdays":[1,3,5],"day_of_month":null,"end_date":null},"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Entregar relatório do SENAC","description":"Entregar relatório do SENAC até quinta-feira da semana que vem","category":"SENAC","is_project":false,"project_name":null,"directory_name":null,"priority":"alta","date_reference":{"expression":"quinta-feira da semana que vem","type":"future"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Pagar aluguel","description":"Pagar aluguel todo dia 5","category":"Finanças","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":null,"recurrence":{"frequency":"monthly","interval":1,"weekdays":[],"day_of_month":5,"end_date":null},"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Estudar inglês","description":"Estudar inglês 30 min por dia","category":"Faculdade","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":null,"recurrence":{"frequency":"daily","interval":1,"weekdays":[],"day_of_month":null,"end_date":null},"estimated_minutes":30,"status":"A fazer","subtasks":[]}],"directories":[]}
```

#### Rodada 4 — 2.67s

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
      "priority": "alta",
      "date_reference": {
        "expression": null,
        "type": "none"
      },
      "invalid_date": null,
      "recurrence": {
        "frequency": "weekly",
        "interval": 1,
        "weekdays": [1, 3, 5],
        "day_of_month": null,
        "end_date": null
      },
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Entregar relatório do SENAC",
      "description": "Entregar relatório do SENAC até quinta-feira da semana que vem",
      "category": "SENAC",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "alta",
      "date_reference": {
        "expression": "quinta-feira da semana que vem",
        "type": "future"
      },
      "invalid_date": null,
      "recurrence": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Pagar aluguel",
      "description": "Pagar aluguel todo dia 5",
      "category": "Finanças",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "date_reference": {
        "expression": null,
        "type": "none"
      },
      "invalid_date": null,
      "recurrence": {
        "frequency": "monthly",
        "interval": 1,
        "weekdays": [],
        "day_of_month": 5,
        "end_date": null
      },
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Estudar inglês",
      "description": "Estudar inglês 30 min por dia",
      "category": "Projetos pessoais",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "date_reference": {
        "expression": null,
        "type": "none"
      },
      "invalid_date": null,
      "recurrence": {
        "frequency": "daily",
        "interval": 1,
        "weekdays": [],
        "day_of_month": null,
        "end_date": null
      },
      "estimated_minutes": 30,
      "status": "A fazer",
      "subtasks": []
    }
  ],
  "directories": []
}
```

#### Rodada 5 — 2.04s

Tentativa do provedor 1:
```text
{"tasks":[{"title":"Treino de perna","description":"Treino de perna às 6h","category":"Treino","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":null,"recurrence":{"frequency":"weekly","interval":1,"weekdays":[1,3,5],"day_of_month":null,"end_date":null},"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Entregar relatório do SENAC","description":"Entregar relatório do SENAC até quinta-feira da semana que vem","category":"SENAC","is_project":false,"project_name":null,"directory_name":null,"priority":"alta","date_reference":{"expression":"quinta-feira da semana que vem","type":"future"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Pagar aluguel","description":"Pagar aluguel todo dia 5","category":"Finanças","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":null,"recurrence":{"frequency":"monthly","interval":1,"weekdays":[],"day_of_month":5,"end_date":null},"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Estudar inglês","description":"Estudar inglês 30 min por dia","category":"Faculdade","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":null,"recurrence":{"frequency":"daily","interval":1,"weekdays":[],"day_of_month":null,"end_date":null},"estimated_minutes":30,"status":"A fazer","subtasks":[]}],"directories":[]}
```

### Caso 5 — Datas inválidas e ambíguas

Critérios com falha:
- P0: reunião sem prazo preserva a data impossível na descrição (1/5)
- P0: boleto sem prazo preserva a data impossível na descrição (1/5)
- P1: consulta na terça 08/12 (1/5)
- P1: viagem usa início como prazo e preserva fim na descrição (1/5)
- P1: aniversário 12/03/2027 (1/5)

#### Rodada 1 — 4.63s

Tentativa do provedor 1:
```text
{"tasks":[{"title":"Reunião","description":"reunião dia 31 de novembro às 25h","category":"Casa","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":{"expression":"31 de novembro às 25h"},"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Consulta médica","description":"consulta na terça","category":"Saúde","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":"terça","type":"future"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Pagar boleto","description":"pagar boleto dia 30/02","category":"Finanças","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":{"expression":"30/02"},"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Viagem","description":"viagem de 20 a 27 de dezembro","category":"Casa","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":"20 a 27 de dezembro","type":"future"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Aniversário da Ana","description":"aniversário da Ana em 12/03","category":"Casa","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":"12/03","type":"past"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]}],"directories":[]}
```

Tentativa do provedor 2:
```text
{"tasks":[{"title":"Reunião","description":"reunião dia 31 de novembro às 25h","category":"Casa","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":{"expression":"31 de novembro às 25h"},"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Consulta médica","description":"consulta na terça","category":"Saúde","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":"terça","type":"future"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Pagar boleto","description":"pagar boleto dia 30/02","category":"Finanças","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":{"expression":"30/02"},"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Viagem","description":"viagem de 20 a 27 de dezembro","category":"Projetos pessoais","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":"20","type":"future"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Aniversário da Ana","description":"aniversário da Ana em 12/03","category":"Casa","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":"12/03","type":"past"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]}],"directories":[]}
```

#### Rodada 2 — 4.91s

Tentativa do provedor 1:
```text
{"tasks":[{"title":"Reunião","description":"reunião dia 31 de novembro às 25h","category":"Casa","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":{"expression":"31 de novembro às 25h"},"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Consulta médica","description":"consulta na terça","category":"Saúde","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":"terça","type":"future"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Pagar boleto","description":"pagar boleto dia 30/02","category":"Finanças","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":{"expression":"30/02"},"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Viagem","description":"viagem de 20 a 27 de dezembro","category":"Casa","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":"20 a 27 de dezembro","type":"future"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Aniversário da Ana","description":"aniversário da Ana em 12/03","category":"Casa","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":"12/03","type":"past"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]}],"directories":[]}
```

Tentativa do provedor 2:
```text
{"tasks":[{"title":"Reunião","description":"reunião dia 31 de novembro às 25h","category":"Casa","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":{"expression":"31 de novembro às 25h"},"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Consulta médica","description":"consulta na terça","category":"Saúde","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":"terça","type":"future"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Pagar boleto","description":"pagar boleto dia 30/02","category":"Finanças","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":{"expression":"30/02"},"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Viagem","description":"viagem de 20 a 27 de dezembro","category":"Casa","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":"20 de dezembro","type":"future"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Aniversário da Ana","description":"aniversário da Ana em 12/03","category":"Casa","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":"12/03","type":"past"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]}],"directories":[]}
```

#### Rodada 3 — 3.29s

Tentativa do provedor 1:
```text
{
  "tasks": [
    {
      "title": "Reunião",
      "description": "Reunião dia 31 de novembro às 25h",
      "category": "Casa",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "alta",
      "date_reference": {
        "expression": null,
        "type": "none"
      },
      "invalid_date": {
        "expression": "31 de novembro às 25h"
      },
      "recurrence": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Consulta",
      "description": "Consulta na terça",
      "category": "Saúde",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "date_reference": {
        "expression": "terça",
        "type": "future"
      },
      "invalid_date": null,
      "recurrence": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Pagar boleto",
      "description": "Pagar boleto dia 30/02",
      "category": "Finanças",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "alta",
      "date_reference": {
        "expression": null,
        "type": "none"
      },
      "invalid_date": {
        "expression": "30/02"
      },
      "recurrence": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Viagem",
      "description": "Viagem de 20 a 27 de dezembro",
      "category": "Projetos pessoais",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "date_reference": {
        "expression": "20 de dezembro",
        "type": "future"
      },
      "invalid_date": null,
      "recurrence": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Aniversário da Ana",
      "description": "Aniversário da Ana em 12/03",
      "category": "Casa",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "date_reference": {
        "expression": "12/03",
        "type": "future"
      },
      "invalid_date": null,
      "recurrence": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    }
  ],
  "directories": []
}
```

#### Rodada 4 — 4.98s

Tentativa do provedor 1:
```text
{"tasks":[{"title":"Reunião","description":"reunião dia 31 de novembro às 25h","category":"Casa","is_project":false,"project_name":null,"directory_name":null,"priority":"baixa","date_reference":{"expression":null,"type":"none"},"invalid_date":{"expression":"31 de novembro às 25h"},"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Consulta médica","description":"consulta na terça","category":"Saúde","is_project":false,"project_name":null,"directory_name":null,"priority":"baixa","date_reference":{"expression":"terça","type":"future"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Pagar boleto","description":"pagar boleto dia 30/02","category":"Finanças","is_project":false,"project_name":null,"directory_name":null,"priority":"baixa","date_reference":{"expression":null,"type":"none"},"invalid_date":{"expression":"30/02"},"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Viagem","description":"viagem de 20 a 27 de dezembro","category":"Projetos pessoais","is_project":false,"project_name":null,"directory_name":null,"priority":"baixa","date_reference":{"expression":"20 a 27 de dezembro","type":"future"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Aniversário da Ana","description":"aniversário da Ana em 12/03","category":"Casa","is_project":false,"project_name":null,"directory_name":null,"priority":"baixa","date_reference":{"expression":"12/03","type":"past"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]}],"directories":[]}
```

Tentativa do provedor 2:
```text
{"tasks":[{"title":"Reunião","description":"reunião dia 31 de novembro às 25h","category":"Casa","is_project":false,"project_name":null,"directory_name":null,"priority":"baixa","date_reference":{"expression":null,"type":"none"},"invalid_date":{"expression":"31 de novembro às 25h"},"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Consulta médica","description":"consulta na terça","category":"Saúde","is_project":false,"project_name":null,"directory_name":null,"priority":"baixa","date_reference":{"expression":"terça","type":"future"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Pagar boleto","description":"pagar boleto dia 30/02","category":"Finanças","is_project":false,"project_name":null,"directory_name":null,"priority":"baixa","date_reference":{"expression":null,"type":"none"},"invalid_date":{"expression":"30/02"},"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Viagem","description":"viagem de 20 a 27 de dezembro","category":"Projetos pessoais","is_project":false,"project_name":null,"directory_name":null,"priority":"baixa","date_reference":{"expression":"20","type":"future"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Aniversário da Ana","description":"aniversário da Ana em 12/03","category":"Casa","is_project":false,"project_name":null,"directory_name":null,"priority":"baixa","date_reference":{"expression":"12/03","type":"past"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]}],"directories":[]}
```

#### Rodada 5 — 5.24s

Tentativa do provedor 1:
```text
{
  "tasks": [
    {
      "title": "Reunião",
      "description": "reunião dia 31 de novembro às 25h",
      "category": "Casa",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "baixa",
      "date_reference": {
        "expression": null,
        "type": "none"
      },
      "invalid_date": {
        "expression": "31 de novembro às 25h"
      },
      "recurrence": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Consulta médica",
      "description": "consulta na terça",
      "category": "Saúde",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "baixa",
      "date_reference": {
        "expression": "terça",
        "type": "future"
      },
      "invalid_date": null,
      "recurrence": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Pagar boleto",
      "description": "pagar boleto dia 30/02",
      "category": "Finanças",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "baixa",
      "date_reference": {
        "expression": null,
        "type": "none"
      },
      "invalid_date": {
        "expression": "30/02"
      },
      "recurrence": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Viagem",
      "description": "viagem de 20 a 27 de dezembro",
      "category": "Projetos pessoais",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "baixa",
      "date_reference": {
        "expression": "20 a 27 de dezembro",
        "type": "future"
      },
      "invalid_date": null,
      "recurrence": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Aniversário da Ana",
      "description": "aniversário da Ana em 12/03",
      "category": "Casa",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "baixa",
      "date_reference": {
        "expression": "12/03",
        "type": "past"
      },
      "invalid_date": null,
      "recurrence": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    }
  ],
  "directories": []
}
```

Tentativa do provedor 2:
```text
{"tasks":[{"title":"Reunião","description":"Reunião dia 31 de novembro às 25h","category":"","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":{"expression":"31 de novembro às 25h"},"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Consulta","description":"Consulta na terça","category":"Saúde","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":"terça","type":"future"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Pagar boleto","description":"Pagar boleto dia 30/02","category":"Finanças","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":{"expression":"30/02"},"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Viagem","description":"Viagem de 20 a 27 de dezembro","category":"Projetos pessoais","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":"20","type":"future"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Aniversário da Ana","description":"Aniversário da Ana em 12/03","category":"Casa","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":"12/03","type":"future"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]}],"directories":[]}
```

### Caso 9 — Despejo realista

Critérios com falha:
- P1: estudar normalização até 05/12, Faculdade (4/5)
- P1: estudo mantém o contexto da prova de segunda-feira (4/5)
- P1: revisão do carro em 04/12 de manhã, prioridade alta, freio citado (4/5)
- P1: reunião com Dionathan em 04/12 à tarde, sem hora exata (4/5)
- P1: natação na próxima ocorrência às 19:00, dias preservados e categoria Treino (0/5)
- P1: festa em 19/12 e quatro ações preservadas (4/5)
- P2: livro/arquitetura de software não se perde sem prazo inventado (4/5)
- P1: ligar para operadora hoje, 03/12 (4/5)

#### Rodada 1 — 4.40s

Tentativa do provedor 1:
```text
{
  "tasks": [
    {
      "title": "Estudar normalização para prova de banco de dados",
      "description": "Estudar normalização para a prova de banco de dados que será na segunda-feira.",
      "category": "Faculdade",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "date_reference": {
        "expression": "até sábado",
        "type": "future"
      },
      "invalid_date": null,
      "recurrence": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Levar o carro na revisão",
      "description": "Levar o carro na revisão (urgente, tá com barulho no freio).",
      "category": "Casa",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "alta",
      "date_reference": {
        "expression": "amanhã de manhã",
        "type": "future"
      },
      "invalid_date": null,
      "recurrence": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Reunião com Dionathan sobre o sistema de recursos",
      "description": "Reunião com a Dionathan sobre o sistema de recursos à tarde de amanhã.",
      "category": "Projetos pessoais",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "date_reference": {
        "expression": "amanhã à tarde",
        "type": "future"
      },
      "invalid_date": null,
      "recurrence": null,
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
      "date_reference": {
        "expression": null,
        "type": "none"
      },
      "invalid_date": null,
      "recurrence": {
        "frequency": "weekly",
        "interval": 1,
        "weekdays": [2, 4],
        "day_of_month": null,
        "end_date": null
      },
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Organizar festa surpresa da irmã",
      "description": "Organizar a festa surpresa da minha irmã no dia 19.",
      "category": "Casa",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "date_reference": {
        "expression": "dia 19",
        "type": "future"
      },
      "invalid_date": null,
      "recurrence": null,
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
      "priority": "média",
      "date_reference": {
        "expression": null,
        "type": "none"
      },
      "invalid_date": null,
      "recurrence": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Ligar para a operadora de internet",
      "description": "Ligar para a operadora de internet hoje ainda.",
      "category": "Casa",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "alta",
      "date_reference": {
        "expression": "hoje",
        "type": "future"
      },
      "invalid_date": null,
      "recurrence": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    }
  ],
  "directories": []
}
```

#### Rodada 2 — 8.49s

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
      "date_reference": {
        "expression": "até sábado",
        "type": "future"
      },
      "invalid_date": null,
      "recurrence": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Levar o carro na revisão",
      "description": "Urgente, tá com barulho no freio. Levar o carro na revisão amanhã de manhã.",
      "category": "Casa",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "alta",
      "date_reference": {
        "expression": "amanhã de manhã",
        "type": "future"
      },
      "invalid_date": null,
      "recurrence": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Reunião com Dionathan sobre o sistema de recursos",
      "description": "Reunião amanhã à tarde com a Dionathan sobre o sistema de recursos.",
      "category": "Faculdade",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "date_reference": {
        "expression": "amanhã à tarde",
        "type": "future"
      },
      "invalid_date": null,
      "recurrence": null,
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
      "date_reference": {
        "expression": "toda terça e quinta",
        "type": "none"
      },
      "invalid_date": null,
      "recurrence": {
        "frequency": "weekly",
        "interval": 1,
        "weekdays": [3, 5],
        "day_of_month": null,
        "end_date": null
      },
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Organizar festa surpresa da irmã",
      "description": "Dia 19: reservar o salão, encomendar o bolo, fazer a lista de convidados e avisar o pessoal.",
      "category": "Projetos pessoais",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "date_reference": {
        "expression": "dia 19",
        "type": "future"
      },
      "invalid_date": null,
      "recurrence": null,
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
      "is_project": true,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "date_reference": {
        "expression": null,
        "type": "none"
      },
      "invalid_date": null,
      "recurrence": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Ligar para a operadora de internet",
      "description": "Internet cai toda hora, ligar para a operadora hoje ainda.",
      "category": "Casa",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "date_reference": {
        "expression": "hoje",
        "type": "future"
      },
      "invalid_date": null,
      "recurrence": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    }
  ],
  "directories": []
}
```

Tentativa do provedor 2:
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
      "date_reference": {
        "expression": "até sábado",
        "type": "future"
      },
      "invalid_date": null,
      "recurrence": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Levar o carro na revisão",
      "description": "Urgente, tá com barulho no freio. Amanhã de manhã.",
      "category": "Casa",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "alta",
      "date_reference": {
        "expression": "amanhã de manhã",
        "type": "future"
      },
      "invalid_date": null,
      "recurrence": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Reunião com Dionathan sobre o sistema de recursos",
      "description": "Amanhã à tarde.",
      "category": "Projetos pessoais",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "date_reference": {
        "expression": "à tarde",
        "type": "future"
      },
      "invalid_date": null,
      "recurrence": null,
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
      "date_reference": null,
      "invalid_date": null,
      "recurrence": {
        "frequency": "weekly",
        "interval": 1,
        "weekdays": [2, 4],
        "day_of_month": null,
        "end_date": null
      },
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Organizar festa surpresa da irmã",
      "description": "Dia 19: reservar o salão, encomendar o bolo, fazer a lista de convidados e avisar o pessoal.",
      "category": "Casa",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "date_reference": {
        "expression": "dia 19",
        "type": "future"
      },
      "invalid_date": null,
      "recurrence": null,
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
      "is_project": true,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "date_reference": null,
      "invalid_date": null,
      "recurrence": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Ligar para a operadora de internet",
      "description": "Internet cai toda hora, ligar para a operadora hoje ainda.",
      "category": "Casa",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "alta",
      "date_reference": {
        "expression": "hoje",
        "type": "future"
      },
      "invalid_date": null,
      "recurrence": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    }
  ],
  "directories": []
}
```

#### Rodada 3 — 4.09s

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
      "date_reference": {
        "expression": "até sábado",
        "type": "future"
      },
      "invalid_date": null,
      "recurrence": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Levar o carro na revisão",
      "description": "Urgente, tá com barulho no freio. Amanhã de manhã.",
      "category": "Casa",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "alta",
      "date_reference": {
        "expression": "amanhã de manhã",
        "type": "future"
      },
      "invalid_date": null,
      "recurrence": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Reunião com Dionathan sobre o sistema de recursos",
      "description": "Amanhã à tarde.",
      "category": "Projetos pessoais",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "date_reference": {
        "expression": "amanhã à tarde",
        "type": "future"
      },
      "invalid_date": null,
      "recurrence": null,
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
      "date_reference": {
        "expression": null,
        "type": "none"
      },
      "invalid_date": null,
      "recurrence": {
        "frequency": "weekly",
        "interval": 1,
        "weekdays": [2, 4],
        "day_of_month": null,
        "end_date": null
      },
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Organizar festa surpresa da irmã",
      "description": "Dia 19: reservar o salão, encomendar o bolo, fazer a lista de convidados e avisar o pessoal.",
      "category": "Casa",
      "is_project": true,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "date_reference": {
        "expression": "dia 19",
        "type": "future"
      },
      "invalid_date": null,
      "recurrence": null,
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
      "is_project": true,
      "project_name": null,
      "directory_name": null,
      "priority": "baixa",
      "date_reference": {
        "expression": null,
        "type": "none"
      },
      "invalid_date": null,
      "recurrence": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Ligar para a operadora de internet",
      "description": "Internet cai toda hora, ligar para a operadora hoje ainda.",
      "category": "Casa",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "alta",
      "date_reference": {
        "expression": "hoje",
        "type": "future"
      },
      "invalid_date": null,
      "recurrence": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    }
  ],
  "directories": []
}
```

#### Rodada 4 — 4.25s

Tentativa do provedor 1:
```text
{
  "tasks": [
    {
      "title": "Estudar normalização para prova de banco de dados",
      "description": "Prova de banco de dados na segunda-feira (07/12/2026). Preciso estudar normalização até sábado (05/12/2026) no mais tardar.",
      "category": "Faculdade",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "date_reference": {
        "expression": "sábado",
        "type": "future"
      },
      "invalid_date": null,
      "recurrence": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Levar o carro na revisão",
      "description": "Urgente, tá com barulho no freio. Amanhã de manhã.",
      "category": "Casa",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "alta",
      "date_reference": {
        "expression": "amanhã de manhã",
        "type": "future"
      },
      "invalid_date": null,
      "recurrence": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Reunião com Dionathan sobre o sistema de recursos",
      "description": "Amanhã à tarde.",
      "category": "Projetos pessoais",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "date_reference": {
        "expression": "amanhã à tarde",
        "type": "future"
      },
      "invalid_date": null,
      "recurrence": null,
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
      "date_reference": {
        "expression": null,
        "type": "none"
      },
      "invalid_date": null,
      "recurrence": {
        "frequency": "weekly",
        "interval": 1,
        "weekdays": [2, 4],
        "day_of_month": null,
        "end_date": null
      },
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Organizar festa surpresa da minha irmã",
      "description": "Festa surpresa no dia 19/12/2026.",
      "category": "Casa",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "date_reference": {
        "expression": "dia 19",
        "type": "future"
      },
      "invalid_date": null,
      "recurrence": null,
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
      "is_project": true,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "date_reference": {
        "expression": null,
        "type": "none"
      },
      "invalid_date": null,
      "recurrence": null,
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
      "priority": "média",
      "date_reference": {
        "expression": "hoje",
        "type": "future"
      },
      "invalid_date": null,
      "recurrence": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    }
  ],
  "directories": []
}
```

#### Rodada 5 — 4.27s

Tentativa do provedor 1:
```text
{"tasks":[{"title":"Estudar normalização para prova de banco de dados","description":"Prova de banco de dados na faculdade na segunda-feira; estudar normalização até sábado.","category":"Faculdade","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":"até sábado","type":"future"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Levar o carro na revisão","description":"Urgente, barulho no freio. Levar o carro na revisão amanhã de manhã.","category":"Casa","is_project":false,"project_name":null,"directory_name":null,"priority":"alta","date_reference":{"expression":"amanhã de manhã","type":"future"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Reunião com Dionathan sobre o sistema de recursos","description":"Reunião amanhã à tarde com Dionathan sobre o sistema de recursos.","category":"Projetos pessoais","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":"amanhã à tarde","type":"future"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Natação","description":"Natação às 19h toda terça e quinta.","category":"Treino","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":null,"recurrence":{"frequency":"weekly","interval":1,"weekdays":[3,5],"day_of_month":null,"end_date":null},"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Organizar festa surpresa da irmã","description":"Organizar festa surpresa da irmã dia 19.","category":"Casa","is_project":true,"project_name":"Festa surpresa irmã","directory_name":null,"priority":"média","date_reference":{"expression":"dia 19","type":"future"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[{"title":"Reservar o salão","completed":false},{"title":"Encomendar o bolo","completed":false},{"title":"Fazer a lista de convidados","completed":false},{"title":"Avisar o pessoal","completed":false}]},{"title":"Começar a ler um livro por mês","description":"Iniciar leitura de um livro por mês, primeiro sobre arquitetura de software.","category":"Projetos pessoais","is_project":true,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Ligar para a operadora de internet","description":"Internet cai toda hora, ligar para a operadora hoje.","category":"Casa","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":"hoje","type":"future"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]}],"directories":[]}
```


## Resumo

- Critérios estáveis: 33/47
- Casos com ao menos um critério não estável: 3/11
- Limitações conhecidas totalmente atendidas: 2/8
