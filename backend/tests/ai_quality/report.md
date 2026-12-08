# Relatório da bateria de qualidade do organizador

- Gerado em: `2026-12-08T13:41:21-03:00`
- Data/hora congelada: `2026-12-03T10:00:00-03:00` (`America/Belem`)
- Rodadas por caso: 2 rodada(s) por caso (`AI_QUALITY_ROUNDS=2`).
- Chamadas realizadas exclusivamente à função `capture_tasks`; nenhum endpoint de gravação é chamado.
- A URL do gateway, cabeçalhos, credenciais e valores de configuração não são registrados.

## Painel de Qualidade

- **Nota geral:** **100.0%** (variação: +44.2 pp)
- **Critérios críticos (P0):** 100.0%
- **Critérios de qualidade (P1):** 0.0%
- **Taxa de rejeição:** 0.0% (4 requisições em 4 rodadas)
- **Latência:** média 3.60s · p95 4.38s

| Dimensão | Casos | Nota | Variação |
|---|---|---:|---:|
| Clareza GTD | 18, 19 | 100.0% | +100.0 pp |

## Resultado por critério

| Caso | Critério | Severidade | Resultado | Classificação |
|---|---|---:|---:|---|
| 18 | conta de luz ganha verbo de pagamento com data amanhã (04/12) | P0 | 2/2 | estável |
| 18 | ortopedista sem data ganha verbo de agendamento sem inventar fatos | P0 | 2/2 | estável |
| 18 | dentista terça às 15:00 permanece compromisso agendado e não vira agendar | P0 | 2/2 | estável |
| 18 | João sobre o contrato ganha verbo de contato sem marcar como vago | P0 | 2/2 | estável |
| 18 | consulta segunda às 09:00 não inventa médica e não vira agendar | P0 | 2/2 | estável |
| 19 | organização financeira vira projeto sem prazo, sem subtarefas e sem flag de vago | P0 | 2/2 | estável |
| 19 | Cortex vira projeto sem prazo, sem subtarefas e sem flag de vago | P0 | 2/2 | estável |
| 19 | Mãe marca needs_clarification sem inventar ação específica | P0 | 2/2 | estável |
| 19 | Férias marca needs_clarification sem inventar ação ou destino | P0 | 2/2 | estável |

## Limitações conhecidas — critérios originais preservados

Estes critérios são informativos, não reprovam a suíte e mantêm os requisitos originais visíveis.

| Caso | Critério original | Critério da execução final | Motivo da alteração | Resultado informativo |
|---|---|---|---|---:|

## Chamadas rejeitadas

Uma chamada é considerada rejeitada quando a execução de `capture_tasks` não retorna uma resposta estruturada para aquela rodada. Retentativas por JSON ilegível contam como requisições adicionais, mas uma rodada só conta como rejeitada se todas falharem.

| Caso | Rodadas chamadas | Rejeitadas | Taxa de rejeição | Requisições ao provedor |
|---|---:|---:|---:|---:|
| 18 | 2 | 0 | 0% | 2 |
| 19 | 2 | 0 | 0% | 2 |
| **Total** | **4** | **0** | **0.0%** | **4** |

## Tempo de resposta

| Caso | Rodada | Segundos | Resultado da chamada |
|---|---:|---:|---|
| 18 | 1 | 2.86 | ok |
| 18 | 2 | 3.13 | ok |
| 19 | 1 | 4.02 | ok |
| 19 | 2 | 4.38 | ok |

## Respostas brutas dos casos com falha

Nenhum caso falhou.

## Resumo

- Critérios estáveis: 9/9
- Critérios que atendem ao limiar definido: 9/9
- Casos com ao menos um critério não estável: 0/2
- Limitações conhecidas totalmente atendidas: 0/0
