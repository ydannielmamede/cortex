# Relatório da bateria de qualidade do organizador

- Gerado em: `2026-12-08T10:37:46-03:00`
- Data/hora congelada: `2026-12-03T10:00:00-03:00` (`America/Belem`)
- Rodadas por caso: 1 rodada(s) por caso (`AI_QUALITY_ROUNDS=1`).
- Chamadas realizadas exclusivamente à função `capture_tasks`; nenhum endpoint de gravação é chamado.
- A URL do gateway, cabeçalhos, credenciais e valores de configuração não são registrados.

## Painel de Qualidade

- **Nota geral:** **100.0%** (variação: 0.0 pp)
- **Critérios críticos (P0):** 100.0%
- **Critérios de qualidade (P1):** 100.0%
- **Taxa de rejeição:** 0.0% (3 requisições em 3 rodadas)
- **Latência:** média 3.39s · p95 3.80s

| Dimensão | Casos | Nota | Variação |
|---|---|---:|---:|
| Matriz de Eisenhower | 15 | 100.0% | — |
| Kanban e Status | 16 | 100.0% | — |
| Time Blocking | 17 | 100.0% | — |

## Resultado por critério

| Caso | Critério | Severidade | Resultado | Classificação |
|---|---|---:|---:|---|
| 15 | vazamento na pia vai para Q1 com prioridade alta | P0 | 1/1 | estável |
| 15 | estudar arquitetura limpa vai para Q2 com prazo 15/12 e antecedência de 3 dias | P0 | 1/1 | estável |
| 15 | revisão de planilhas vai para Q3 (delegar) | P0 | 1/1 | estável |
| 15 | comprar pilhas fica na Caixa de entrada (eisenhower_quadrant=null) | P0 | 1/1 | estável |
| 15 | projeto Blog Pessoal não tem quadrante nem prazo | P0 | 1/1 | estável |
| 15 | papel de parede vai para Q4 com prioridade baixa | P1 | 1/1 | estável |
| 16 | refatorar autenticação entra como Em andamento no projeto Cortex | P0 | 1/1 | estável |
| 16 | escrever testes do calendário entra como A fazer no projeto Cortex | P0 | 1/1 | estável |
| 16 | revisão do TCC entra como Em andamento no projeto TCC | P0 | 1/1 | estável |
| 16 | ação já concluída (documentos do seguro) não vira tarefa | P0 | 1/1 | estável |
| 16 | tarefas de projeto sem prazo não inventam data | P1 | 1/1 | estável |
| 17 | bloco livre Foco profundo hoje das 09:00 às 11:00 sem tarefa vinculada | P0 | 1/1 | estável |
| 17 | bloco amanhã das 14:00 às 15:30 vinculado à tarefa existente Ajustar rotas REST | P0 | 1/1 | estável |
| 17 | bloco hoje das 16:00 às 17:00 para estudar Docker | P0 | 1/1 | estável |
| 17 | dentista terça às 10:00 vira lembrete em tasks e não bloco de tempo | P0 | 1/1 | estável |
| 17 | nenhum bloco tenta vincular o projeto raiz Cortex como task_title | P1 | 1/1 | estável |
| 17 | tarefa estudar Docker criada no projeto Cortex e vinculada ao bloco das 16h | P1 | 1/1 | estável |

## Limitações conhecidas — critérios originais preservados

Estes critérios são informativos, não reprovam a suíte e mantêm os requisitos originais visíveis.

| Caso | Critério original | Critério da execução final | Motivo da alteração | Resultado informativo |
|---|---|---|---|---:|

## Chamadas rejeitadas

Uma chamada é considerada rejeitada quando a execução de `capture_tasks` não retorna uma resposta estruturada para aquela rodada. Retentativas por JSON ilegível contam como requisições adicionais, mas uma rodada só conta como rejeitada se todas falharem.

| Caso | Rodadas chamadas | Rejeitadas | Taxa de rejeição | Requisições ao provedor |
|---|---:|---:|---:|---:|
| 15 | 1 | 0 | 0% | 1 |
| 16 | 1 | 0 | 0% | 1 |
| 17 | 1 | 0 | 0% | 1 |
| **Total** | **3** | **0** | **0.0%** | **3** |

## Tempo de resposta

| Caso | Rodada | Segundos | Resultado da chamada |
|---|---:|---:|---|
| 15 | 1 | 3.80 | ok |
| 16 | 1 | 2.71 | ok |
| 17 | 1 | 3.65 | ok |

## Respostas brutas dos casos com falha

Nenhum caso falhou.

## Resumo

- Critérios estáveis: 17/17
- Critérios que atendem ao limiar definido: 17/17
- Casos com ao menos um critério não estável: 0/3
- Limitações conhecidas totalmente atendidas: 0/0
