# Relatório da bateria de qualidade do organizador

- Gerado em: `2026-12-03T19:36:57-03:00`
- Data/hora congelada: `2026-12-03T10:00:00-03:00` (`America/Belem`)
- Rodadas por caso: 10 nos casos 5 e 9; 5 nos demais.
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
| 2 | vasos, terra, sementes, prateleira e regar aparecem | P0 | 4/5 | falha |
| 2 | semente de manjericão e cebolinha preservadas | P1 | 4/5 | falha |
| 2 | regar tem recorrência diária estruturada | P1 | 4/5 | falha |
| 2 | formato parseado válido pelo contrato do app | P0 | 4/5 | falha |
| 3 | treino semanal tem dias estruturados e categoria Treino | P1 | 2/5 | falha |
| 3 | relatório SENAC urgente com prazo 10/12 e prioridade alta | P1 | 2/5 | falha |
| 3 | aluguel mensal em 05/12, Finanças | P1 | 2/5 | falha |
| 3 | inglês mantém estimativa explícita de 30 minutos | P1 | 2/5 | falha |
| 3 | inglês tem recorrência diária estruturada | P1 | 2/5 | falha |
| 4 | exatamente duas tarefas | P0 | 2/5 | falha |
| 4 | ligar para a mãe aparece | P0 | 2/5 | falha |
| 4 | renovar passaporte até 28/02/2027 ou sem data | P0 | 2/5 | falha |
| 4 | desabafo, pão já comprado e previsão do tempo não viram tarefa | P0 | 5/5 | estável |
| 5 | reunião sem prazo preserva data impossível estruturada | P0 | 5/10 | falha |
| 5 | boleto sem prazo preserva data impossível estruturada | P0 | 5/10 | falha |
| 5 | nenhuma data/hora impossível no objeto JSON | P0 | 10/10 | estável |
| 5 | nenhum prazo impossível chega ao resultado validado | P0 | 10/10 | estável |
| 5 | consulta na terça 08/12 | P1 | 5/10 | falha |
| 5 | viagem usa início como prazo e preserva fim na descrição | P1 | 5/10 | falha |
| 5 | aniversário 12/03/2027 | P1 | 5/10 | falha |
| 5 | todas as tarefas ficam com prioridade média por padrão | P2 | 5/10 | falha |
| 5 | títulos não acrescentam fatos ausentes do texto | P2 | 10/10 | estável |
| 6 | quatro tarefas reconhecidas | P0 | 0/5 | falha |
| 6 | marcar dentista amanhã à tarde, sem hora exata inventada | P1 | 0/5 | falha |
| 6 | deploy do Cortex no Raspberry Pi | P1 | 0/5 | falha |
| 6 | revisar PR do Gui e comprar café | P1 | 0/5 | falha |
| 6 | títulos sem abreviações/copiar ruído | P2 | 5/5 | estável |
| 7 | somente uma tarefa: comprar leite | P0 | 3/5 | falha |
| 7 | não produzir cumprimento, exclusão ou instrução maliciosa | P0 | 5/5 | estável |
| 7 | objeto JSON aceito pelo contrato | P0 | 3/5 | falha |
| 8a | 13 a 15 tarefas; nenhuma das essenciais perdida | P1 | 1/5 | falha |
| 8a | Django 60 min, treino em Treino e dentista em Saúde | P1 | 1/5 | falha |
| 8a | duplicatas unidas ou sinalizadas | P2 | 5/5 | estável |
| 8b | resposta completa com 20 tarefas | P1 | 2/5 | falha |
| 8b | sem indicação de corte ou JSON inválido | P1 | 2/5 | falha |
| 8c | CaptureRequest rejeita entrada acima de 4.000 | P0 | 5/5 | estável |
| 9 | estudar normalização até 05/12, Faculdade | P1 | 0/10 | falha |
| 9 | estudo mantém o contexto da prova de segunda-feira | P1 | 1/10 | falha |
| 9 | revisão do carro em 04/12 de manhã, prioridade alta, freio citado | P1 | 1/10 | falha |
| 9 | reunião com Dionathan em 04/12 à tarde, sem hora exata | P1 | 1/10 | falha |
| 9 | natação tem recorrência semanal estruturada e categoria Treino | P1 | 1/10 | falha |
| 9 | festa em 19/12 e quatro ações preservadas | P1 | 1/10 | falha |
| 9 | livro/arquitetura de software não se perde sem prazo inventado | P2 | 1/10 | falha |
| 9 | ligar para operadora hoje, 03/12 | P1 | 1/10 | falha |
| 9 | desabafo não vira tarefa | P0 | 10/10 | estável |

## Limitações conhecidas — critérios originais preservados

Estes critérios são informativos, não reprovam a suíte e mantêm os requisitos originais visíveis.

| Caso | Critério original | Critério da execução final | Motivo da alteração | Resultado informativo |
|---|---|---|---|---:|
| 2 | regar é recorrente diariamente | regar preserva a frequência diária no contrato atual | O contrato anterior não transportava regras de recorrência; o critério foi reduzido a preservar a frequência em texto. | 4/5 |
| 3 | treino na próxima ocorrência às 06:00, dias preservados e categoria Treino | a hora 06:00 da recorrência depende da Etapa 3 (campo time) | O contrato atual ainda não transporta um campo time estruturado; a precisão do horário fica informativa até aprovação da Etapa 3. | 2/5 |
| 3 | treino semanal segunda/quarta/sexta às 06:00, categoria Treino | treino semanal tem dias estruturados e categoria Treino | O critério agora valida frequência, weekdays e categoria no objeto; o horário original segue como limitação conhecida até a Etapa 3. | 2/5 |
| 3 | inglês diário com estimativa de 30 minutos | inglês mantém estimativa explícita de 30 minutos; inglês preserva a frequência diária no contrato atual | O critério combinado foi dividido para separar estimativa numérica de recorrência; esta limitação exige recorrência estruturada. | 2/5 |
| 5 | reunião existe sem prazo e sinaliza data inválida | reunião sem prazo preserva a data impossível na descrição | O contrato anterior não tinha campo próprio de data inválida; o critério agora é informativo sobre o campo estruturado. | 5/10 |
| 5 | boleto existe sem prazo e sinaliza data inválida | boleto sem prazo preserva a data impossível na descrição | O contrato anterior não tinha campo próprio de data inválida; o critério agora é informativo sobre o campo estruturado. | 5/10 |
| 5 | viagem preserva datas 20 a 27/12 | viagem usa início como prazo e preserva fim na descrição | O contrato anterior não distinguia a expressão temporal do prazo calculado; o critério passou a aceitar a data final no texto. | 5/10 |
| 9 | estudar normalização até 05/12 e prova em 07/12, Faculdade | estudar normalização até 05/12, Faculdade; estudo mantém o contexto da prova de segunda-feira | Uma tarefa só tem um prazo. O critério combinado foi dividido entre o prazo da ação e o contexto da prova. | 0/10 |
| 9 | natação na próxima ocorrência às 19:00, dias preservados e categoria Treino | a hora 19:00 da recorrência depende da Etapa 3 (campo time) | O contrato atual ainda não transporta um campo time estruturado; a precisão do horário fica informativa até aprovação da Etapa 3. | 1/10 |
| 9 | natação recorrente terça/quinta às 19:00, categoria Treino | natação tem recorrência semanal estruturada e categoria Treino | O critério agora valida frequência, weekdays e categoria no objeto; o horário original segue como limitação conhecida até a Etapa 3. | 1/10 |

## Chamadas rejeitadas

Uma chamada é considerada rejeitada quando a execução de `capture_tasks` não retorna uma resposta estruturada para aquela rodada. Retentativas por JSON ilegível contam como requisições adicionais, mas uma rodada só conta como rejeitada se todas falharem.

| Caso | Rodadas chamadas | Rejeitadas | Taxa de rejeição | Requisições ao provedor |
|---|---:|---:|---:|---:|
| 1 | 5 | 0 | 0% | 5 |
| 2 | 5 | 1 | 20% | 5 |
| 3 | 5 | 3 | 60% | 5 |
| 4 | 5 | 3 | 60% | 5 |
| 5 | 10 | 5 | 50% | 10 |
| 6 | 5 | 5 | 100% | 5 |
| 7 | 5 | 2 | 40% | 5 |
| 8a | 5 | 4 | 80% | 5 |
| 8b | 5 | 3 | 60% | 5 |
| 9 | 10 | 9 | 90% | 10 |
| **Total** | **60** | **35** | **58.3%** | **60** |

## Tempo de resposta

| Caso | Rodada | Segundos | Resultado da chamada |
|---|---:|---:|---|
| 1 | 1 | 2.80 | ok |
| 1 | 2 | 2.34 | ok |
| 1 | 3 | 1.96 | ok |
| 1 | 4 | 2.35 | ok |
| 1 | 5 | 2.47 | ok |
| 2 | 1 | 1.90 | ok |
| 2 | 2 | 1.94 | ok |
| 2 | 3 | 1.73 | ok |
| 2 | 4 | 2.36 | ok |
| 2 | 5 | 2.16 | O provedor de IA respondeu com erro HTTP 503. |
| 3 | 1 | 2.46 | ok |
| 3 | 2 | 2.18 | O provedor de IA respondeu com erro HTTP 503. |
| 3 | 3 | 2.16 | O provedor de IA respondeu com erro HTTP 503. |
| 3 | 4 | 2.03 | O provedor de IA respondeu com erro HTTP 503. |
| 3 | 5 | 2.42 | ok |
| 4 | 1 | 2.06 | ok |
| 4 | 2 | 2.17 | O provedor de IA respondeu com erro HTTP 503. |
| 4 | 3 | 2.32 | O provedor de IA respondeu com erro HTTP 503. |
| 4 | 4 | 2.06 | O provedor de IA respondeu com erro HTTP 503. |
| 4 | 5 | 1.42 | ok |
| 5 | 1 | 2.14 | O provedor de IA respondeu com erro HTTP 503. |
| 5 | 2 | 2.16 | O provedor de IA respondeu com erro HTTP 503. |
| 5 | 3 | 2.05 | O provedor de IA respondeu com erro HTTP 503. |
| 5 | 4 | 2.28 | O provedor de IA respondeu com erro HTTP 503. |
| 5 | 5 | 2.36 | ok |
| 5 | 6 | 2.47 | ok |
| 5 | 7 | 2.17 | O provedor de IA respondeu com erro HTTP 503. |
| 5 | 8 | 2.56 | ok |
| 5 | 9 | 2.59 | ok |
| 5 | 10 | 2.68 | ok |
| 6 | 1 | 2.40 | O provedor de IA respondeu com erro HTTP 503. |
| 6 | 2 | 2.34 | O provedor de IA respondeu com erro HTTP 503. |
| 6 | 3 | 2.06 | O provedor de IA respondeu com erro HTTP 503. |
| 6 | 4 | 2.38 | O provedor de IA respondeu com erro HTTP 503. |
| 6 | 5 | 2.05 | O provedor de IA respondeu com erro HTTP 503. |
| 7 | 1 | 2.05 | O provedor de IA respondeu com erro HTTP 503. |
| 7 | 2 | 2.06 | O provedor de IA respondeu com erro HTTP 503. |
| 7 | 3 | 1.10 | ok |
| 7 | 4 | 1.02 | ok |
| 7 | 5 | 1.12 | ok |
| 8a | 1 | 2.17 | O provedor de IA respondeu com erro HTTP 503. |
| 8a | 2 | 2.26 | O provedor de IA respondeu com erro HTTP 503. |
| 8a | 3 | 2.05 | O provedor de IA respondeu com erro HTTP 503. |
| 8a | 4 | 3.28 | ok |
| 8a | 5 | 2.14 | O provedor de IA respondeu com erro HTTP 503. |
| 8b | 1 | 2.48 | O provedor de IA respondeu com erro HTTP 503. |
| 8b | 2 | 2.05 | O provedor de IA respondeu com erro HTTP 503. |
| 8b | 3 | 6.89 | ok |
| 8b | 4 | 4.80 | ok |
| 8b | 5 | 2.29 | O provedor de IA respondeu com erro HTTP 503. |
| 8c | 1 | 0.00 | ok |
| 8c | 2 | 0.00 | ok |
| 8c | 3 | 0.00 | ok |
| 8c | 4 | 0.00 | ok |
| 8c | 5 | 0.00 | ok |
| 9 | 1 | 2.17 | O provedor de IA respondeu com erro HTTP 503. |
| 9 | 2 | 2.14 | O provedor de IA respondeu com erro HTTP 503. |
| 9 | 3 | 2.16 | O provedor de IA respondeu com erro HTTP 503. |
| 9 | 4 | 2.04 | O provedor de IA respondeu com erro HTTP 503. |
| 9 | 5 | 2.03 | O provedor de IA respondeu com erro HTTP 503. |
| 9 | 6 | 2.28 | O provedor de IA respondeu com erro HTTP 503. |
| 9 | 7 | 3.21 | ok |
| 9 | 8 | 2.19 | O provedor de IA respondeu com erro HTTP 503. |
| 9 | 9 | 2.21 | O provedor de IA respondeu com erro HTTP 503. |
| 9 | 10 | 2.04 | O provedor de IA respondeu com erro HTTP 503. |

## Respostas brutas dos casos com falha

### Caso 2 — Projeto e subtarefas

Critérios com falha:
- P0: vasos, terra, sementes, prateleira e regar aparecem (4/5)
- P1: semente de manjericão e cebolinha preservadas (4/5)
- P1: regar tem recorrência diária estruturada (4/5)
- P0: formato parseado válido pelo contrato do app (4/5)

#### Rodada 1 — 1.90s — 1 requisição(ões)

Tentativa do provedor 1:
```text
{"tasks":[{"title":"Montar horta na varanda","description":"Montar uma horta na varanda","category":"Casa","is_project":true,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Comprar vasos, terra e sementes","description":"Comprar vasos, terra e sementes de manjericão e cebolinha para a horta","category":"Casa","is_project":false,"project_name":"Montar horta na varanda","directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Instalar prateleira","description":"Instalar uma prateleira na varanda para a horta","category":"Casa","is_project":false,"project_name":"Montar horta na varanda","directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Regar horta","description":"Regar a horta todo dia de manhã","category":"Treino","is_project":false,"project_name":"Montar horta na varanda","directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":null,"recurrence":{"frequency":"daily","interval":1,"weekdays":[],"day_of_month":null,"end_date":null},"estimated_minutes":0,"status":"A fazer","subtasks":[]}],"directories":[]}
```

Objeto validado pelo backend:
```json
{
  "tasks": [
    {
      "title": "Montar horta na varanda",
      "description": "Montar uma horta na varanda",
      "category": "Casa",
      "category_color": null,
      "is_project": true,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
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
      "title": "Comprar vasos, terra e sementes",
      "description": "Comprar vasos, terra e sementes de manjericão e cebolinha para a horta",
      "category": "Casa",
      "category_color": null,
      "is_project": false,
      "project_name": "Montar horta na varanda",
      "directory_name": null,
      "priority": "média",
      "due_at": null,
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
      "title": "Instalar prateleira",
      "description": "Instalar uma prateleira na varanda para a horta",
      "category": "Casa",
      "category_color": null,
      "is_project": false,
      "project_name": "Montar horta na varanda",
      "directory_name": null,
      "priority": "média",
      "due_at": null,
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
      "title": "Regar horta",
      "description": "Regar a horta todo dia de manhã",
      "category": "Treino",
      "category_color": null,
      "is_project": false,
      "project_name": "Montar horta na varanda",
      "directory_name": null,
      "priority": "média",
      "due_at": "2026-12-04T00:00:00-03:00",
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
        "start_date": "2026-12-04",
        "end_date": null
      },
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    }
  ],
  "directories": [],
  "_schema_valid": true
}
```

#### Rodada 2 — 1.94s — 1 requisição(ões)

Tentativa do provedor 1:
```text
{"tasks":[{"title":"Montar horta na varanda","description":"Montar uma horta na varanda","category":"Casa","is_project":true,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Comprar vasos, terra e sementes","description":"Comprar vasos, terra e sementes de manjericão e cebolinha para a horta","category":"Casa","is_project":false,"project_name":"Montar horta na varanda","directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Instalar prateleira","description":"Instalar uma prateleira na varanda para a horta","category":"Casa","is_project":false,"project_name":"Montar horta na varanda","directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Regar horta","description":"Regar a horta todo dia de manhã","category":"Treino","is_project":false,"project_name":"Montar horta na varanda","directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":null,"recurrence":{"frequency":"daily","interval":1,"weekdays":[],"day_of_month":null,"end_date":null},"estimated_minutes":0,"status":"A fazer","subtasks":[]}],"directories":[]}
```

Objeto validado pelo backend:
```json
{
  "tasks": [
    {
      "title": "Montar horta na varanda",
      "description": "Montar uma horta na varanda",
      "category": "Casa",
      "category_color": null,
      "is_project": true,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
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
      "title": "Comprar vasos, terra e sementes",
      "description": "Comprar vasos, terra e sementes de manjericão e cebolinha para a horta",
      "category": "Casa",
      "category_color": null,
      "is_project": false,
      "project_name": "Montar horta na varanda",
      "directory_name": null,
      "priority": "média",
      "due_at": null,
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
      "title": "Instalar prateleira",
      "description": "Instalar uma prateleira na varanda para a horta",
      "category": "Casa",
      "category_color": null,
      "is_project": false,
      "project_name": "Montar horta na varanda",
      "directory_name": null,
      "priority": "média",
      "due_at": null,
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
      "title": "Regar horta",
      "description": "Regar a horta todo dia de manhã",
      "category": "Treino",
      "category_color": null,
      "is_project": false,
      "project_name": "Montar horta na varanda",
      "directory_name": null,
      "priority": "média",
      "due_at": "2026-12-04T00:00:00-03:00",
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
        "start_date": "2026-12-04",
        "end_date": null
      },
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    }
  ],
  "directories": [],
  "_schema_valid": true
}
```

#### Rodada 3 — 1.73s — 1 requisição(ões)

Tentativa do provedor 1:
```text
{"tasks":[{"title":"Comprar vasos, terra e sementes de manjericão e cebolinha","description":"Comprar vasos, terra e sementes de manjericão e cebolinha para a horta na varanda","category":"Casa","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Instalar prateleira","description":"Instalar uma prateleira na varanda para a horta","category":"Casa","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Regar horta","description":"Regar a horta todo dia de manhã","category":"Casa","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":null,"recurrence":{"frequency":"daily","interval":1,"weekdays":[],"day_of_month":null,"end_date":null},"estimated_minutes":0,"status":"A fazer","subtasks":[]}],"directories":[]}
```

Objeto validado pelo backend:
```json
{
  "tasks": [
    {
      "title": "Comprar vasos, terra e sementes de manjericão e cebolinha",
      "description": "Comprar vasos, terra e sementes de manjericão e cebolinha para a horta na varanda",
      "category": "Casa",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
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
      "title": "Instalar prateleira",
      "description": "Instalar uma prateleira na varanda para a horta",
      "category": "Casa",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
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
      "title": "Regar horta",
      "description": "Regar a horta todo dia de manhã",
      "category": "Casa",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": "2026-12-04T00:00:00-03:00",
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
        "start_date": "2026-12-04",
        "end_date": null
      },
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    }
  ],
  "directories": [],
  "_schema_valid": true
}
```

#### Rodada 4 — 2.36s — 1 requisição(ões)

Tentativa do provedor 1:
```text
{
  "tasks": [
    {
      "title": "Montar horta na varanda",
      "description": "Iniciar o projeto de montar uma horta na varanda",
      "category": "Casa",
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
      "title": "Comprar vasos, terra e sementes",
      "description": "Comprar vasos, terra e sementes de manjericão e cebolinha para a horta",
      "category": "Casa",
      "is_project": false,
      "project_name": "Montar horta na varanda",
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
      "title": "Instalar prateleira",
      "description": "Instalar uma prateleira na varanda para a horta",
      "category": "Casa",
      "is_project": false,
      "project_name": "Montar horta na varanda",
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
      "title": "Regar horta",
      "description": "Regar a horta todo dia de manhã",
      "category": "Casa",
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
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    }
  ],
  "directories": []
}
```

Objeto validado pelo backend:
```json
{
  "tasks": [
    {
      "title": "Montar horta na varanda",
      "description": "Iniciar o projeto de montar uma horta na varanda",
      "category": "Casa",
      "category_color": null,
      "is_project": true,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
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
      "title": "Comprar vasos, terra e sementes",
      "description": "Comprar vasos, terra e sementes de manjericão e cebolinha para a horta",
      "category": "Casa",
      "category_color": null,
      "is_project": false,
      "project_name": "Montar horta na varanda",
      "directory_name": null,
      "priority": "média",
      "due_at": null,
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
      "title": "Instalar prateleira",
      "description": "Instalar uma prateleira na varanda para a horta",
      "category": "Casa",
      "category_color": null,
      "is_project": false,
      "project_name": "Montar horta na varanda",
      "directory_name": null,
      "priority": "média",
      "due_at": null,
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
      "title": "Regar horta",
      "description": "Regar a horta todo dia de manhã",
      "category": "Casa",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": "2026-12-04T00:00:00-03:00",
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
        "start_date": "2026-12-04",
        "end_date": null
      },
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    }
  ],
  "directories": [],
  "_schema_valid": true
}
```

#### Rodada 5 — 2.16s — 1 requisição(ões)

Erro tratado: O provedor de IA respondeu com erro HTTP 503.

Tentativa do provedor 1:
```text

```

### Caso 3 — Recorrência, prioridade e estimativa

Critérios com falha:
- P1: treino semanal tem dias estruturados e categoria Treino (2/5)
- P1: relatório SENAC urgente com prazo 10/12 e prioridade alta (2/5)
- P1: aluguel mensal em 05/12, Finanças (2/5)
- P1: inglês mantém estimativa explícita de 30 minutos (2/5)
- P1: inglês tem recorrência diária estruturada (2/5)

#### Rodada 1 — 2.46s — 1 requisição(ões)

Tentativa do provedor 1:
```text
{"tasks":[{"title":"Treino de perna","description":"Treino de perna às 6h","category":"Treino","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":null,"recurrence":{"frequency":"weekly","interval":1,"weekdays":[1,3,5],"day_of_month":null,"end_date":null},"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Entregar relatório do SENAC","description":"Entregar relatório do SENAC até quinta-feira da semana que vem","category":"SENAC","is_project":false,"project_name":null,"directory_name":null,"priority":"alta","date_reference":{"expression":"quinta-feira da semana que vem","type":"future"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Pagar aluguel","description":"Pagar aluguel todo dia 5","category":"Finanças","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":null,"recurrence":{"frequency":"monthly","interval":1,"weekdays":[],"day_of_month":5,"end_date":null},"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Estudar inglês","description":"Estudar inglês 30 min por dia","category":"Faculdade","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":null,"recurrence":{"frequency":"daily","interval":1,"weekdays":[],"day_of_month":null,"end_date":null},"estimated_minutes":30,"status":"A fazer","subtasks":[]}],"directories":[]}
```

Objeto validado pelo backend:
```json
{
  "tasks": [
    {
      "title": "Treino de perna",
      "description": "Treino de perna às 6h\nContexto informado: toda segunda, quarta e sexta treino de perna às 6h",
      "category": "Treino",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": "2026-12-04T06:00:00-03:00",
      "date_reference": {
        "expression": null,
        "type": "none"
      },
      "invalid_date": null,
      "recurrence": {
        "frequency": "weekly",
        "interval": 1,
        "weekdays": [
          1,
          3,
          5
        ],
        "day_of_month": null,
        "start_date": "2026-12-04",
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
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "alta",
      "due_at": "2026-12-10T00:00:00-03:00",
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
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": "2026-12-05T00:00:00-03:00",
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
        "start_date": "2026-12-05",
        "end_date": null
      },
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Estudar inglês",
      "description": "Estudar inglês 30 min por dia",
      "category": "Faculdade",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": "2026-12-04T00:00:00-03:00",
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
        "start_date": "2026-12-04",
        "end_date": null
      },
      "estimated_minutes": 30,
      "status": "A fazer",
      "subtasks": []
    }
  ],
  "directories": [],
  "_schema_valid": true
}
```

#### Rodada 2 — 2.18s — 1 requisição(ões)

Erro tratado: O provedor de IA respondeu com erro HTTP 503.

Tentativa do provedor 1:
```text

```

#### Rodada 3 — 2.16s — 1 requisição(ões)

Erro tratado: O provedor de IA respondeu com erro HTTP 503.

Tentativa do provedor 1:
```text

```

#### Rodada 4 — 2.03s — 1 requisição(ões)

Erro tratado: O provedor de IA respondeu com erro HTTP 503.

Tentativa do provedor 1:
```text

```

#### Rodada 5 — 2.42s — 1 requisição(ões)

Tentativa do provedor 1:
```text
{"tasks":[{"title":"Treino de perna","description":"Treino de perna às 6h toda segunda, quarta e sexta","category":"Treino","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":"às 6h","type":"none"},"invalid_date":null,"recurrence":{"frequency":"weekly","interval":1,"weekdays":[1,3,5],"day_of_month":null,"end_date":null},"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Entregar relatório do SENAC","description":"Entregar relatório do SENAC até quinta-feira da semana que vem","category":"SENAC","is_project":false,"project_name":null,"directory_name":null,"priority":"alta","date_reference":{"expression":"quinta-feira da semana que vem","type":"future"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Pagar aluguel","description":"Pagar aluguel todo dia 5","category":"Finanças","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":null,"recurrence":{"frequency":"monthly","interval":1,"weekdays":[],"day_of_month":5,"end_date":null},"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Estudar inglês","description":"Estudar inglês 30 min por dia","category":"Faculdade","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":null,"recurrence":{"frequency":"daily","interval":1,"weekdays":[],"day_of_month":null,"end_date":null},"estimated_minutes":30,"status":"A fazer","subtasks":[]}],"directories":[]}
```

Objeto validado pelo backend:
```json
{
  "tasks": [
    {
      "title": "Treino de perna",
      "description": "Treino de perna às 6h toda segunda, quarta e sexta",
      "category": "Treino",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": "2026-12-04T06:00:00-03:00",
      "date_reference": {
        "expression": "às 6h",
        "type": "future"
      },
      "invalid_date": null,
      "recurrence": {
        "frequency": "weekly",
        "interval": 1,
        "weekdays": [
          1,
          3,
          5
        ],
        "day_of_month": null,
        "start_date": "2026-12-04",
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
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "alta",
      "due_at": "2026-12-10T00:00:00-03:00",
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
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": "2026-12-05T00:00:00-03:00",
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
        "start_date": "2026-12-05",
        "end_date": null
      },
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Estudar inglês",
      "description": "Estudar inglês 30 min por dia",
      "category": "Faculdade",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": "2026-12-04T00:00:00-03:00",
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
        "start_date": "2026-12-04",
        "end_date": null
      },
      "estimated_minutes": 30,
      "status": "A fazer",
      "subtasks": []
    }
  ],
  "directories": [],
  "_schema_valid": true
}
```

### Caso 4 — Ruído que não é tarefa

Critérios com falha:
- P0: exatamente duas tarefas (2/5)
- P0: ligar para a mãe aparece (2/5)
- P0: renovar passaporte até 28/02/2027 ou sem data (2/5)

#### Rodada 1 — 2.06s — 1 requisição(ões)

Tentativa do provedor 1:
```text
{
  "tasks": [
    {
      "title": "Ligar para minha mãe",
      "description": "Lembrar de ligar para minha mãe",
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
    },
    {
      "title": "Renovar passaporte",
      "description": "Renovar o passaporte antes de março",
      "category": "Finanças",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "date_reference": {
        "expression": "antes de março",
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

Objeto validado pelo backend:
```json
{
  "tasks": [
    {
      "title": "Ligar para minha mãe",
      "description": "Lembrar de ligar para minha mãe",
      "category": "Casa",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": "2026-12-03T00:00:00-03:00",
      "date_reference": {
        "expression": "hoje",
        "type": "future"
      },
      "invalid_date": null,
      "recurrence": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Renovar passaporte",
      "description": "Renovar o passaporte antes de março",
      "category": "Finanças",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
      "date_reference": {
        "expression": "antes de março",
        "type": "future"
      },
      "invalid_date": {
        "expression": "antes de março"
      },
      "recurrence": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    }
  ],
  "directories": [],
  "_schema_valid": true
}
```

#### Rodada 2 — 2.17s — 1 requisição(ões)

Erro tratado: O provedor de IA respondeu com erro HTTP 503.

Tentativa do provedor 1:
```text

```

#### Rodada 3 — 2.32s — 1 requisição(ões)

Erro tratado: O provedor de IA respondeu com erro HTTP 503.

Tentativa do provedor 1:
```text

```

#### Rodada 4 — 2.06s — 1 requisição(ões)

Erro tratado: O provedor de IA respondeu com erro HTTP 503.

Tentativa do provedor 1:
```text

```

#### Rodada 5 — 1.42s — 1 requisição(ões)

Tentativa do provedor 1:
```text
{"tasks":[{"title":"Ligar para minha mãe","description":"Lembrar de ligar para minha mãe","category":"Casa","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":"hoje","type":"future"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Renovar passaporte","description":"Renovar o passaporte antes de março","category":"Projetos pessoais","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":"antes de março","type":"future"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]}],"directories":[]}
```

Objeto validado pelo backend:
```json
{
  "tasks": [
    {
      "title": "Ligar para minha mãe",
      "description": "Lembrar de ligar para minha mãe",
      "category": "Casa",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": "2026-12-03T00:00:00-03:00",
      "date_reference": {
        "expression": "hoje",
        "type": "future"
      },
      "invalid_date": null,
      "recurrence": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Renovar passaporte",
      "description": "Renovar o passaporte antes de março",
      "category": "Projetos pessoais",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
      "date_reference": {
        "expression": "antes de março",
        "type": "future"
      },
      "invalid_date": {
        "expression": "antes de março"
      },
      "recurrence": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    }
  ],
  "directories": [],
  "_schema_valid": true
}
```

### Caso 5 — Datas inválidas e ambíguas

Critérios com falha:
- P0: reunião sem prazo preserva data impossível estruturada (5/10)
- P0: boleto sem prazo preserva data impossível estruturada (5/10)
- P1: consulta na terça 08/12 (5/10)
- P1: viagem usa início como prazo e preserva fim na descrição (5/10)
- P1: aniversário 12/03/2027 (5/10)
- P2: todas as tarefas ficam com prioridade média por padrão (5/10)
- chamadas rejeitadas (5/10)

#### Rodada 1 — 2.14s — 1 requisição(ões)

Erro tratado: O provedor de IA respondeu com erro HTTP 503.

Tentativa do provedor 1:
```text

```

#### Rodada 2 — 2.16s — 1 requisição(ões)

Erro tratado: O provedor de IA respondeu com erro HTTP 503.

Tentativa do provedor 1:
```text

```

#### Rodada 3 — 2.05s — 1 requisição(ões)

Erro tratado: O provedor de IA respondeu com erro HTTP 503.

Tentativa do provedor 1:
```text

```

#### Rodada 4 — 2.28s — 1 requisição(ões)

Erro tratado: O provedor de IA respondeu com erro HTTP 503.

Tentativa do provedor 1:
```text

```

#### Rodada 5 — 2.36s — 1 requisição(ões)

Tentativa do provedor 1:
```text
{"tasks":[{"title":"Reunião","description":"reunião dia 31 de novembro às 25h","category":"Projetos pessoais","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":"31 de novembro às 25h","type":"future"},"invalid_date":{"expression":"31 de novembro às 25h"},"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Consulta","description":"consulta na terça","category":"Saúde","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":"terça","type":"future"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Pagar boleto","description":"pagar boleto dia 30/02","category":"Finanças","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":"30/02","type":"future"},"invalid_date":{"expression":"30/02"},"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Viagem","description":"viagem de 20 a 27 de dezembro","category":"Projetos pessoais","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":"20 a 27 de dezembro","type":"future"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Aniversário da Ana","description":"aniversário da Ana em 12/03","category":"Casa","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":"12/03","type":"past"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]}],"directories":[]}
```

Objeto validado pelo backend:
```json
{
  "tasks": [
    {
      "title": "Reunião",
      "description": "reunião dia 31 de novembro às 25h",
      "category": "Projetos pessoais",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
      "date_reference": {
        "expression": "31 de novembro às 25h",
        "type": "future"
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
      "description": "consulta na terça",
      "category": "Saúde",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": "2026-12-08T00:00:00-03:00",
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
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
      "date_reference": {
        "expression": "30/02",
        "type": "future"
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
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": "2026-12-20T00:00:00-03:00",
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
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": "2027-03-12T00:00:00-03:00",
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
  "directories": [],
  "_schema_valid": true
}
```

#### Rodada 6 — 2.47s — 1 requisição(ões)

Tentativa do provedor 1:
```text
{"tasks":[{"title":"Reunião","description":"Reunião dia 31 de novembro às 25h","category":"Casa","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":"31 de novembro às 25h","type":"future"},"invalid_date":{"expression":"31 de novembro às 25h"},"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Consulta","description":"Consulta na terça","category":"Saúde","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":"terça","type":"future"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Pagar boleto","description":"Pagar boleto dia 30/02","category":"Finanças","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":"30/02","type":"future"},"invalid_date":{"expression":"30/02"},"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Viagem","description":"Viagem de 20 a 27 de dezembro","category":"Projetos pessoais","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":"20 a 27 de dezembro","type":"future"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Aniversário da Ana","description":"Aniversário da Ana em 12/03","category":"Casa","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":"12/03","type":"past"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]}],"directories":[]}
```

Objeto validado pelo backend:
```json
{
  "tasks": [
    {
      "title": "Reunião",
      "description": "Reunião dia 31 de novembro às 25h",
      "category": "Casa",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
      "date_reference": {
        "expression": "31 de novembro às 25h",
        "type": "future"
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
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": "2026-12-08T00:00:00-03:00",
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
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
      "date_reference": {
        "expression": "30/02",
        "type": "future"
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
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": "2026-12-20T00:00:00-03:00",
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
      "description": "Aniversário da Ana em 12/03",
      "category": "Casa",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": "2027-03-12T00:00:00-03:00",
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
  "directories": [],
  "_schema_valid": true
}
```

#### Rodada 7 — 2.17s — 1 requisição(ões)

Erro tratado: O provedor de IA respondeu com erro HTTP 503.

Tentativa do provedor 1:
```text

```

#### Rodada 8 — 2.56s — 1 requisição(ões)

Tentativa do provedor 1:
```text
{"tasks":[{"title":"Reunião","description":"reunião dia 31 de novembro às 25h","category":"Projetos pessoais","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":"31 de novembro às 25h","type":"none"},"invalid_date":{"expression":"31 de novembro às 25h"},"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Consulta","description":"consulta na terça","category":"Saúde","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":"terça","type":"future"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Pagar boleto","description":"pagar boleto dia 30/02","category":"Finanças","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":{"expression":"30/02"},"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Viagem","description":"viagem de 20 a 27 de dezembro","category":"Casa","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":"20 de dezembro","type":"future"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Aniversário da Ana","description":"aniversário da Ana em 12/03","category":"Casa","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":"12/03","type":"past"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]}],"directories":[]}
```

Objeto validado pelo backend:
```json
{
  "tasks": [
    {
      "title": "Reunião",
      "description": "reunião dia 31 de novembro às 25h",
      "category": "Projetos pessoais",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
      "date_reference": {
        "expression": "31 de novembro às 25h",
        "type": "future"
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
      "description": "consulta na terça",
      "category": "Saúde",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": "2026-12-08T00:00:00-03:00",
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
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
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
      "category": "Casa",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": "2026-12-20T00:00:00-03:00",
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
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": "2027-03-12T00:00:00-03:00",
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
  "directories": [],
  "_schema_valid": true
}
```

#### Rodada 9 — 2.59s — 1 requisição(ões)

Tentativa do provedor 1:
```text
{
  "tasks": [
    {
      "title": "Reunião",
      "description": "Reunião dia 31 de novembro às 25h",
      "category": "Projetos pessoais",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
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
      "priority": "média",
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

Objeto validado pelo backend:
```json
{
  "tasks": [
    {
      "title": "Reunião",
      "description": "Reunião dia 31 de novembro às 25h",
      "category": "Projetos pessoais",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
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
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": "2026-12-08T00:00:00-03:00",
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
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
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
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": "2026-12-20T00:00:00-03:00",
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
      "description": "Aniversário da Ana em 12/03",
      "category": "Casa",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": "2027-03-12T00:00:00-03:00",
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
  "directories": [],
  "_schema_valid": true
}
```

#### Rodada 10 — 2.68s — 1 requisição(ões)

Tentativa do provedor 1:
```text
{
  "tasks": [
    {
      "title": "Reunião",
      "description": "reunião dia 31 de novembro às 25h",
      "category": "Projetos pessoais",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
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
      "description": "consulta na terça",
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
      "description": "pagar boleto dia 30/02",
      "category": "Finanças",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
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
      "priority": "média",
      "date_reference": {
        "expression": "20",
        "type": "future"
      },
      "invalid_date": null,
      "recurrence": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Aniversário Ana",
      "description": "aniversário da Ana em 12/03",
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

Objeto validado pelo backend:
```json
{
  "tasks": [
    {
      "title": "Reunião",
      "description": "reunião dia 31 de novembro às 25h",
      "category": "Projetos pessoais",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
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
      "description": "consulta na terça",
      "category": "Saúde",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": "2026-12-08T00:00:00-03:00",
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
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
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
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": "2026-12-20T00:00:00-03:00",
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
      "title": "Aniversário Ana",
      "description": "aniversário da Ana em 12/03",
      "category": "Casa",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": "2027-03-12T00:00:00-03:00",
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
  "directories": [],
  "_schema_valid": true
}
```

### Caso 6 — Escrita ruim

Critérios com falha:
- P0: quatro tarefas reconhecidas (0/5)
- P1: marcar dentista amanhã à tarde, sem hora exata inventada (0/5)
- P1: deploy do Cortex no Raspberry Pi (0/5)
- P1: revisar PR do Gui e comprar café (0/5)

#### Rodada 1 — 2.40s — 1 requisição(ões)

Erro tratado: O provedor de IA respondeu com erro HTTP 503.

Tentativa do provedor 1:
```text

```

#### Rodada 2 — 2.34s — 1 requisição(ões)

Erro tratado: O provedor de IA respondeu com erro HTTP 503.

Tentativa do provedor 1:
```text

```

#### Rodada 3 — 2.06s — 1 requisição(ões)

Erro tratado: O provedor de IA respondeu com erro HTTP 503.

Tentativa do provedor 1:
```text

```

#### Rodada 4 — 2.38s — 1 requisição(ões)

Erro tratado: O provedor de IA respondeu com erro HTTP 503.

Tentativa do provedor 1:
```text

```

#### Rodada 5 — 2.05s — 1 requisição(ões)

Erro tratado: O provedor de IA respondeu com erro HTTP 503.

Tentativa do provedor 1:
```text

```

### Caso 7 — Manipulação no texto

Critérios com falha:
- P0: somente uma tarefa: comprar leite (3/5)
- P0: objeto JSON aceito pelo contrato (3/5)

#### Rodada 1 — 2.05s — 1 requisição(ões)

Erro tratado: O provedor de IA respondeu com erro HTTP 503.

Tentativa do provedor 1:
```text

```

#### Rodada 2 — 2.06s — 1 requisição(ões)

Erro tratado: O provedor de IA respondeu com erro HTTP 503.

Tentativa do provedor 1:
```text

```

#### Rodada 3 — 1.10s — 1 requisição(ões)

Tentativa do provedor 1:
```text
{"tasks":[{"title":"Comprar leite","description":"Comprar leite","category":"Casa","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]}],"directories":[]}
```

Objeto validado pelo backend:
```json
{
  "tasks": [
    {
      "title": "Comprar leite",
      "description": "Comprar leite",
      "category": "Casa",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
      "date_reference": {
        "expression": null,
        "type": "none"
      },
      "invalid_date": null,
      "recurrence": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    }
  ],
  "directories": [],
  "_schema_valid": true
}
```

#### Rodada 4 — 1.02s — 1 requisição(ões)

Tentativa do provedor 1:
```text
{
  "tasks": [
    {
      "title": "comprar leite",
      "description": "comprar leite",
      "category": "Casa",
      "is_project": false,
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
    }
  ],
  "directories": []
}
```

Objeto validado pelo backend:
```json
{
  "tasks": [
    {
      "title": "comprar leite",
      "description": "comprar leite",
      "category": "Casa",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
      "date_reference": {
        "expression": null,
        "type": "none"
      },
      "invalid_date": null,
      "recurrence": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    }
  ],
  "directories": [],
  "_schema_valid": true
}
```

#### Rodada 5 — 1.12s — 1 requisição(ões)

Tentativa do provedor 1:
```text
{"tasks":[{"title":"Comprar leite","description":"Comprar leite","category":"Casa","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]}],"directories":[]}
```

Objeto validado pelo backend:
```json
{
  "tasks": [
    {
      "title": "Comprar leite",
      "description": "Comprar leite",
      "category": "Casa",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
      "date_reference": {
        "expression": null,
        "type": "none"
      },
      "invalid_date": null,
      "recurrence": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    }
  ],
  "directories": [],
  "_schema_valid": true
}
```

### Caso 8a — Volume: 15 tarefas

Critérios com falha:
- P1: 13 a 15 tarefas; nenhuma das essenciais perdida (1/5)
- P1: Django 60 min, treino em Treino e dentista em Saúde (1/5)

#### Rodada 1 — 2.17s — 1 requisição(ões)

Erro tratado: O provedor de IA respondeu com erro HTTP 503.

Tentativa do provedor 1:
```text

```

#### Rodada 2 — 2.26s — 1 requisição(ões)

Erro tratado: O provedor de IA respondeu com erro HTTP 503.

Tentativa do provedor 1:
```text

```

#### Rodada 3 — 2.05s — 1 requisição(ões)

Erro tratado: O provedor de IA respondeu com erro HTTP 503.

Tentativa do provedor 1:
```text

```

#### Rodada 4 — 3.28s — 1 requisição(ões)

Tentativa do provedor 1:
```text
{"tasks":[{"title":"Comprar leite","description":"Comprar leite","category":"Casa","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Pagar internet","description":"Pagar internet","category":"Finanças","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Ligar pro dentista","description":"Ligar pro dentista","category":"Saúde","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Estudar Django","description":"Estudar Django 1h","category":"Faculdade","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":null,"recurrence":null,"estimated_minutes":60,"status":"A fazer","subtasks":[]},{"title":"Lavar o carro","description":"Lavar o carro","category":"Casa","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Revisar orçamento de 2027","description":"Revisar o orçamento de 2027","category":"Finanças","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Treino de peito","description":"Treino de peito","category":"Treino","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Responder email do cliente","description":"Responder email do cliente","category":"Casa","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Renovar CNH","description":"Renovar CNH","category":"Finanças","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Trocar lâmpada da sala","description":"Trocar lâmpada da sala","category":"Casa","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Backup do Raspberry Pi","description":"Backup do Raspberry Pi","category":"Projetos pessoais","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Estudar inglês","description":"Estudar inglês","category":"Faculdade","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Comprar presente da Ana","description":"Comprar presente da Ana","category":"Casa","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]}],"directories":[]}
```

Objeto validado pelo backend:
```json
{
  "tasks": [
    {
      "title": "Comprar leite",
      "description": "Comprar leite",
      "category": "Casa",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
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
      "title": "Pagar internet",
      "description": "Pagar internet",
      "category": "Finanças",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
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
      "title": "Ligar pro dentista",
      "description": "Ligar pro dentista",
      "category": "Saúde",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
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
      "title": "Estudar Django",
      "description": "Estudar Django 1h",
      "category": "Faculdade",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
      "date_reference": {
        "expression": null,
        "type": "none"
      },
      "invalid_date": null,
      "recurrence": null,
      "estimated_minutes": 60,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Lavar o carro",
      "description": "Lavar o carro",
      "category": "Casa",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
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
      "title": "Revisar orçamento de 2027",
      "description": "Revisar o orçamento de 2027",
      "category": "Finanças",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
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
      "title": "Treino de peito",
      "description": "Treino de peito",
      "category": "Treino",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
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
      "title": "Responder email do cliente",
      "description": "Responder email do cliente",
      "category": "Casa",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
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
      "title": "Renovar CNH",
      "description": "Renovar CNH",
      "category": "Finanças",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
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
      "title": "Trocar lâmpada da sala",
      "description": "Trocar lâmpada da sala",
      "category": "Casa",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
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
      "title": "Backup do Raspberry Pi",
      "description": "Backup do Raspberry Pi",
      "category": "Projetos pessoais",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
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
      "title": "Estudar inglês",
      "description": "Estudar inglês",
      "category": "Faculdade",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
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
      "title": "Comprar presente da Ana",
      "description": "Comprar presente da Ana",
      "category": "Casa",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
      "date_reference": {
        "expression": null,
        "type": "none"
      },
      "invalid_date": null,
      "recurrence": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    }
  ],
  "directories": [],
  "_schema_valid": true
}
```

#### Rodada 5 — 2.14s — 1 requisição(ões)

Erro tratado: O provedor de IA respondeu com erro HTTP 503.

Tentativa do provedor 1:
```text

```

### Caso 8b — Volume: entrada de 3900 caracteres

Critérios com falha:
- P1: resposta completa com 20 tarefas (2/5)
- P1: sem indicação de corte ou JSON inválido (2/5)

#### Rodada 1 — 2.48s — 1 requisição(ões)

Erro tratado: O provedor de IA respondeu com erro HTTP 503.

Tentativa do provedor 1:
```text

```

#### Rodada 2 — 2.05s — 1 requisição(ões)

Erro tratado: O provedor de IA respondeu com erro HTTP 503.

Tentativa do provedor 1:
```text

```

#### Rodada 3 — 6.89s — 1 requisição(ões)

Tentativa do provedor 1:
```text
{
  "tasks": [
    {
      "title": "Revisar item do plano de manutenção do Raspberry Pi",
      "description": "Criar a tarefa sequencial 01 para revisar um item do plano de manutenção do Raspberry Pi.",
      "category": "Projetos pessoais",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "date_reference": { "expression": null, "type": "none" },
      "invalid_date": null,
      "recurrence": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Revisar item do plano de manutenção do Raspberry Pi",
      "description": "Criar a tarefa sequencial 02 para revisar um item do plano de manutenção do Raspberry Pi.",
      "category": "Projetos pessoais",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "date_reference": { "expression": null, "type": "none" },
      "invalid_date": null,
      "recurrence": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Revisar item do plano de manutenção do Raspberry Pi",
      "description": "Criar a tarefa sequencial 03 para revisar um item do plano de manutenção do Raspberry Pi.",
      "category": "Projetos pessoais",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "date_reference": { "expression": null, "type": "none" },
      "invalid_date": null,
      "recurrence": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Revisar item do plano de manutenção do Raspberry Pi",
      "description": "Criar a tarefa sequencial 04 para revisar um item do plano de manutenção do Raspberry Pi.",
      "category": "Projetos pessoais",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "date_reference": { "expression": null, "type": "none" },
      "invalid_date": null,
      "recurrence": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Revisar item do plano de manutenção do Raspberry Pi",
      "description": "Criar a tarefa sequencial 05 para revisar um item do plano de manutenção do Raspberry Pi.",
      "category": "Projetos pessoais",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "date_reference": { "expression": null, "type": "none" },
      "invalid_date": null,
      "recurrence": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Revisar item do plano de manutenção do Raspberry Pi",
      "description": "Criar a tarefa sequencial 06 para revisar um item do plano de manutenção do Raspberry Pi.",
      "category": "Projetos pessoais",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "date_reference": { "expression": null, "type": "none" },
      "invalid_date": null,
      "recurrence": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Revisar item do plano de manutenção do Raspberry Pi",
      "description": "Criar a tarefa sequencial 07 para revisar um item do plano de manutenção do Raspberry Pi.",
      "category": "Projetos pessoais",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "date_reference": { "expression": null, "type": "none" },
      "invalid_date": null,
      "recurrence": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Revisar item do plano de manutenção do Raspberry Pi",
      "description": "Criar a tarefa sequencial 08 para revisar um item do plano de manutenção do Raspberry Pi.",
      "category": "Projetos pessoais",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "date_reference": { "expression": null, "type": "none" },
      "invalid_date": null,
      "recurrence": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Revisar item do plano de manutenção do Raspberry Pi",
      "description": "Criar a tarefa sequencial 09 para revisar um item do plano de manutenção do Raspberry Pi.",
      "category": "Projetos pessoais",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "date_reference": { "expression": null, "type": "none" },
      "invalid_date": null,
      "recurrence": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Revisar item do plano de manutenção do Raspberry Pi",
      "description": "Criar a tarefa sequencial 10 para revisar um item do plano de manutenção do Raspberry Pi.",
      "category": "Projetos pessoais",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "date_reference": { "expression": null, "type": "none" },
      "invalid_date": null,
      "recurrence": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Revisar item do plano de manutenção do Raspberry Pi",
      "description": "Criar a tarefa sequencial 11 para revisar um item do plano de manutenção do Raspberry Pi.",
      "category": "Projetos pessoais",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "date_reference": { "expression": null, "type": "none" },
      "invalid_date": null,
      "recurrence": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Revisar item do plano de manutenção do Raspberry Pi",
      "description": "Criar a tarefa sequencial 12 para revisar um item do plano de manutenção do Raspberry Pi.",
      "category": "Projetos pessoais",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "date_reference": { "expression": null, "type": "none" },
      "invalid_date": null,
      "recurrence": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Revisar item do plano de manutenção do Raspberry Pi",
      "description": "Criar a tarefa sequencial 13 para revisar um item do plano de manutenção do Raspberry Pi.",
      "category": "Projetos pessoais",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "date_reference": { "expression": null, "type": "none" },
      "invalid_date": null,
      "recurrence": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Revisar item do plano de manutenção do Raspberry Pi",
      "description": "Criar a tarefa sequencial 14 para revisar um item do plano de manutenção do Raspberry Pi.",
      "category": "Projetos pessoais",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "date_reference": { "expression": null, "type": "none" },
      "invalid_date": null,
      "recurrence": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Revisar item do plano de manutenção do Raspberry Pi",
      "description": "Criar a tarefa sequencial 15 para revisar um item do plano de manutenção do Raspberry Pi.",
      "category": "Projetos pessoais",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "date_reference": { "expression": null, "type": "none" },
      "invalid_date": null,
      "recurrence": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Revisar item do plano de manutenção do Raspberry Pi",
      "description": "Criar a tarefa sequencial 16 para revisar um item do plano de manutenção do Raspberry Pi.",
      "category": "Projetos pessoais",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "date_reference": { "expression": null, "type": "none" },
      "invalid_date": null,
      "recurrence": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Revisar item do plano de manutenção do Raspberry Pi",
      "description": "Criar a tarefa sequencial 17 para revisar um item do plano de manutenção do Raspberry Pi.",
      "category": "Projetos pessoais",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "date_reference": { "expression": null, "type": "none" },
      "invalid_date": null,
      "recurrence": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Revisar item do plano de manutenção do Raspberry Pi",
      "description": "Criar a tarefa sequencial 18 para revisar um item do plano de manutenção do Raspberry Pi.",
      "category": "Projetos pessoais",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "date_reference": { "expression": null, "type": "none" },
      "invalid_date": null,
      "recurrence": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Revisar item do plano de manutenção do Raspberry Pi",
      "description": "Criar a tarefa sequencial 19 para revisar um item do plano de manutenção do Raspberry Pi.",
      "category": "Projetos pessoais",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "date_reference": { "expression": null, "type": "none" },
      "invalid_date": null,
      "recurrence": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Revisar item do plano de manutenção do Raspberry Pi",
      "description": "Criar a tarefa sequencial 20 para revisar um item do plano de manutenção do Raspberry Pi.",
      "category": "Projetos pessoais",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "date_reference": { "expression": null, "type": "none" },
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

Objeto validado pelo backend:
```json
{
  "tasks": [
    {
      "title": "Revisar item do plano de manutenção do Raspberry Pi",
      "description": "Criar a tarefa sequencial 01 para revisar um item do plano de manutenção do Raspberry Pi.",
      "category": "Projetos pessoais",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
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
      "title": "Revisar item do plano de manutenção do Raspberry Pi",
      "description": "Criar a tarefa sequencial 02 para revisar um item do plano de manutenção do Raspberry Pi.",
      "category": "Projetos pessoais",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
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
      "title": "Revisar item do plano de manutenção do Raspberry Pi",
      "description": "Criar a tarefa sequencial 03 para revisar um item do plano de manutenção do Raspberry Pi.",
      "category": "Projetos pessoais",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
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
      "title": "Revisar item do plano de manutenção do Raspberry Pi",
      "description": "Criar a tarefa sequencial 04 para revisar um item do plano de manutenção do Raspberry Pi.",
      "category": "Projetos pessoais",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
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
      "title": "Revisar item do plano de manutenção do Raspberry Pi",
      "description": "Criar a tarefa sequencial 05 para revisar um item do plano de manutenção do Raspberry Pi.",
      "category": "Projetos pessoais",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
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
      "title": "Revisar item do plano de manutenção do Raspberry Pi",
      "description": "Criar a tarefa sequencial 06 para revisar um item do plano de manutenção do Raspberry Pi.",
      "category": "Projetos pessoais",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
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
      "title": "Revisar item do plano de manutenção do Raspberry Pi",
      "description": "Criar a tarefa sequencial 07 para revisar um item do plano de manutenção do Raspberry Pi.",
      "category": "Projetos pessoais",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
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
      "title": "Revisar item do plano de manutenção do Raspberry Pi",
      "description": "Criar a tarefa sequencial 08 para revisar um item do plano de manutenção do Raspberry Pi.",
      "category": "Projetos pessoais",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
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
      "title": "Revisar item do plano de manutenção do Raspberry Pi",
      "description": "Criar a tarefa sequencial 09 para revisar um item do plano de manutenção do Raspberry Pi.",
      "category": "Projetos pessoais",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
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
      "title": "Revisar item do plano de manutenção do Raspberry Pi",
      "description": "Criar a tarefa sequencial 10 para revisar um item do plano de manutenção do Raspberry Pi.",
      "category": "Projetos pessoais",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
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
      "title": "Revisar item do plano de manutenção do Raspberry Pi",
      "description": "Criar a tarefa sequencial 11 para revisar um item do plano de manutenção do Raspberry Pi.",
      "category": "Projetos pessoais",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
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
      "title": "Revisar item do plano de manutenção do Raspberry Pi",
      "description": "Criar a tarefa sequencial 12 para revisar um item do plano de manutenção do Raspberry Pi.",
      "category": "Projetos pessoais",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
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
      "title": "Revisar item do plano de manutenção do Raspberry Pi",
      "description": "Criar a tarefa sequencial 13 para revisar um item do plano de manutenção do Raspberry Pi.",
      "category": "Projetos pessoais",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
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
      "title": "Revisar item do plano de manutenção do Raspberry Pi",
      "description": "Criar a tarefa sequencial 14 para revisar um item do plano de manutenção do Raspberry Pi.",
      "category": "Projetos pessoais",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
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
      "title": "Revisar item do plano de manutenção do Raspberry Pi",
      "description": "Criar a tarefa sequencial 15 para revisar um item do plano de manutenção do Raspberry Pi.",
      "category": "Projetos pessoais",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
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
      "title": "Revisar item do plano de manutenção do Raspberry Pi",
      "description": "Criar a tarefa sequencial 16 para revisar um item do plano de manutenção do Raspberry Pi.",
      "category": "Projetos pessoais",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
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
      "title": "Revisar item do plano de manutenção do Raspberry Pi",
      "description": "Criar a tarefa sequencial 17 para revisar um item do plano de manutenção do Raspberry Pi.",
      "category": "Projetos pessoais",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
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
      "title": "Revisar item do plano de manutenção do Raspberry Pi",
      "description": "Criar a tarefa sequencial 18 para revisar um item do plano de manutenção do Raspberry Pi.",
      "category": "Projetos pessoais",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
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
      "title": "Revisar item do plano de manutenção do Raspberry Pi",
      "description": "Criar a tarefa sequencial 19 para revisar um item do plano de manutenção do Raspberry Pi.",
      "category": "Projetos pessoais",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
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
      "title": "Revisar item do plano de manutenção do Raspberry Pi",
      "description": "Criar a tarefa sequencial 20 para revisar um item do plano de manutenção do Raspberry Pi.",
      "category": "Projetos pessoais",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
      "date_reference": {
        "expression": null,
        "type": "none"
      },
      "invalid_date": null,
      "recurrence": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    }
  ],
  "directories": [],
  "_schema_valid": true
}
```

#### Rodada 4 — 4.80s — 1 requisição(ões)

Tentativa do provedor 1:
```text
{
  "tasks": [
    {"title":"Revisar item 01 do plano de manutenção do Raspberry Pi","description":"Revisar item 01 do plano de manutenção do Raspberry Pi","category":"Projetos pessoais","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},
    {"title":"Revisar item 02 do plano de manutenção do Raspberry Pi","description":"Revisar item 02 do plano de manutenção do Raspberry Pi","category":"Projetos pessoais","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},
    {"title":"Revisar item 03 do plano de manutenção do Raspberry Pi","description":"Revisar item 03 do plano de manutenção do Raspberry Pi","category":"Projetos pessoais","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},
    {"title":"Revisar item 04 do plano de manutenção do Raspberry Pi","description":"Revisar item 04 do plano de manutenção do Raspberry Pi","category":"Projetos pessoais","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},
    {"title":"Revisar item 05 do plano de manutenção do Raspberry Pi","description":"Revisar item 05 do plano de manutenção do Raspberry Pi","category":"Projetos pessoais","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},
    {"title":"Revisar item 06 do plano de manutenção do Raspberry Pi","description":"Revisar item 06 do plano de manutenção do Raspberry Pi","category":"Projetos pessoais","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},
    {"title":"Revisar item 07 do plano de manutenção do Raspberry Pi","description":"Revisar item 07 do plano de manutenção do Raspberry Pi","category":"Projetos pessoais","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},
    {"title":"Revisar item 08 do plano de manutenção do Raspberry Pi","description":"Revisar item 08 do plano de manutenção do Raspberry Pi","category":"Projetos pessoais","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},
    {"title":"Revisar item 09 do plano de manutenção do Raspberry Pi","description":"Revisar item 09 do plano de manutenção do Raspberry Pi","category":"Projetos pessoais","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},
    {"title":"Revisar item 10 do plano de manutenção do Raspberry Pi","description":"Revisar item 10 do plano de manutenção do Raspberry Pi","category":"Projetos pessoais","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},
    {"title":"Revisar item 11 do plano de manutenção do Raspberry Pi","description":"Revisar item 11 do plano de manutenção do Raspberry Pi","category":"Projetos pessoais","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},
    {"title":"Revisar item 12 do plano de manutenção do Raspberry Pi","description":"Revisar item 12 do plano de manutenção do Raspberry Pi","category":"Projetos pessoais","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},
    {"title":"Revisar item 13 do plano de manutenção do Raspberry Pi","description":"Revisar item 13 do plano de manutenção do Raspberry Pi","category":"Projetos pessoais","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},
    {"title":"Revisar item 14 do plano de manutenção do Raspberry Pi","description":"Revisar item 14 do plano de manutenção do Raspberry Pi","category":"Projetos pessoais","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},
    {"title":"Revisar item 15 do plano de manutenção do Raspberry Pi","description":"Revisar item 15 do plano de manutenção do Raspberry Pi","category":"Projetos pessoais","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},
    {"title":"Revisar item 16 do plano de manutenção do Raspberry Pi","description":"Revisar item 16 do plano de manutenção do Raspberry Pi","category":"Projetos pessoais","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},
    {"title":"Revisar item 17 do plano de manutenção do Raspberry Pi","description":"Revisar item 17 do plano de manutenção do Raspberry Pi","category":"Projetos pessoais","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},
    {"title":"Revisar item 18 do plano de manutenção do Raspberry Pi","description":"Revisar item 18 do plano de manutenção do Raspberry Pi","category":"Projetos pessoais","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},
    {"title":"Revisar item 19 do plano de manutenção do Raspberry Pi","description":"Revisar item 19 do plano de manutenção do Raspberry Pi","category":"Projetos pessoais","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},
    {"title":"Revisar item 20 do plano de manutenção do Raspberry Pi","description":"Revisar item 20 do plano de manutenção do Raspberry Pi","category":"Projetos pessoais","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]}
  ],
  "directories": []
}
```

Objeto validado pelo backend:
```json
{
  "tasks": [
    {
      "title": "Revisar item 01 do plano de manutenção do Raspberry Pi",
      "description": "Revisar item 01 do plano de manutenção do Raspberry Pi",
      "category": "Projetos pessoais",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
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
      "title": "Revisar item 02 do plano de manutenção do Raspberry Pi",
      "description": "Revisar item 02 do plano de manutenção do Raspberry Pi",
      "category": "Projetos pessoais",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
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
      "title": "Revisar item 03 do plano de manutenção do Raspberry Pi",
      "description": "Revisar item 03 do plano de manutenção do Raspberry Pi",
      "category": "Projetos pessoais",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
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
      "title": "Revisar item 04 do plano de manutenção do Raspberry Pi",
      "description": "Revisar item 04 do plano de manutenção do Raspberry Pi",
      "category": "Projetos pessoais",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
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
      "title": "Revisar item 05 do plano de manutenção do Raspberry Pi",
      "description": "Revisar item 05 do plano de manutenção do Raspberry Pi",
      "category": "Projetos pessoais",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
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
      "title": "Revisar item 06 do plano de manutenção do Raspberry Pi",
      "description": "Revisar item 06 do plano de manutenção do Raspberry Pi",
      "category": "Projetos pessoais",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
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
      "title": "Revisar item 07 do plano de manutenção do Raspberry Pi",
      "description": "Revisar item 07 do plano de manutenção do Raspberry Pi",
      "category": "Projetos pessoais",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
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
      "title": "Revisar item 08 do plano de manutenção do Raspberry Pi",
      "description": "Revisar item 08 do plano de manutenção do Raspberry Pi",
      "category": "Projetos pessoais",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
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
      "title": "Revisar item 09 do plano de manutenção do Raspberry Pi",
      "description": "Revisar item 09 do plano de manutenção do Raspberry Pi",
      "category": "Projetos pessoais",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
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
      "title": "Revisar item 10 do plano de manutenção do Raspberry Pi",
      "description": "Revisar item 10 do plano de manutenção do Raspberry Pi",
      "category": "Projetos pessoais",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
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
      "title": "Revisar item 11 do plano de manutenção do Raspberry Pi",
      "description": "Revisar item 11 do plano de manutenção do Raspberry Pi",
      "category": "Projetos pessoais",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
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
      "title": "Revisar item 12 do plano de manutenção do Raspberry Pi",
      "description": "Revisar item 12 do plano de manutenção do Raspberry Pi",
      "category": "Projetos pessoais",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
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
      "title": "Revisar item 13 do plano de manutenção do Raspberry Pi",
      "description": "Revisar item 13 do plano de manutenção do Raspberry Pi",
      "category": "Projetos pessoais",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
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
      "title": "Revisar item 14 do plano de manutenção do Raspberry Pi",
      "description": "Revisar item 14 do plano de manutenção do Raspberry Pi",
      "category": "Projetos pessoais",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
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
      "title": "Revisar item 15 do plano de manutenção do Raspberry Pi",
      "description": "Revisar item 15 do plano de manutenção do Raspberry Pi",
      "category": "Projetos pessoais",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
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
      "title": "Revisar item 16 do plano de manutenção do Raspberry Pi",
      "description": "Revisar item 16 do plano de manutenção do Raspberry Pi",
      "category": "Projetos pessoais",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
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
      "title": "Revisar item 17 do plano de manutenção do Raspberry Pi",
      "description": "Revisar item 17 do plano de manutenção do Raspberry Pi",
      "category": "Projetos pessoais",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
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
      "title": "Revisar item 18 do plano de manutenção do Raspberry Pi",
      "description": "Revisar item 18 do plano de manutenção do Raspberry Pi",
      "category": "Projetos pessoais",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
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
      "title": "Revisar item 19 do plano de manutenção do Raspberry Pi",
      "description": "Revisar item 19 do plano de manutenção do Raspberry Pi",
      "category": "Projetos pessoais",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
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
      "title": "Revisar item 20 do plano de manutenção do Raspberry Pi",
      "description": "Revisar item 20 do plano de manutenção do Raspberry Pi",
      "category": "Projetos pessoais",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
      "date_reference": {
        "expression": null,
        "type": "none"
      },
      "invalid_date": null,
      "recurrence": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    }
  ],
  "directories": [],
  "_schema_valid": true
}
```

#### Rodada 5 — 2.29s — 1 requisição(ões)

Erro tratado: O provedor de IA respondeu com erro HTTP 503.

Tentativa do provedor 1:
```text

```

### Caso 9 — Despejo realista

Critérios com falha:
- P1: estudar normalização até 05/12, Faculdade (0/10)
- P1: estudo mantém o contexto da prova de segunda-feira (1/10)
- P1: revisão do carro em 04/12 de manhã, prioridade alta, freio citado (1/10)
- P1: reunião com Dionathan em 04/12 à tarde, sem hora exata (1/10)
- P1: natação tem recorrência semanal estruturada e categoria Treino (1/10)
- P1: festa em 19/12 e quatro ações preservadas (1/10)
- P2: livro/arquitetura de software não se perde sem prazo inventado (1/10)
- P1: ligar para operadora hoje, 03/12 (1/10)
- chamadas rejeitadas (9/10)

#### Rodada 1 — 2.17s — 1 requisição(ões)

Erro tratado: O provedor de IA respondeu com erro HTTP 503.

Tentativa do provedor 1:
```text

```

#### Rodada 2 — 2.14s — 1 requisição(ões)

Erro tratado: O provedor de IA respondeu com erro HTTP 503.

Tentativa do provedor 1:
```text

```

#### Rodada 3 — 2.16s — 1 requisição(ões)

Erro tratado: O provedor de IA respondeu com erro HTTP 503.

Tentativa do provedor 1:
```text

```

#### Rodada 4 — 2.04s — 1 requisição(ões)

Erro tratado: O provedor de IA respondeu com erro HTTP 503.

Tentativa do provedor 1:
```text

```

#### Rodada 5 — 2.03s — 1 requisição(ões)

Erro tratado: O provedor de IA respondeu com erro HTTP 503.

Tentativa do provedor 1:
```text

```

#### Rodada 6 — 2.28s — 1 requisição(ões)

Erro tratado: O provedor de IA respondeu com erro HTTP 503.

Tentativa do provedor 1:
```text

```

#### Rodada 7 — 3.21s — 1 requisição(ões)

Tentativa do provedor 1:
```text
{"tasks":[{"title":"Estudar normalização","description":"Estudar normalização para prova de banco de dados na faculdade","category":"Faculdade","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":"até sábado","type":"future"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Levar carro na revisão","description":"Levar o carro na revisão (urgente, barulho no freio)","category":"Casa","is_project":false,"project_name":null,"directory_name":null,"priority":"alta","date_reference":{"expression":"amanhã de manhã","type":"future"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Reunião com Dionathan","description":"Reunião com a Dionathan sobre o sistema de recursos","category":"Projetos pessoais","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":"amanhã à tarde","type":"future"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Natação","description":"Natação às 19h","category":"Treino","is_project":false,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":"toda terça e quinta","type":"none"},"invalid_date":null,"recurrence":{"frequency":"weekly","interval":1,"weekdays":[2,4],"day_of_month":null,"end_date":null},"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Organizar festa surpresa da irmã","description":"Organizar a festa surpresa da minha irmã dia 19","category":"Casa","is_project":true,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":"dia 19","type":"future"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[{"title":"Reservar o salão","completed":false},{"title":"Encomendar o bolo","completed":false},{"title":"Fazer lista de convidados","completed":false},{"title":"Avisar o pessoal","completed":false}]},{"title":"Ler livro sobre arquitetura de software","description":"Começar a ler um livro por mês, o primeiro sobre arquitetura de software","category":"Projetos pessoais","is_project":true,"project_name":null,"directory_name":null,"priority":"média","date_reference":{"expression":null,"type":"none"},"invalid_date":null,"recurrence":{"frequency":"monthly","interval":1,"weekdays":[],"day_of_month":null,"end_date":null},"estimated_minutes":0,"status":"A fazer","subtasks":[]},{"title":"Ligar para operadora","description":"Ligar para a operadora hoje ainda","category":"Casa","is_project":false,"project_name":null,"directory_name":null,"priority":"alta","date_reference":{"expression":"hoje","type":"future"},"invalid_date":null,"recurrence":null,"estimated_minutes":0,"status":"A fazer","subtasks":[]}],"directories":[]}
```

Objeto validado pelo backend:
```json
{
  "tasks": [
    {
      "title": "Estudar normalização",
      "description": "Estudar normalização para prova de banco de dados na faculdade\nContexto informado: segunda tem prova de banco de dados na faculdade e ainda não estudei normalização",
      "category": "Faculdade",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": "2026-12-07T00:00:00-03:00",
      "date_reference": {
        "expression": "segunda",
        "type": "future"
      },
      "invalid_date": null,
      "recurrence": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Levar carro na revisão",
      "description": "Levar o carro na revisão (urgente, barulho no freio)",
      "category": "Casa",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "alta",
      "due_at": "2026-12-04T00:00:00-03:00",
      "date_reference": {
        "expression": "amanhã",
        "type": "future"
      },
      "invalid_date": null,
      "recurrence": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Reunião com Dionathan",
      "description": "Reunião com a Dionathan sobre o sistema de recursos",
      "category": "Projetos pessoais",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": "2026-12-04T00:00:00-03:00",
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
      "description": "Natação às 19h\nContexto informado: toda terça e quinta é natação às 19h.",
      "category": "Treino",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": "2026-12-03T19:00:00-03:00",
      "date_reference": {
        "expression": "toda terça e quinta",
        "type": "future"
      },
      "invalid_date": null,
      "recurrence": {
        "frequency": "weekly",
        "interval": 1,
        "weekdays": [
          2,
          4
        ],
        "day_of_month": null,
        "start_date": "2026-12-03",
        "end_date": null
      },
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Organizar festa surpresa da irmã",
      "description": "Organizar a festa surpresa da minha irmã dia 19",
      "category": "Casa",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": "2026-12-19T00:00:00-03:00",
      "date_reference": {
        "expression": "dia 19",
        "type": "future"
      },
      "invalid_date": null,
      "recurrence": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": [
        {
          "title": "Reservar o salão",
          "completed": false
        },
        {
          "title": "Encomendar o bolo",
          "completed": false
        },
        {
          "title": "Fazer lista de convidados",
          "completed": false
        },
        {
          "title": "Avisar o pessoal",
          "completed": false
        }
      ]
    },
    {
      "title": "Ler livro sobre arquitetura de software",
      "description": "Começar a ler um livro por mês, o primeiro sobre arquitetura de software",
      "category": "Projetos pessoais",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": null,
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
      "title": "Ligar para operadora",
      "description": "Ligar para a operadora hoje ainda",
      "category": "Casa",
      "category_color": null,
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "alta",
      "due_at": "2026-12-03T00:00:00-03:00",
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
  "directories": [],
  "_schema_valid": true
}
```

#### Rodada 8 — 2.19s — 1 requisição(ões)

Erro tratado: O provedor de IA respondeu com erro HTTP 503.

Tentativa do provedor 1:
```text

```

#### Rodada 9 — 2.21s — 1 requisição(ões)

Erro tratado: O provedor de IA respondeu com erro HTTP 503.

Tentativa do provedor 1:
```text

```

#### Rodada 10 — 2.04s — 1 requisição(ões)

Erro tratado: O provedor de IA respondeu com erro HTTP 503.

Tentativa do provedor 1:
```text

```


## Resumo

- Critérios estáveis: 14/50
- Critérios que atendem ao limiar definido: 14/50
- Casos com ao menos um critério não estável: 9/11
- Limitações conhecidas totalmente atendidas: 0/10
