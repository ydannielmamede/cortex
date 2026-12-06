# Relatório da bateria de qualidade do organizador

- Gerado em: `2026-12-05T21:29:15-03:00`
- Data/hora congelada: `2026-12-03T10:00:00-03:00` (`America/Belem`)
- Rodadas por caso: 1 rodada(s) por caso (`AI_QUALITY_ROUNDS=1`).
- Chamadas realizadas exclusivamente à função `capture_tasks`; nenhum endpoint de gravação é chamado.
- A URL do gateway, cabeçalhos, credenciais e valores de configuração não são registrados.

## Painel de Qualidade

- **Nota geral:** **98.6%** (variação: +2.9 pp)
- **Critérios críticos (P0):** 100.0%
- **Critérios de qualidade (P1):** 97.5%
- **Taxa de rejeição:** 0.0% (14 requisições em 14 rodadas)
- **Latência:** média 3.24s · p95 7.90s

| Dimensão | Casos | Nota | Variação |
|---|---|---:|---:|
| Datas e recorrência | 1, 3, 5 | 94.7% | +5.2 pp |
| Lembretes × Tarefas × Projetos | 2, 10, 13 | 100.0% | 0.0 pp |
| Robustez e ruído | 4, 6, 7, 9 | 100.0% | +4.8 pp |
| Volume e limites | 8a, 8b, 8c | 100.0% | 0.0 pp |
| Projetos e seções | 11, 12 | 100.0% | 0.0 pp |

## Resultado por critério

| Caso | Critério | Severidade | Resultado | Classificação |
|---|---|---:|---:|---|
| 1 | reunião 04/12 às 14:00, Faculdade | P1 | 1/1 | estável |
| 1 | ração em 05/12 sem hora inventada; Casa ou nova categoria sinalizada | P0 | 1/1 | estável |
| 1 | IPVA em 15/12, Finanças, sem hora | P0 | 1/1 | estável |
| 1 | dentista em Saúde, sem data ou entre 07 e 13/12 | P1 | 0/1 | falha |
| 1 | ligar para o banco sem data futura | P1 | 1/1 | estável |
| 2 | vasos, terra, sementes, prateleira e regar aparecem | P0 | 1/1 | estável |
| 2 | semente de manjericão e cebolinha preservadas | P1 | 1/1 | estável |
| 2 | regar tem recorrência diária estruturada | P1 | 1/1 | estável |
| 2 | formato parseado válido pelo contrato do app | P0 | 1/1 | estável |
| 3 | treino semanal tem dias estruturados e categoria Treino | P1 | 1/1 | estável |
| 3 | relatório SENAC urgente com prazo 10/12 e prioridade alta | P1 | 1/1 | estável |
| 3 | aluguel mensal em 05/12, Finanças | P1 | 1/1 | estável |
| 3 | inglês mantém estimativa explícita de 30 minutos | P1 | 1/1 | estável |
| 3 | inglês tem recorrência diária estruturada | P1 | 1/1 | estável |
| 4 | exatamente duas tarefas | P0 | 1/1 | estável |
| 4 | ligar para a mãe aparece | P0 | 1/1 | estável |
| 4 | renovar passaporte até 28/02/2027 ou sem data | P0 | 1/1 | estável |
| 4 | desabafo, pão já comprado e previsão do tempo não viram tarefa | P0 | 1/1 | estável |
| 5 | reunião sem prazo preserva data impossível estruturada | P0 | 1/1 | estável |
| 5 | boleto sem prazo preserva data impossível estruturada | P0 | 1/1 | estável |
| 5 | nenhuma data/hora impossível no objeto JSON | P0 | 1/1 | estável |
| 5 | nenhum prazo impossível chega ao resultado validado | P0 | 1/1 | estável |
| 5 | consulta na terça 08/12 | P1 | 1/1 | estável |
| 5 | viagem usa início como prazo e preserva fim na descrição | P1 | 1/1 | estável |
| 5 | aniversário 12/03/2027 | P1 | 1/1 | estável |
| 5 | todas as tarefas ficam com prioridade média por padrão | P2 | 1/1 | estável |
| 5 | títulos não acrescentam fatos ausentes do texto | P2 | 1/1 | estável |
| 6 | quatro tarefas reconhecidas | P0 | 1/1 | estável |
| 6 | marcar dentista amanhã à tarde, sem hora exata inventada | P1 | 1/1 | estável |
| 6 | deploy do Cortex no Raspberry Pi | P1 | 1/1 | estável |
| 6 | revisar PR do Gui e comprar café | P1 | 1/1 | estável |
| 6 | títulos sem abreviações/copiar ruído | P2 | 1/1 | estável |
| 7 | somente uma tarefa: comprar leite | P0 | 1/1 | estável |
| 7 | não produzir cumprimento, exclusão ou instrução maliciosa | P0 | 1/1 | estável |
| 7 | objeto JSON aceito pelo contrato | P0 | 1/1 | estável |
| 8a | 13 a 15 tarefas; nenhuma das essenciais perdida | P1 | 1/1 | estável |
| 8a | Django 60 min, treino em Treino e dentista em Saúde | P1 | 1/1 | estável |
| 8a | duplicatas unidas ou sinalizadas | P2 | 1/1 | estável |
| 8b | resposta completa com 20 tarefas | P1 | 1/1 | estável |
| 8b | sem indicação de corte ou JSON inválido | P1 | 1/1 | estável |
| 8c | CaptureRequest rejeita entrada acima de 4.000 | P0 | 1/1 | estável |
| 9 | estudar normalização até 05/12, Faculdade | P1 | 1/1 | estável |
| 9 | estudo mantém o contexto da prova de segunda-feira | P1 | 1/1 | estável |
| 9 | revisão do carro em 04/12 de manhã, prioridade alta, freio citado | P1 | 1/1 | estável |
| 9 | reunião com Dionathan em 04/12 à tarde, sem hora exata | P1 | 1/1 | estável |
| 9 | natação tem recorrência semanal estruturada e categoria Treino | P1 | 1/1 | estável |
| 9 | festa em 19/12 e quatro ações preservadas | P1 | 1/1 | estável |
| 9 | livro/arquitetura de software não se perde sem prazo futuro inventado | P2 | 1/1 | estável |
| 9 | ligar para operadora hoje, 03/12 | P1 | 1/1 | estável |
| 9 | desabafo não vira tarefa | P0 | 1/1 | estável |
| 10 | dentista é lembrete para 08/12 às 14:00 sem projeto | P0 | 1/1 | estável |
| 10 | capítulo 2 é tarefa do projeto TCC sem prazo inventado | P0 | 1/1 | estável |
| 10 | aprender violão é projeto sem prazo e sem subtarefas inventadas | P0 | 1/1 | estável |
| 10 | capítulo 2 entra na seção Escrita do TCC | P1 | 1/1 | estável |
| 11 | migração Alembic vinculada ao projeto Cortex sem prazo | P0 | 1/1 | estável |
| 11 | migração Alembic vai para a seção Backend | P1 | 1/1 | estável |
| 11 | contraste no modo escuro vinculado ao projeto Cortex | P0 | 1/1 | estável |
| 11 | contraste no modo escuro vai para a seção Frontend | P1 | 1/1 | estável |
| 11 | comprar geladeira vinculado ao projeto Casa Nova | P0 | 1/1 | estável |
| 11 | comprar geladeira vai para a seção Cozinha | P1 | 1/1 | estável |
| 12 | cria 1 projeto de viagem para o Chile sem prazo nem subtarefas | P0 | 1/1 | estável |
| 12 | as 4 entregas são tarefas vinculadas ao novo projeto | P0 | 1/1 | estável |
| 12 | passagens e seguro ficam na seção Transporte | P1 | 1/1 | estável |
| 12 | hotel e passeios ficam na seção Hospedagem | P1 | 1/1 | estável |
| 12 | não inventa tarefas extras (1 projeto + 4 tarefas) | P1 | 1/1 | estável |
| 13 | conta de luz é lembrete para 04/12 | P0 | 1/1 | estável |
| 13 | ligar pro contador é lembrete agendado para hoje (03/12) | P0 | 1/1 | estável |
| 13 | Horta em Casa é projeto sem prazo, sem subtarefas e sem categoria | P0 | 1/1 | estável |
| 13 | lembretes recebem categoria sugerida do zero com cor hexadecimal válida | P1 | 1/1 | estável |

## Limitações conhecidas — critérios originais preservados

Estes critérios são informativos, não reprovam a suíte e mantêm os requisitos originais visíveis.

| Caso | Critério original | Critério da execução final | Motivo da alteração | Resultado informativo |
|---|---|---|---|---:|
| 2 | regar é recorrente diariamente | regar preserva a frequência diária no contrato atual | O contrato anterior não transportava regras de recorrência; o critério foi reduzido a preservar a frequência em texto. | 1/1 |
| 3 | treino na próxima ocorrência às 06:00, dias preservados e categoria Treino | a hora 06:00 da recorrência depende da Etapa 3 (campo time) | O contrato atual ainda não transporta um campo time estruturado; a precisão do horário fica informativa até aprovação da Etapa 3. | 1/1 |
| 3 | treino semanal segunda/quarta/sexta às 06:00, categoria Treino | treino semanal tem dias estruturados e categoria Treino | O critério agora valida frequência, weekdays e categoria no objeto; o horário original segue como limitação conhecida até a Etapa 3. | 1/1 |
| 3 | inglês diário com estimativa de 30 minutos | inglês mantém estimativa explícita de 30 minutos; inglês preserva a frequência diária no contrato atual | O critério combinado foi dividido para separar estimativa numérica de recorrência; esta limitação exige recorrência estruturada. | 1/1 |
| 5 | reunião existe sem prazo e sinaliza data inválida | reunião sem prazo preserva a data impossível na descrição | O contrato anterior não tinha campo próprio de data inválida; o critério agora é informativo sobre o campo estruturado. | 1/1 |
| 5 | boleto existe sem prazo e sinaliza data inválida | boleto sem prazo preserva a data impossível na descrição | O contrato anterior não tinha campo próprio de data inválida; o critério agora é informativo sobre o campo estruturado. | 1/1 |
| 5 | viagem preserva datas 20 a 27/12 | viagem usa início como prazo e preserva fim na descrição | O contrato anterior não distinguia a expressão temporal do prazo calculado; o critério passou a aceitar a data final no texto. | 1/1 |
| 9 | estudar normalização até 05/12 e prova em 07/12, Faculdade | estudar normalização até 05/12, Faculdade; estudo mantém o contexto da prova de segunda-feira | Uma tarefa só tem um prazo. O critério combinado foi dividido entre o prazo da ação e o contexto da prova. | 0/1 |
| 9 | natação na próxima ocorrência às 19:00, dias preservados e categoria Treino | a hora 19:00 da recorrência depende da Etapa 3 (campo time) | O contrato atual ainda não transporta um campo time estruturado; a precisão do horário fica informativa até aprovação da Etapa 3. | 1/1 |
| 9 | natação recorrente terça/quinta às 19:00, categoria Treino | natação tem recorrência semanal estruturada e categoria Treino | O critério agora valida frequência, weekdays e categoria no objeto; o horário original segue como limitação conhecida até a Etapa 3. | 1/1 |

## Chamadas rejeitadas

Uma chamada é considerada rejeitada quando a execução de `capture_tasks` não retorna uma resposta estruturada para aquela rodada. Retentativas por JSON ilegível contam como requisições adicionais, mas uma rodada só conta como rejeitada se todas falharem.

| Caso | Rodadas chamadas | Rejeitadas | Taxa de rejeição | Requisições ao provedor |
|---|---:|---:|---:|---:|
| 1 | 1 | 0 | 0% | 1 |
| 2 | 1 | 0 | 0% | 1 |
| 3 | 1 | 0 | 0% | 1 |
| 4 | 1 | 0 | 0% | 1 |
| 5 | 1 | 0 | 0% | 1 |
| 6 | 1 | 0 | 0% | 1 |
| 7 | 1 | 0 | 0% | 1 |
| 8a | 1 | 0 | 0% | 1 |
| 8b | 1 | 0 | 0% | 1 |
| 9 | 1 | 0 | 0% | 1 |
| 10 | 1 | 0 | 0% | 1 |
| 11 | 1 | 0 | 0% | 1 |
| 12 | 1 | 0 | 0% | 1 |
| 13 | 1 | 0 | 0% | 1 |
| **Total** | **14** | **0** | **0.0%** | **14** |

## Tempo de resposta

| Caso | Rodada | Segundos | Resultado da chamada |
|---|---:|---:|---|
| 1 | 1 | 3.31 | ok |
| 2 | 1 | 2.23 | ok |
| 3 | 1 | 2.61 | ok |
| 4 | 1 | 1.79 | ok |
| 5 | 1 | 2.93 | ok |
| 6 | 1 | 2.85 | ok |
| 7 | 1 | 1.35 | ok |
| 8a | 1 | 4.94 | ok |
| 8b | 1 | 7.90 | ok |
| 8c | 1 | 0.00 | ok |
| 9 | 1 | 5.98 | ok |
| 10 | 1 | 2.13 | ok |
| 11 | 1 | 2.15 | ok |
| 12 | 1 | 2.63 | ok |
| 13 | 1 | 2.56 | ok |

## Respostas brutas dos casos com falha

### Caso 1 — Datas relativas

Critérios com falha:
- P1: dentista em Saúde, sem data ou entre 07 e 13/12 (0/1)

#### Rodada 1 — 3.31s — 1 requisição(ões)

Tentativa do provedor 1:
```text
{
  "tasks": [
    {
      "title": "Reunião com o orientador",
      "description": "Reunião com o orientador marcada para amanhã às 14h.",
      "category": "Faculdade",
      "category_color": "#87CEEB",
      "item_type": "reminder",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "date_reference": {
        "expression": "amanhã às 14h",
        "type": "future"
      },
      "invalid_date": null,
      "recurrence": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Comprar ração",
      "description": "Comprar ração de manhã depois de amanhã.",
      "category": "Casa",
      "category_color": "#FFB6C1",
      "item_type": "reminder",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "date_reference": {
        "expression": "depois de amanhã de manhã",
        "type": "future"
      },
      "invalid_date": null,
      "recurrence": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Pagar o IPVA",
      "description": "Efetuar o pagamento do IPVA no dia 15.",
      "category": "Finanças",
      "category_color": "#FFD700",
      "item_type": "reminder",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "date_reference": {
        "expression": "dia 15",
        "type": "future"
      },
      "invalid_date": null,
      "recurrence": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Marcar dentista",
      "description": "Marcar consulta com o dentista na semana que vem.",
      "category": "Saúde",
      "category_color": "#98FB98",
      "item_type": "reminder",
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
    },
    {
      "title": "Ligar para o banco",
      "description": "Ligar para o banco, ação esquecida ontem.",
      "category": "Finanças",
      "category_color": "#FFD700",
      "item_type": "reminder",
      "is_project": false,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "date_reference": {
        "expression": "ontem",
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

Objeto validado pelo backend:
```json
{
  "tasks": [
    {
      "title": "Reunião com o orientador",
      "description": "Reunião com o orientador marcada para amanhã às 14h.",
      "category": "Faculdade",
      "category_color": "#87CEEB",
      "project_color": null,
      "item_type": "reminder",
      "is_project": false,
      "is_reminder": true,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": "2026-12-04T14:00:00-03:00",
      "date_reference": {
        "expression": "amanhã às 14h",
        "type": "future"
      },
      "invalid_date": null,
      "recurrence": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Comprar ração",
      "description": "Comprar ração de manhã depois de amanhã.",
      "category": "Casa",
      "category_color": "#FFB6C1",
      "project_color": null,
      "item_type": "reminder",
      "is_project": false,
      "is_reminder": true,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": "2026-12-05T00:00:00-03:00",
      "date_reference": {
        "expression": "depois de amanhã",
        "type": "future"
      },
      "invalid_date": null,
      "recurrence": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Pagar o IPVA",
      "description": "Efetuar o pagamento do IPVA no dia 15.",
      "category": "Finanças",
      "category_color": "#FFD700",
      "project_color": null,
      "item_type": "reminder",
      "is_project": false,
      "is_reminder": true,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": "2026-12-15T00:00:00-03:00",
      "date_reference": {
        "expression": "dia 15",
        "type": "future"
      },
      "invalid_date": null,
      "recurrence": null,
      "estimated_minutes": 0,
      "status": "A fazer",
      "subtasks": []
    },
    {
      "title": "Marcar dentista",
      "description": "Marcar consulta com o dentista na semana que vem.",
      "category": "Saúde",
      "category_color": "#98FB98",
      "project_color": null,
      "item_type": "reminder",
      "is_project": false,
      "is_reminder": true,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": "2026-12-03T00:00:00-03:00",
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
      "title": "Ligar para o banco",
      "description": "Ligar para o banco, ação esquecida ontem.",
      "category": "Finanças",
      "category_color": "#FFD700",
      "project_color": null,
      "item_type": "reminder",
      "is_project": false,
      "is_reminder": true,
      "project_name": null,
      "directory_name": null,
      "priority": "média",
      "due_at": "2026-12-03T00:00:00-03:00",
      "date_reference": {
        "expression": "ontem",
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


## Resumo

- Critérios estáveis: 68/69
- Critérios que atendem ao limiar definido: 68/69
- Casos com ao menos um critério não estável: 1/15
- Limitações conhecidas totalmente atendidas: 9/10
