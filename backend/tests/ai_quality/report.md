# Relatório da bateria de qualidade do organizador

- Gerado em: `2026-12-05T22:36:22-03:00`
- Data/hora congelada: `2026-12-03T10:00:00-03:00` (`America/Belem`)
- Rodadas por caso: 3 rodada(s) por caso (`AI_QUALITY_ROUNDS=3`).
- Chamadas realizadas exclusivamente à função `capture_tasks`; nenhum endpoint de gravação é chamado.
- A URL do gateway, cabeçalhos, credenciais e valores de configuração não são registrados.

## Painel de Qualidade

- **Nota geral:** **100.0%** (variação: +20.0 pp)
- **Critérios críticos (P0):** 100.0%
- **Critérios de qualidade (P1):** 100.0%
- **Taxa de rejeição:** 0.0% (3 requisições em 3 rodadas)
- **Latência:** média 2.72s · p95 3.17s

| Dimensão | Casos | Nota | Variação |
|---|---|---:|---:|
| Projetos e seções | 14 | 100.0% | +20.0 pp |

## Resultado por critério

| Caso | Critério | Severidade | Resultado | Classificação |
|---|---|---:|---:|---|
| 14 | cria projetos JavaScript, TypeScript e horta sem prazo e com cores hex distintas | P0 | 3/3 | estável |
| 14 | projeto JavaScript recebe cor amarela/dourada (#F7DF1E ou equivalente) | P1 | 3/3 | estável |
| 14 | projeto TypeScript (fora dos exemplos do prompt) recebe cor azul | P1 | 3/3 | estável |
| 14 | projeto horta orgânica recebe cor verde | P1 | 3/3 | estável |
| 14 | funções assíncronas vira tarefa do projeto JavaScript sem prazo e sem project_color | P0 | 3/3 | estável |
| 14 | descrição do projeto JavaScript não copia o comando do usuário | P1 | 3/3 | estável |

## Limitações conhecidas — critérios originais preservados

Estes critérios são informativos, não reprovam a suíte e mantêm os requisitos originais visíveis.

| Caso | Critério original | Critério da execução final | Motivo da alteração | Resultado informativo |
|---|---|---|---|---:|

## Chamadas rejeitadas

Uma chamada é considerada rejeitada quando a execução de `capture_tasks` não retorna uma resposta estruturada para aquela rodada. Retentativas por JSON ilegível contam como requisições adicionais, mas uma rodada só conta como rejeitada se todas falharem.

| Caso | Rodadas chamadas | Rejeitadas | Taxa de rejeição | Requisições ao provedor |
|---|---:|---:|---:|---:|
| 14 | 3 | 0 | 0% | 3 |
| **Total** | **3** | **0** | **0.0%** | **3** |

## Tempo de resposta

| Caso | Rodada | Segundos | Resultado da chamada |
|---|---:|---:|---|
| 14 | 1 | 3.17 | ok |
| 14 | 2 | 2.28 | ok |
| 14 | 3 | 2.70 | ok |

## Respostas brutas dos casos com falha

Nenhum caso falhou.

## Resumo

- Critérios estáveis: 6/6
- Critérios que atendem ao limiar definido: 6/6
- Casos com ao menos um critério não estável: 0/1
- Limitações conhecidas totalmente atendidas: 0/0
