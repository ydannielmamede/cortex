# Cortex

<p align="center">
  <strong>Ideias no lugar. Projetos em movimento. Um dia de cada vez.</strong><br>
  Seu espaço pessoal para transformar anotações soltas em lembretes, projetos e próximos passos.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Python-3.11%2B-3776AB?logo=python&logoColor=white" alt="Python 3.11 ou superior">
  <img src="https://img.shields.io/badge/FastAPI-API-009688?logo=fastapi&logoColor=white" alt="FastAPI">
  <img src="https://img.shields.io/badge/React-19%20%2B%20Vite-61DAFB?logo=react&logoColor=111827" alt="React 19 e Vite">
  <img src="https://img.shields.io/badge/SQLite-WAL-003B57?logo=sqlite&logoColor=white" alt="SQLite com WAL">
  <img src="https://img.shields.io/badge/Docker-ARM64-2496ED?logo=docker&logoColor=white" alt="Docker com suporte a ARM64">
  <img src="https://img.shields.io/badge/Acesso-privado%20com%20Tailscale-1F2937" alt="Acesso privado com Tailscale">
</p>

O **Cortex** é um app web de produtividade **pessoal, em português e auto-hospedado**. Use-o para capturar o que está na cabeça, organizar o que merece atenção e acompanhar o que está acontecendo hoje — sem misturar compromissos com projetos e sem entregar o controle dos seus dados a um serviço multiusuário.

<p align="center">
  <img src="docs/images/cortex-home.png" alt="Captura real da tela inicial do Cortex com rotina, lembretes, projetos e calendário" width="100%">
  <br>
  <sub>Captura real da aplicação em tema claro, preenchida com dados fictícios para demonstração.</sub>
</p>

**A ideia é simples:** escreva como você falaria, revise as sugestões e escolha o que salvar. A IA pode ajudar a interpretar o texto; regras de datas, recorrência e organização continuam sob controle do código — e nada é salvo sem sua confirmação.

<p align="center">
  <a href="#o-que-você-pode-fazer"><strong>Explorar recursos</strong></a>
  &nbsp;·&nbsp;
  <a href="#deploy-com-docker-e-raspberry-pi"><strong>Instalar com Docker</strong></a>
  &nbsp;·&nbsp;
  <a href="#desenvolvimento-local"><strong>Rodar localmente</strong></a>
</p>

## Para que serve

O Cortex ajuda a responder três perguntas sem espalhar o trabalho por várias ferramentas:

| Quando você precisa… | Use… | Exemplo |
| :--- | :--- | :--- |
| Lembrar de algo em um dia ou horário | **Lembretes** | Consulta, conta, ligação ou compromisso recorrente |
| Tirar um objetivo da cabeça e avançar nele | **Projetos e tarefas** | Um projeto com etapas, progresso e próximos passos |
| Decidir o que fazer agora | **Rotina, quadro e matriz** | Ver a agenda do dia, iniciar uma tarefa ou priorizar |

### O que você pode fazer

- **Capturar em linguagem natural:** descreva uma ideia ou várias de uma vez. Revise uma prévia editável antes de confirmar; se preferir, continue sem IA.
- **Separar o que é diferente:** lembretes têm data; projetos não têm prazo; tarefas pertencem a um projeto e podem ter prazo opcional.
- **Planejar e agir:** acompanhe lembretes no calendário, projetos na tela inicial e tarefas no Kanban, na Matriz de Eisenhower ou na rotina com blocos de tempo.
- **Manter o foco:** use busca e comandos rápidos, prioridades, recorrências, checklists e Pomodoro para encontrar e concluir o próximo passo.
- **Acessar do seu jeito:** use a interface responsiva, uma integração opcional com Telegram e, se quiser, hospede em um computador ou Raspberry Pi na sua rede privada.

### Como funciona

**Capture** uma frase → **revise** o que o Cortex entendeu → **confirme** o que quer guardar → **acompanhe** o dia e os projetos.

> **Você continua no controle.** A IA sugere; você revisa. As sugestões só viram dados depois da confirmação. O Cortex é para uso pessoal de um único usuário, não um serviço SaaS multiusuário. A configuração recomendada mantém o acesso privado — não exponha a aplicação diretamente à internet pública.

### Em uma frase

| Experiência | Tecnologia |
| :--- | :--- |
| Captura assistida, sempre revisável | Backend **FastAPI** com regras determinísticas para datas, recorrência, filtros e ordenação |
| Interface para o dia a dia | **React + Vite**, com suporte a telas pequenas e grandes |
| Dados sob seu controle | **SQLite em modo WAL**, migrações **Alembic** e backups consistentes |
| Hospedagem compacta | **Docker Compose** com um serviço; imagem compatível com **ARM64** e acesso privado via **Tailscale** |

## Sumário

- [Para que serve](#para-que-serve)
- [O que você pode fazer](#o-que-você-pode-fazer)
- [Como funciona](#como-funciona)
- [Filosofia do Sistema](#filosofia-do-sistema)
- [Tour detalhado pelas funcionalidades](#tour-detalhado-pelas-funcionalidades)
- [Arquitetura e Fluxo de Dados](#arquitetura-e-fluxo-de-dados)
- [Stack Tecnológica e Estrutura](#stack-tecnológica-e-estrutura)
- [Desenvolvimento Local](#desenvolvimento-local)
- [Deploy com Docker e Raspberry Pi](#deploy-com-docker-e-raspberry-pi)
- [Integrações pela Interface (IA e Bot do Telegram)](#integrações-pela-interface-ia-e-bot-do-telegram)
- [Bot do Telegram (Captura sem Navegador)](#bot-do-telegram-captura-sem-navegador)
- [Variáveis de Ambiente](#variáveis-de-ambiente)
- [Persistência, SQLite WAL e Backups](#persistência-sqlite-wal-e-backups)
- [Referência Rápida da API REST](#referência-rápida-da-api-rest)
- [Testes e Qualidade](#testes-e-qualidade)

---

## Filosofia do Sistema

1. **IA onde faz sentido, código determinístico onde importa**
   O modelo de linguagem interpreta texto livre e sugere dados estruturados. Todo cálculo de datas relativas, fuso horário, ordenação, filtros, recorrência, remanejamento de atrasos e resumos numéricos pertence exclusivamente ao código Python — nunca ao modelo.
2. **Revisão humana antes de persistir**
   Nenhuma sugestão da IA altera o banco de dados diretamente. A captura gera uma prévia editável em memória; tarefas, categorias, projetos e seções só existem após sua confirmação explícita.
3. **Zero fricção operacional e privacidade real**
   Um único usuário, um único contêiner Docker em produção, banco local SQLite resiliente com backup atômico nativo e acesso privado em rede Tailscale — sem expor portas na internet pública e sem vazar chaves de IA para o navegador.

---

## Tour detalhado pelas funcionalidades

### 1. Tela Inicial: Foco Imediato do Dia
O Cortex separa **Lembretes**, **Projetos** e **Tarefas**:

| Tipo | O que é | Data/hora | Onde aparece |
| :--- | :--- | :--- | :--- |
| **Lembrete** | Compromisso, conta, ligação ou aviso avulso (fora de projeto) | **Obrigatória** (hora opcional, aceita repetição) | Início (*Lembretes de hoje*) e Calendário |
| **Projeto** | Contêiner de trabalho, sem prazo, com seções opcionais | Nunca tem | Início (carrossel) e aba Projetos |
| **Tarefa** | Etapa de trabalho que **sempre pertence a um projeto** | **Opcional** | Dentro do projeto; vai ao Quadro quando você clica em **Iniciar** |

A página inicial empilha, em um único fluxo visual centralizado (até `1200 px`), tudo o que importa ao abrir o dia:

- **Lembretes de hoje e atrasados**: destaca em vermelho lembretes vencidos, tem o botão **+ Novo lembrete**, o check rápido para concluir e a ação **N atrasados · Remarcar**, que reagenda cada item preservando seu horário original (para **hoje**, se a hora ainda não passou, ou para **amanhã**, caso já tenha passado). Ocorrências recorrentes não concluídas deixam de aparecer como atrasadas após o dia delas e não são concluídas automaticamente.
- **Busca Global e Paleta de Comandos (`Ctrl+K`)**: pressione `Ctrl+K` (`⌘K` no macOS) ou clique em **Buscar** no cabeçalho em qualquer tela para pesquisar instantaneamente tarefas, lembretes, projetos e tópicos (ignorando acentos), navegar com `↑`/`↓`/`Enter`, acionar comandos rápidos (*Ir para Captura*, *Quadro*, *Matriz*, *Dia*, *Projetos*, *Resumo*, *Novo lembrete*, *Abrir Pomodoro*) ou clicar direto em **Focar** em qualquer item encontrado. Na captura, use `Ctrl+Enter` para organizar o texto com IA.
- **Carrossel de Projetos Ativos**: exibe cartões com encaixe horizontal (*scroll snap*), usa a cor própria de cada projeto e oferece o atalho **+ Adicionar primeira tarefa** em projetos novos. Mostra três cartões inteiros e parte do próximo no desktop, com suporte a arraste por mouse ou toque no celular. Projetos concluídos ou arquivados saem automaticamente do carrossel.
- **Calendário de Lembretes**: calendário mensal/semanal/diário construído com `date-fns`, com o dia atual destacado como **Hoje**. Mostra apenas lembretes (tarefas de projeto não aparecem). Arraste um lembrete para outro dia para remarcá-lo. No celular, o mês é compacto (bolinhas coloridas + lista do dia selecionado) e a semana vira uma lista vertical.

### 2. Captura Inteligente por IA com Confirmação Parcial
Escreva de uma só vez frases naturais de até **4.000 caracteres** — desde um lembrete simples até uma lista de entregas da semana ou um novo objetivo amplo:

- **Interpretação rica**: identifica título, descrição, prioridade, estimativa em minutos, status no Kanban (`A fazer` ou `Em andamento` quando você indica que já começou), quadrante de Eisenhower (`Q1`–`Q4` ou Caixa de entrada por padrão, inclusive antecedência de promoção `Q2 → Q1`), checklist de subtarefas, regras de repetição e expressões de tempo validadas pelo backend no seu fuso horário.
- **Blocos de tempo (`Time Blocking`) na captura**: frases com reserva explícita de faixa horária ou sessão de foco (como *"bloquear das 9h às 11h para foco profundo"* ou *"reservar amanhã de 14h às 15h30 para Ajustar rotas REST"*) geram sugestões editáveis de **blocos de tempo** na prévia — tanto livres quanto vinculados a tarefas novas ou já existentes — sem misturar com lembretes pontuais e sem alterar o prazo (`due_at`) das tarefas. Todo cálculo de data, início, fim e duração mínima (10 min) é determinístico no backend.
- **Lembrete × Tarefa × Projeto**: a IA classifica cada item (`item_type`). *"Dentista terça às 14h"* e *"pagar a luz dia 10"* viram **Lembretes** (com data); *"escrever o capítulo 2 do TCC"* vira **Tarefa** do projeto TCC (sem data); *"avançar no TCC"* vira **Projeto**. Um pedido de lembrete sem dia (*"me lembra de ligar pro contador"*) é agendado para hoje. O backend ainda corrige incoerências (por exemplo, um "projeto" com data vira lembrete, e uma tarefa sem projeto ganha um projeto sugerido na prévia).
- **Categorias do zero**: não existem categorias pré-cadastradas. Categorias são opcionais e servem somente para lembretes; podem ser criadas no editor do lembrete ou sugeridas pela IA, e só passam a existir após confirmação. Projetos e tarefas de projeto não têm categoria. A cor visual de um projeto é independente e pode ser alterada ao criar ou editar o projeto.
- **Projetos sem invenção de escopo**: entradas amplas como *"Trabalhar no projeto X"* são apresentadas como **Projeto principal (sem prazo)** sem inventar subtarefas artificiais; se você descrever seções e tarefas explicitamente, elas aparecem na prévia aguardando sua revisão.
- **Revisão individual ou em lote**: uma sugestão única abre direto no editor de tarefa; várias sugestões abrem uma lista revisável até clicar em **Salvar N tarefas**.
- **Tolerância a falhas**: cancelar a chamada de IA ou fechar o painel preserva o texto digitado. Em criações em lote, se algum item falhar na validação, os itens válidos são salvos e removidos da prévia enquanto apenas os pendentes permanecem com o respectivo erro para ajuste e nova tentativa.

### 3. Quadro Kanban, Matriz de Eisenhower e Time Blocking (Agenda do Dia)
<p align="center">
  <img src="docs/images/cortex-board.png" alt="Captura real do quadro Kanban com tarefas fictícias em A fazer, Em andamento e Concluído" width="100%">
  <br>
  <sub>Quadro Kanban real com tarefas e projetos fictícios de demonstração.</sub>
</p>

- **Três visões no Quadro (`Kanban | Matriz | Dia`)**: alterne na barra superior entre o **Kanban** (por status, com aviso suave de WIP quando *Em andamento* ultrapassa 3 itens), a **Matriz de Eisenhower** (grade 2×2 com **Q1 · Fazer agora**, **Q2 · Agendar**, **Q3 · Delegar ou resolver rápido** e **Q4 · Eliminar / Adiar**) e o **Dia** (**Time Blocking**). Ao clicar na aba **Quadro**, o filtro abre em **Apenas lembretes** (podendo alternar para **Todos** ou um projeto específico).
- **Rotina e Time Blocking (`/rotina` + `/api/v1/routine` + `/api/v1/time-blocks`)**: aba dedicada na barra principal (**Início · Rotina · Quadro · Projetos · Resumo**) + cartão **"Agora na rotina"** na tela inicial com a atividade atual, progresso do dia e próximos horários. A barra de **projetos** no topo de `/rotina` filtra tanto a **Lista** quanto a **Fila de foco** na **Grade**. Na visão **Lista** (blocos e marcos pontuais agrupados por *Manhã · Tarde · Noite*, com destaque do *Agora*, check de conclusão e ocultação rápida de itens já passados), blocos vinculados a um projeto/seção expandem uma **checklist inline** para concluir tarefas, iniciar Pomodoro numa tarefa específica ou adicionar novas tarefas direto no projeto/seção sem sair da rotina. Um único menu no nome do projeto reúne a abertura do projeto, todas as tarefas no Kanban e o filtro por seção, sem botões separados para cada destino. Na visão **Grade** (`06:00`–`24:00`, mínimo de 10 min, auto-scroll para o horário atual e arrastar-e-soltar), os blocos e a Fila de foco exibem o projeto/seção vinculado, e o editor de **Novo/Editar bloco** permite vincular projetos/seções também em blocos avulsos do dia. Configure sua **Rotina semanal** (botão **Rotina**) com blocos recorrentes por dia da semana, cores, projetos/seções e orientações por dia (ex.: domingo livre), aplicados automaticamente para os próximos 14 dias sem recriar blocos apagados em um dia específico. Excluir um bloco remove apenas a reserva de horário, preservando a tarefa vinculada.
- **Caixa de entrada antes da priorização**: toda tarefa ou lembrete novo entra automaticamente na **Caixa de entrada** (`eisenhower_quadrant = null`), exceto quando você escolhe um quadrante no editor ou orienta explicitamente a IA na captura (por exemplo, *"consertar minha bicicleta urgentemente"* vai para **Q1**). Na visão **Matriz**, você pode filtrar por **Tipo** (**Tudo**, **Tarefas** ou **Lembretes**) e por **Projeto**, e arrastar cards da Caixa de entrada para qualquer quadrante (ou de volta para retriar).
- **Promoção inteligente Q2 → Q1**: tarefas e lembretes únicos em **Q2** com prazo sobem automaticamente para **Q1** (e prioridade **Alta**) conforme a antecedência configurada no editor (padrão **1 dia antes**, com opções de *No dia* até *30 dias antes* ou *Apenas manualmente*; devolver manualmente para Q2 fixa o modo manual para evitar loop). **Lembretes recorrentes e tarefas marcadas como rotina ficam fora da matriz**: eles pertencem à agenda semanal, aos lembretes do dia e aos blocos de rotina, não exigindo classificação como urgente/importante.
- **Kanban focado no que está em andamento**: no modo Kanban, o Quadro mostra **tarefas de projeto e lembretes avulsos** com o filtro **Foco** (Em andamento, Q1 e prazos de hoje/atrasados), **Semana** ou **Tudo**. Lembretes recorrentes ficam fora do Kanban para não reaparecerem como atrasos; suas ocorrências são acompanhadas na rotina e no calendário. Tarefas de projeto sem prazo ficam dentro do projeto até você iniciá-las ou classificá-las como **Q1**. Escolher um projeto no filtro mostra todas as tarefas daquele projeto, agrupadas por status.
- **Visualizações sob medida**: inicia no Kanban em **Foco** (mostrando tarefas **Em andamento**, **Q1** mesmo sem prazo e prazos de hoje/atrasados), com seletor **Mostrar** para alternar entre **Foco**, **Semana** e **Tudo**, contador de itens na Caixa de entrada no botão **Matriz**, e filtro dedicado por **Projeto**.
- **Arrastar e soltar fluido**: mova cartões entre **A fazer**, **Em andamento** e **Concluído** com `@dnd-kit` sem precisar abrir o editor.
- **Ordenação persistente**: no modo **Ordenar: Manual**, solte o cartão no ponto desejado para manter essa posição após recarregar e em outros dispositivos. Também é possível ordenar temporariamente por **Prazo** ou **Prioridade**; nesses modos, reordenar dentro da coluna fica desativado. No celular, o arrasto começa após um toque longo de aproximadamente 250 ms.
- **Coluna "Concluído" limpa + Histórico pesquisável**: exibe apenas o que foi entregue hoje para manter o quadro leve; entregas passadas (incluindo conclusões sem data registrada) ficam acessíveis em **+N anteriores**, com busca textual e filtro por projeto agrupados por período e dia. Concluir ou reabrir exibe um aviso com **Desfazer** por 5 segundos.
- **Remanejamento diário inteligente**: tarefas não concluídas de **prioridade alta** cujo horário de prazo venceu são remanejadas automaticamente para o dia seguinte (preservando o horário) a cada dia até serem concluídas. Prioridades **média** e **baixa** permanecem sinalizadas como atrasadas. Qualquer edição manual de prazo limpa o marcador de remanejamento automático.

### 4. Gestão de Projetos e Seções
- **Grade ordenada por urgência**: cartões compactos exibem a cor própria do projeto, anel visual de progresso, contagem de atrasos (apenas quando `> 0`) e a próxima ação (**Próxima: título · dia**, destacada em vermelho se atrasada). A ordenação prioriza projetos com atrasos, depois o prazo mais próximo, projetos sem tarefas e, por fim, projetos concluídos.
- **Seções leves (diretórios)**: dentro de `/projetos/:id`, organize tarefas soltas ou agrupadas em seções opcionais. Seções servem apenas para organização visual — sem status, prazo, prioridade ou subníveis desnecessários — e mover tarefas entre elas preserva integralmente seus dados.
- **Ciclo de vida automático**: concluir todas as tarefas vinculadas marca o projeto como **Concluído** automaticamente; reabrir uma tarefa ou adicionar uma nova pendente reabre o projeto na hora.
- **Arquivamento e exclusão segura**: **Arquivar** retira o projeto da lista ativa e do carrossel mantendo-o restaurável na visão **Arquivados**. **Excluir** remove o projeto e suas seções, mas preserva todas as tarefas vinculadas como tarefas independentes.
- **Templates reutilizáveis de projetos**: pelo botão **Templates** na aba Projetos (ou **Salvar como template** no menu `⋯` de qualquer projeto existente), salve estruturas com seções, tarefas, estimativas e subtarefas para instanciar novos projetos limpos (`A fazer`, sem prazos antigos) em 1 clique.

### 5. Recorrência Independente e Idempotente
- Suporte a repetições **diárias**, em **dias úteis**, em **dias específicos da semana**, **semanais**, **mensais** ou a cada **N dias**.
- Janela de geração automática de **60 dias** em segundo plano, protegida no banco pela restrição única `(rule_id, occurrence_date)` contra duplicatas.
- **Edição cirúrgica**: alterar uma ocorrência específica não afeta a regra-mãe; editar a regra preserva todas as ocorrências já concluídas e substitui apenas as futuras pendentes.

### 6. Interface Responsiva e Editor Unificado
- **Layout adaptativo**: 3 colunas no quadro e na grade de projetos em telas largas, 2 em telas intermediárias e 1 em celulares; metadados da seção Hoje se reorganizam automaticamente abaixo de `640 px`.
- **Editor contextual**: clicar em qualquer tarefa abre um **painel lateral** no computador ou uma **folha inferior (*bottom sheet*)** no celular, com botão de ação dinâmica (**Iniciar** → **Concluir** → **Reabrir**) e atalho **Focar** para abrir o Pomodoro já vinculado à tarefa.
- **Tema automático**: alterna entre modo claro e escuro seguindo a preferência do sistema operacional ou navegador.

### 7. Pomodoro Integrado (Foco e Pausas)
- **Persistido no servidor**: a sessão ativa (foco, pausa curta ou pausa longa) fica salva no SQLite com timestamp de início e tempo acumulado, sobrevivendo a recarregamentos da página e mantendo o relógio sincronizado entre dispositivos.
- **Mini-timer global e título da aba**: o botão **Foco** no cabeçalho exibe a contagem regressiva em tempo real em qualquer tela do Cortex e atualiza o título da aba do navegador.
- **Vínculo com tarefas, projetos e blocos de tempo**: ao iniciar um ciclo de foco, escolha uma **tarefa**, um **projeto**, um **bloco de tempo de hoje** ou **foco livre** — ou clique em **Focar** direto nos cards do Quadro, Matriz, Lembretes de hoje, Projetos e Agenda do Dia. Um bloco de tempo de 14h às 16h (2h) no padrão 25/5 é automaticamente dividido em **4 ciclos**, acompanhando o progresso (`X/4 ciclos`). O tempo dedicado a cada projeto na semana e a quantidade de ciclos que cada tarefa levou aparecem nos cards, no editor e na seção **Tempo focado na semana** do **Resumo**, ajudando a calibrar estimativas futuras.
- **Alertas no navegador, meta diária e perfis configuráveis**: aviso sonoro leve via *Web Audio API*, notificação opcional do navegador, perfis prontos (`25/5`, `50/10`, `15/3`), durações personalizáveis, **meta diária opcional de ciclos** com barra de progresso, cor distinta por fase (índigo no foco, verde nas pausas), confirmação antes de descartar um ciclo e atalho `Espaço` no computador para pausar/retomar.
- **Calibração de estimativas, Heatmap de consistência (90 dias) e Ritual de fechamento do dia**: no **Resumo**, o Cortex compara o tempo estimado com o tempo real focado no Pomodoro (a partir de 2 tarefas com estimativa) para calcular um fator determinístico (`real / estimado`) e sugerir em 1 clique durações mais realistas no editor de tarefas; exibe um mapa de calor dos últimos 90 dias estilo GitHub combinando entregas concluídas, minutos focados e maior sequência ativa; e oferece o botão **Fechar o dia** (também acessível no `Ctrl+K`), um fluxo guiado em 3 passos para encerrar pendências de hoje, esvaziar a Caixa de entrada da Matriz e criar blocos de tempo sugeridos para amanhã sem conflitos.

---

## Arquitetura e Fluxo de Dados

### Visão Geral de Produção

```mermaid
flowchart LR
    User["Usuário (Desktop / Mobile)"] -->|"Rede privada Tailscale"| App["Contêiner Único: Cortex (FastAPI + Uvicorn)"]
    App -->|"Arquivos estáticos compilados"| SPA["Frontend React (frontend/dist)"]
    App -->|"Rotas REST (/api/v1/*)"| Services["Serviços Determinísticos (Python)"]
    Services -->|"SQLAlchemy 2.x + WAL"| DB[("SQLite (/data/cortex.db)")]
    Services -->|"sqlite3.backup()"| Backups[("Backups (/backups)")]
    Services -->|"HTTPS / API OpenAI-compatível"| LLM["Provedor de IA (ex.: 9router)"]
```

### Fluxo Seguro da Captura por IA

```mermaid
sequenceDiagram
    participant U as Usuário (React)
    participant API as FastAPI (/api/v1/capture)
    participant AI as Provedor LLM
    participant S as Regras Determinísticas
    participant DB as SQLite

    U->>API: POST /preview (texto <= 4.000 caracteres)
    API->>AI: Prompt curto + baixa temperatura (timeout explícito)
    AI-->>API: Objeto JSON {"tasks": [...]}
    API->>S: Limpa cercas Markdown, valida Pydantic e calcula datas no fuso local
    S-->>U: Prévia estruturada em memória (nada salvo no banco)
    U->>U: Revisa, edita campos, cores, seções ou descarta
    U->>API: POST /confirm (itens aprovados)
    API->>DB: Persiste tarefas, projetos, diretórios e recorrências
    DB-->>U: Resultado individual por item (index, saved, error)
```

---

## Stack Tecnológica e Estrutura

| Camada | Tecnologias | Papel no Cortex |
| :--- | :--- | :--- |
| **Backend** | Python 3.11+, FastAPI, Uvicorn, Pydantic v2 | API REST `/api/v1`, autenticação, rotina em background e entrega do build estático em produção |
| **Persistência** | SQLite (WAL + `busy_timeout=5000`), SQLAlchemy 2.x, Alembic | Armazenamento relacional local resiliente e migrações versionadas de schema |
| **Segurança** | Argon2 (`argon2-cffi`), `SessionMiddleware`, Bearer Auth | Senha em hash Argon2, sessão web via cookie `HttpOnly` (`SameSite=Lax`) e suporte a token Bearer |
| **Frontend** | React 19, Vite 6, `@dnd-kit`, `date-fns`, `motion`, `lucide-react` | SPA responsiva com arrastar-e-soltar no quadro/calendário, animações fluidas e CSS simples |
| **Infra & Rede** | Docker Multi-stage (`node:22` → `python:3.13-slim`), Compose, Tailscale | Imagem final enxuta compatível com `linux/arm64` e acesso privado sem exposição pública |

```text
cortex/
├── backend/
│   ├── app/
│   │   ├── api/v1/          # Endpoints REST (auth, tasks, projects, capture, recurrence, categories)
│   │   ├── core/            # Configurações (.env via Pydantic Settings) e segurança Argon2
│   │   ├── db/              # Sessão SQLAlchemy e pragmas do SQLite (WAL, busy_timeout)
│   │   ├── models/          # Modelos ORM (Task, Category, ProjectDirectory, RecurrenceRule, TaskOccurrence)
│   │   ├── schemas/         # Contratos de entrada e saída validados com Pydantic
│   │   ├── services/        # Regras determinísticas (IA, datas, projetos, recorrência, remanejamento)
│   │   └── main.py          # Inicialização FastAPI, rotina de manutenção em background e fallback SPA
│   └── tests/               # Suíte unitária/integração isolada + avaliação real da IA (ai_quality)
├── frontend/
│   ├── src/                 # Componentes React, TaskEditor, filtros do quadro, calendário e estilos
│   └── vite.config.js       # Servidor de desenvolvimento com proxy /api -> 127.0.0.1:8000
├── migrations/              # Histórico de evolução do banco gerenciado pelo Alembic
├── scripts/
│   ├── backup_database.py   # Backup consistente a quente via API nativa sqlite3.Connection.backup()
│   ├── clear_data.py        # Limpeza em lote de lembretes, tarefas e blocos com backup automático
│   └── seed_routine.py      # Carga idempotente da rotina semanal pessoal e marcos recorrentes
├── Dockerfile               # Build multi-stage (Node compila o frontend; Python executa a aplicação)
├── docker-compose.yml       # Orquestração de serviço único com volumes persistentes (/data e /backups)
└── docker-entrypoint.py     # Aplica migrações Alembic automaticamente e inicia 1 worker Uvicorn
```

---

## Desenvolvimento Local

### 1. Preparar o ambiente Python e configurar variáveis

```bash
python -m venv .venv
source .venv/bin/activate
pip install -e .
mkdir -p data
cp .env.example .env
python -c "from argon2 import PasswordHasher; print(PasswordHasher().hash('troque-a-senha'))"
```

**O que esse bloco faz:**
- Cria e ativa um ambiente virtual isolado em `.venv`, instalando o pacote `cortex` e suas dependências em modo editável (`pip install -e .`).
- Cria a pasta local `data/` (onde o SQLite guardará `cortex.db` e seus arquivos auxiliares WAL/SHM) e copia o modelo `.env.example` para o seu `.env` local (ignorado pelo Git).
- Gera o hash Argon2 da sua senha de acesso. Copie o resultado gerado para `AUTH_PASSWORD_HASH` dentro do `.env` **sempre entre aspas simples** (`'...'`), pois o caractere `$` presente no hash seria interpretado como variável pelo Docker Compose se estivesse sem aspas ou com aspas duplas.

### 2. Aplicar migrações e iniciar a API

```bash
alembic upgrade head
uvicorn backend.app.main:app --reload --port 8000
```

**O que esse bloco faz:**
- `alembic upgrade head` cria ou atualiza todas as tabelas do SQLite até a revisão mais recente das migrações.
- As migrações `20261205_10` e `20261205_11` adicionam cores próprias aos projetos e removem vínculos de categoria de projetos e tarefas de projeto. As migrações `20261207_12` e `20261207_13` adicionam `eisenhower_quadrant` (`NULL` = **Caixa de entrada**), `q2_promote_days_before` e `auto_promoted_at` na tabela `tasks`. Categorias, tarefas e lembretes existentes são preservados; faça um backup antes de atualizar um banco com dados importantes.
- `uvicorn ... --reload` sobe o servidor FastAPI na porta `8000` recarregando automaticamente ao salvar alterações no Python e inicia a rotina de manutenção de prazos e ocorrências. O banco começa **sem categorias**: crie as suas no editor de lembretes, pela API ou deixe a IA sugeri-las.

### 3. Iniciar o frontend em modo de desenvolvimento

Em outro terminal:

```bash
cd frontend
npm ci
npm run dev
```

**O que esse bloco faz:**
- Instala as versões exatas registradas em `package-lock.json` e inicia o servidor de desenvolvimento na porta `5173`.
- O Vite encaminha automaticamente qualquer chamada `/api` para `http://127.0.0.1:8000`, permitindo usar cookies `HttpOnly` normalmente em desenvolvimento sem precisar configurar CORS.
- Para testar o pacote estático de produção localmente, execute `npm run build` dentro de `frontend/`; o FastAPI passará a servir `frontend/dist/index.html` diretamente na porta `8000` para qualquer rota fora de `/api`.

---

## Deploy com Docker e Raspberry Pi

Em produção (x86_64 ou ARM64, como Raspberry Pi), todo o sistema roda em **um único contêiner**:

1. **Estágio 1 (`frontend-builder`)**: usa `node:22-bookworm-slim` apenas para instalar dependências e compilar o React em `frontend/dist`.
2. **Estágio 2 (`runtime`)**: usa `python:3.13-slim` (sem manter o Node na imagem final), copia o backend, as migrações e o `frontend/dist`, executa `alembic upgrade head` na subida via `docker-entrypoint.py` e inicia **um único worker Uvicorn** com checagem periódica de saúde (`/api/v1/health`).

### Subindo o serviço com Docker Compose

```bash
cp .env.example .env
# Edite o .env com AUTH_PASSWORD_HASH (entre aspas simples), APP_PORT e variáveis de IA.

docker compose config
docker compose up --build -d
```

**O que cada comando faz:**
- `docker compose config`: valida a sintaxe do `docker-compose.yml` e confirma se a interpolação do `.env` preservou sua configuração corretamente (verifique com cuidado sem expor seus segredos em logs compartilhados).
- `docker compose up --build -d`: constrói a imagem multi-stage, cria os volumes nomeados `cortex_data` (`/data`) e `cortex_backups` (`/backups`) e inicia o serviço em segundo plano com reinício automático (`unless-stopped`).

Se a porta `8000` já estiver ocupada no host, suba em outra porta sobrescrevendo `APP_PORT`:

```bash
APP_PORT=8001 docker compose up -d
```

> **Dica para Raspberry Pi com pouca memória RAM:** se a etapa de build do Vite consumir muita memória no próprio Pi, construa a imagem em outro computador usando `docker buildx build --platform linux/arm64 -t cortex:latest .` e transfira a imagem pronta para o Pi.

### Acesso Privado via Tailscale e HTTPS

- Acesse a aplicação diretamente pelo IP Tailscale do seu servidor/Pi (ex.: `http://100.x.y.z:8000`). **Não abra a porta no roteador nem no firewall público.**
- Se utilizar **Tailscale Serve** para terminação HTTPS na sua tailnet, encaminhe o tráfego para a porta do contêiner e ajuste no `.env`:
  - `COOKIE_SECURE=true` (garante que o cookie de sessão só trafegue sob HTTPS).
  - `FORWARDED_ALLOW_IPS` com o IP/rede do proxy confiável para que o Uvicorn reconheça os cabeçalhos encaminhados com segurança.

---

## Integrações pela Interface (IA e Bot do Telegram)

Você pode conectar e alternar **ChatGPT (OpenAI)**, **Claude (Anthropic)**, **Gemini (Google AI)**, **provedores personalizados compatíveis com OpenAI** (9router, Ollama, OpenRouter) e o **Bot do Telegram** diretamente pelo botão ao lado de **Organizar com IA** na tela inicial, que abre uma modal estilo tela de conexão com os ícones de cada provedor — sem precisar editar o `.env`.

### Camadas de segurança aplicadas
- **Cofre criptografado no SQLite (`AES-256-GCM`)**: todas as chaves e tokens salvos pela interface são cifrados com `AES-256-GCM` (nonce aleatório por registro + AAD vinculado ao provedor). Um backup do arquivo `cortex.db` sozinho não expõe as credenciais em texto puro.
- **Chave mestre isolada (`CORTEX_MASTER_KEY`)**: opcional no `.env` (recomendada em produção). Se não definida, o cofre deriva a chave automaticamente da configuração atual e exibe um aviso na interface recomendando definir `CORTEX_MASTER_KEY` para não perder as credenciais ao trocar a senha principal.
- **Segredos somente escrita (*write-only*)**: nenhuma chave ou token volta em texto puro pela API ou para o navegador; a tela exibe apenas os últimos 4 caracteres (`••••4f2a`).
- **Confirmação de senha (*step-up auth*)**: salvar, ativar ou remover credenciais pela interface exige confirmar sua senha atual do Cortex (com limite de tentativas).
- **Proteção anti-SSRF**: OpenAI, Anthropic e Gemini usam endpoints oficiais fixos no backend (no Gemini, a chave vai no header `x-goog-api-key`, nunca na URL). No modo Personalizado, URLs com esquemas inválidos, credenciais embutidas ou endereços de metadados de nuvem (`169.254.169.254`) são bloqueados.
- **Hot-reload e precedência**: alterar ou ativar/desativar o Bot do Telegram recarrega o *long polling* imediatamente sem reiniciar o contêiner. Configurações salvas pela interface têm prioridade; se removidas, o Cortex volta automaticamente ao fallback do `.env`.

---

## Bot do Telegram (Captura sem Navegador)

O Cortex inclui um bot opcional do **Telegram** integrado ao próprio backend FastAPI, rodando no mesmo contêiner em modo **long polling** (`getUpdates`). Isso significa que o servidor do Cortex **busca** as mensagens no Telegram por conexão de saída — **nenhuma porta pública precisa ser aberta**, preservando o isolamento no Tailscale.

### Como funciona
- Envie qualquer texto livre para o bot (até **4.000 caracteres**).
- O bot passa o texto pelo mesmo motor de captura com IA da interface web e responde com uma **prévia estruturada** e botões **✅ Confirmar** e **❌ Cancelar**.
- Nada é salvo no banco de dados até você clicar em **Confirmar** (prévias expiram automaticamente após 15 minutos).
- Se a IA estiver indisponível ou você preferir criar sem IA, use `/lembrete <título>` para gerar uma prévia manual de lembrete para hoje.
- Comandos disponíveis: `/start`, `/ajuda`, `/lembrete <título>` e `/cancelar`.

### Passo a passo para ativar

1. **Crie o bot no Telegram**:
   - Abra uma conversa com `@BotFather`, envie `/newbot`, escolha um nome e um `@username` terminado em `bot`.
   - Copie o **token** gerado pelo `@BotFather`.
2. **Descubra o seu ID numérico do Telegram**:
   - Envie `/start` para o `@userinfobot` (ou `@RawDataBot`) e copie o campo `Id` (número inteiro, ex.: `123456789`).
3. **Configure no `.env` local** (nunca envie para o Git):

```env
TELEGRAM_BOT_TOKEN=seu-token-do-botfather
TELEGRAM_ALLOWED_USER_IDS=123456789
```

4. **Valide sua configuração (opcional, sem expor o token)**:
   - `.venv/bin/python scripts/check_telegram_bot.py` (confirma se o token autentica no Telegram e quantos IDs estão autorizados).
5. **Reinicie o Cortex**:
   - Em Docker: `docker compose up -d` (ou `docker compose restart app`).
   - Localmente: reinicie o `uvicorn`.

> **Segurança (fail-closed):** o bot só é ativado quando **ambas** as variáveis (`TELEGRAM_BOT_TOKEN` e `TELEGRAM_ALLOWED_USER_IDS`) estão preenchidas. Mensagens e cliques vindos de qualquer outro `user_id` são ignorados automaticamente.

---

## Variáveis de Ambiente

Todas as configurações são lidas pelo backend a partir do arquivo `.env` na raiz do projeto (veja `.env.example`):

| Variável | Padrão | Descrição |
| :--- | :--- | :--- |
| `AUTH_PASSWORD_HASH` | *(obrigatório)* | Hash Argon2 da senha única de acesso. **Deve ficar entre aspas simples** no `.env` por conter `$`. |
| `CORTEX_MASTER_KEY` | `""` | *(Opcional, recomendado)* Chave mestre dedicada para criptografar (`AES-256-GCM`) as chaves de IA e o token do Telegram salvos pela modal de conexões da interface. Gere com `python -c "import secrets; print(secrets.token_urlsafe(32))"`. |
| `APP_PORT` | `8000` | Porta exposta na máquina host pelo Docker Compose (`${APP_PORT}:8000`). |
| `DATABASE_URL` | `sqlite:///./data/cortex.db` | Caminho do banco SQLite local (no Docker Compose é sobrescrito automaticamente para `sqlite:////data/cortex.db`). |
| `TZ` | `America/Belem` | Fuso horário usado em todos os cálculos determinísticos de hoje, prazos, recorrências e remanejamentos. |
| `COOKIE_SECURE` | `false` | Define a flag `Secure` no cookie de sessão `HttpOnly`. Mude para `true` ao servir via HTTPS (ex.: Tailscale Serve). |
| `FORWARDED_ALLOW_IPS` | `127.0.0.1` | IPs de proxies confiáveis aceitos pelo Uvicorn (`--forwarded-allow-ips`) para leitura de cabeçalhos HTTPS. |
| `AI_BASE_URL` | `""` | URL base compatível com a API da OpenAI (ex.: instância `9router` terminando em `/v1`). Lida exclusivamente pelo backend. |
| `AI_API_KEY` | `""` | Chave de autenticação do provedor de IA. Nunca é exposta ou compilada no frontend. |
| `AI_MODEL` | `gpt-oss-120b` | Identificador do modelo utilizado na organização da captura de tarefas. |
| `AI_TIMEOUT_SECONDS` | `60` | Tempo limite máximo (em segundos) por chamada ao provedor de IA antes de abortar com mensagem clara. |
| `TELEGRAM_BOT_TOKEN` | `""` | Token do bot criado no `@BotFather`. Se vazio, o bot permanece desativado. |
| `TELEGRAM_ALLOWED_USER_IDS` | `""` | Lista de IDs numéricos do Telegram autorizados (separados por vírgula). Obrigatório para ativar o bot. |
| `TELEGRAM_POLL_TIMEOUT_SECONDS` | `25` | Tempo de espera (em segundos) de cada ciclo de *long polling* (`getUpdates`) na Bot API do Telegram. |
| `TELEGRAM_PREVIEW_TTL_SECONDS` | `900` | Tempo de validade (em segundos) de uma prévia pendente aguardando clique em **Confirmar** ou **Cancelar**. |

---

## Persistência, SQLite WAL e Backups

O Cortex configura o SQLite com `journal_mode=WAL` (*Write-Ahead Logging*) e `busy_timeout=5000` ms. Durante a execução, o SQLite mantém arquivos auxiliares (`cortex.db-wal` e `cortex.db-shm`) na mesma pasta do banco — por isso os volumes sempre montam o diretório inteiro (`/data`), nunca o arquivo `.db` isolado.

> **Importante:** nunca copie o arquivo `.db` ativo usando `cp`, pois isso pode capturar um estado inconsistente sem as páginas pendentes do arquivo `-wal`.

### Gerar backup consistente a quente (Docker)

```bash
docker compose exec app python scripts/backup_database.py
```

**O que esse comando faz:**
- Executa `scripts/backup_database.py` dentro do contêiner usando a API transacional nativa `sqlite3.Connection.backup()`, criando uma cópia íntegra com carimbo de data e hora (`/backups/cortex-YYYY-MM-DD-HHMMSS.db` no volume `cortex_backups`) mesmo com o aplicativo em pleno uso.

### Gerar backup consistente em instalação local (sem Docker)

```bash
.venv/bin/python -c "import sqlite3; src=sqlite3.connect('data/cortex.db'); dst=sqlite3.connect('data/backup-cortex.db'); src.backup(dst); dst.close(); src.close()"
```

### Como restaurar um backup

1. Pare a aplicação (`docker compose stop app` ou encerre o processo `uvicorn` local) para garantir que nenhuma conexão mantenha arquivos `-wal`/`-shm` abertos.
2. Remova ou mova os arquivos atuais `cortex.db`, `cortex.db-wal` e `cortex.db-shm` da pasta de dados e copie o arquivo `.db` de backup para `cortex.db`.
3. Suba novamente a aplicação (`docker compose start app` ou inicie o `uvicorn`).

### Limpar lembretes, tarefas e blocos de tempo em lote

Quando quiser zerar seus dados de uso mantendo suas configurações (**integrações de IA, Telegram, Calendário `.ics`, ajustes do Pomodoro e templates de projeto são sempre preservados**), você pode fazer pela **interface** ou pelo **script CLI**:

- **Pela interface web**: abra a paleta de comandos (`Ctrl+K` / botão **Buscar**) e pesquise por **"Limpar dados do Cortex"**, ou abra **Conectar provedores** na tela inicial e clique em **Limpar dados do Cortex**. O modal mostra a contagem real de cada grupo, permite marcar/desmarcar o que apagar (por padrão: lembretes, tarefas e blocos de tempo; projetos, categorias e histórico Pomodoro são opcionais) e exige sua **senha atual** + a palavra **`LIMPAR`**.
- **Pelo terminal (Docker)**:

```bash
# Padrão: apaga lembretes, tarefas e blocos de tempo (gera backup automático em /backups antes)
docker compose exec app python scripts/clear_data.py

# Incluir também projetos e tópicos
docker compose exec app python scripts/clear_data.py --include-projects

# Apagar tudo (lembretes, tarefas, blocos, projetos, categorias e histórico Pomodoro)
docker compose exec app python scripts/clear_data.py --all

# Apenas simular sem alterar o banco
docker compose exec app python scripts/clear_data.py --dry-run
```

- **Pelo terminal (instalação local sem Docker)**:

```bash
.venv/bin/python scripts/clear_data.py
```

**O que esse script faz:**
- Mostra as contagens atuais do banco e pede confirmação digitando `LIMPAR` (use `--yes` para automações).
- Gera automaticamente um backup consistente via `sqlite3.Connection.backup()` em `/backups` (Docker) ou `./data/backups` (local) antes de apagar (use `--no-backup` se quiser pular).
- Apaga apenas os grupos escolhidos em uma única transação, preservando integrações, ajustes do Pomodoro, rotina semanal e templates.

### Carregar a rotina semanal pessoal (`scripts/seed_routine.py`)

O script [seed_routine.py](scripts/seed_routine.py) cadastra de forma **idempotente** os blocos de rotina (segunda a sexta, sábado e domingo), as orientações de sábado/domingo e os marcos pontuais recorrentes (categoria `Rotina`), aplicando a rotina nos próximos 14 dias:

```bash
# No Docker Compose (volume cortex_data)
docker compose exec app python scripts/seed_routine.py

# Em ambiente local
.venv/bin/python scripts/seed_routine.py
```

---

## Referência Rápida da API REST

Todas as rotas da API ficam sob `/api/v1` e exigem autenticação (exceto `/health` e `/auth/login`), aceitando tanto o **cookie `HttpOnly` de sessão** usado pelo navegador quanto o cabeçalho **`Authorization: Bearer <senha>`** para clientes externos e automações:

| Grupo | Principais Rotas | Descrição |
| :--- | :--- | :--- |
| **Saúde** | `GET /api/v1/health` | Verificação leve de disponibilidade usada pelo `HEALTHCHECK` do Docker. |
| **Autenticação** | `POST /api/v1/auth/login`<br>`POST /api/v1/auth/logout`<br>`GET /api/v1/auth/me` | Inicia sessão por cookie `HttpOnly` com `{"password": "..."}`, encerra a sessão atual e consulta o estado autenticado. |
| **Captura IA** | `POST /api/v1/capture/preview`<br>`POST /api/v1/capture/confirm` | Gera prévia estruturada em memória (até 4.000 caracteres) e confirma a gravação retornando status individual por item (`index`, `saved`, `error`). |
| **Tarefas e lembretes** | `GET /api/v1/tasks`<br>`POST /api/v1/tasks`<br>`PATCH /api/v1/tasks/{id}`<br>`DELETE /api/v1/tasks/{id}`<br>`GET /api/v1/tasks/summary/day`<br>`GET /api/v1/tasks/calibration`<br>`GET /api/v1/tasks/shutdown/preview`<br>`POST /api/v1/tasks/shutdown/blocks` | CRUD de lembretes e tarefas, subtarefas (checklist), status/prazos, calibração determinística de estimativas, resumo do dia (com heatmap de 90 dias) e ritual de fechamento do dia (prévia em 3 passos + criação em lote de blocos sugeridos para amanhã). `POST /tasks` cria um **lembrete** por padrão (`is_reminder: true`, com `due_at`; sem data usa hoje). Para criar uma **tarefa**, informe `parent_task_id` (projeto) ou `directory_id` (seção); tarefas fora de projeto são rejeitadas (`422`). No `PATCH`, enviar `parent_task_id`/`directory_id` converte lembrete em tarefa, e `is_reminder: true` + `due_at` faz o inverso. |
| **Projetos e templates** | `GET /api/v1/projects`<br>`POST /api/v1/projects`<br>`PATCH /api/v1/projects/{id}/archive`<br>`DELETE /api/v1/projects/{id}`<br>`POST /api/v1/projects/{id}/directories`<br>`POST /api/v1/projects/{id}/tasks`<br>`POST /api/v1/projects/{id}/directories/{dir_id}/tasks`<br>`PATCH /api/v1/projects/{id}/tasks/{task_id}/location`<br>`GET /api/v1/projects/templates`<br>`POST /api/v1/projects/templates`<br>`POST /api/v1/projects/templates/{id}/instantiate`<br>`DELETE /api/v1/projects/templates/{id}` | Gestão de projetos ativos/arquivados, criação de seções (diretórios), adição e movimentação de tarefas, e templates reutilizáveis criados manualmente ou a partir de projetos existentes para instanciação em 1 clique. |
| **Recorrência** | `GET /api/v1/recurrence/occurrences`<br>`PATCH /api/v1/recurrence/occurrences/{id}`<br>`GET /api/v1/recurrence/tasks/{task_id}/rule`<br>`POST /api/v1/recurrence/tasks/{task_id}/rules`<br>`PATCH /api/v1/recurrence/rules/{rule_id}`<br>`DELETE /api/v1/recurrence/rules/{rule_id}` | Listagem do calendário por intervalo (`start`/`end`), edição individual de ocorrências e gerenciamento de regras recorrentes. |
| **Categorias** | `GET /api/v1/categories`<br>`POST /api/v1/categories`<br>`DELETE /api/v1/categories/{id}` | Lista, cria (nome + cor, sem duplicatas ignorando maiúsculas) e exclui categorias de lembretes. Projetos e tarefas de projeto não usam categorias; excluir uma categoria desvincula somente os lembretes correspondentes. |
| **Integrações** | `GET /api/v1/integrations`<br>`PUT /api/v1/integrations/ai/{provider}`<br>`POST /api/v1/integrations/ai/active`<br>`POST /api/v1/integrations/ai/{provider}/delete`<br>`POST /api/v1/integrations/ai/test`<br>`PUT /api/v1/integrations/telegram`<br>`POST /api/v1/integrations/telegram/delete`<br>`POST /api/v1/integrations/telegram/test`<br>`POST /api/v1/integrations/telegram/send-summary`<br>`PUT /api/v1/integrations/calendar`<br>`POST /api/v1/integrations/calendar/reveal`<br>`POST /api/v1/integrations/calendar/rotate`<br>`POST /api/v1/integrations/calendar/delete` | Gerencia credenciais criptografadas (`AES-256-GCM`) de ChatGPT, Claude, Gemini, provedor personalizado, Bot do Telegram (com resumo matinal agendado, comando `/resumo` e alertas no horário com botões *Concluir* / *Adiar*) e assinatura privada de **Calendário (.ics)** com confirmação de senha e rotação/revogação de token. |
| **Calendário (.ics)** | `GET /api/v1/calendar/feed/{token}.ics` | Serve um feed iCalendar (**RFC 5545**) somente leitura protegido por token aleatório (validado em tempo constante) com lembretes (avulsos e recorrentes), blocos de tempo e tarefas com prazo, suportando filtro opcional (`?include=reminders,blocks,tasks`) e cache condicional (`ETag` / `304`). Assine pelo Tailscale no Android via **ICSx⁵** (aparece no Google Agenda do celular), Apple Calendar, Thunderbird ou GNOME Calendar. |
| **Pomodoro** | `GET /api/v1/pomodoro/state`<br>`POST /api/v1/pomodoro/start`<br>`POST /api/v1/pomodoro/pause`<br>`POST /api/v1/pomodoro/resume`<br>`POST /api/v1/pomodoro/complete`<br>`POST /api/v1/pomodoro/cancel`<br>`GET /api/v1/pomodoro/history`<br>`GET /api/v1/pomodoro/summary`<br>`PUT /api/v1/pomodoro/settings`<br>`DELETE /api/v1/pomodoro/sessions/{id}`<br>`DELETE /api/v1/pomodoro/free/sessions`<br>`DELETE /api/v1/pomodoro/tasks/{task_id}/sessions` | Controla ciclos de foco e pausas persistidos no banco, sugere a próxima fase automaticamente, vincula opcionalmente uma tarefa, um projeto ou um bloco de tempo (calculando ciclos planejados para a duração do bloco), agrega tempo semanal por projeto e ciclos por tarefa, permite apagar sessões individuais, zerar ciclos de uma tarefa ou limpar foco livre, e armazena histórico e configurações de duração/alertas. |
| **Rotina semanal** | `GET /api/v1/routine`<br>`POST /api/v1/routine/blocks`<br>`PATCH /api/v1/routine/blocks/{id}`<br>`DELETE /api/v1/routine/blocks/{id}`<br>`PUT /api/v1/routine/day-notes/{weekday}`<br>`POST /api/v1/routine/apply`<br>`POST /api/v1/routine/sync-future` | Gerencia blocos recorrentes por dia da semana, orientações de dia e aplicação/sincronização na grade do Dia (`time_blocks`), preservando edições passadas e blocos vinculados a tarefas. |
| **Manutenção** | `GET /api/v1/maintenance/data-summary`<br>`POST /api/v1/maintenance/clear-data` | Retorna contagens atuais por tipo de registro e executa limpeza atômica em lote (lembretes, tarefas, blocos de tempo e opcionais como projetos, categorias e histórico Pomodoro) exigindo senha atual + frase `LIMPAR`, preservando sempre integrações, ajustes do Pomodoro, rotina semanal e templates. |
| **Relógio DEV** | `GET /api/v1/dev/clock`<br>`PUT /api/v1/dev/clock`<br>`POST /api/v1/dev/clock/tick-maintenance` | Ativado apenas quando `DEV_CLOCK_ENABLED=true` no `.env` (desativado por padrão em produção). Permite simular data/hora, congelar o relógio, aplicar presets da rotina e disparar o ciclo de manutenção para testes de desenvolvimento. |

---

## Testes e Qualidade

### Suíte padrão determinística (rápida e offline)

Os testes automatizados usam banco e credenciais isolados e simulam o provedor de IA, sem tocar no banco persistente nem depender do `.env` pessoal:

```bash
# Testes de backend e regras determinísticas
.venv/bin/python -m pytest

# Testes unitários e build de produção do frontend
cd frontend && npm ci && npm test && npm run build && npm run lint

# Validação da configuração do Docker Compose
docker compose config
```

### Avaliação de qualidade com chamadas reais à IA (opcional)

Os testes que avaliam o comportamento real do modelo configurado ficam marcados com `-m ia` (excluídos da suíte padrão para evitar lentidão e custos acidentais) e cobrem **19 cenários** agrupados em 8 dimensões: *Datas e recorrência*, *Lembretes × Tarefas × Projetos*, *Projetos e seções*, *Robustez e ruído*, *Volume e limites*, *Matriz de Eisenhower*, *Kanban e Status* e *Time Blocking*.

```bash
# Modo rápido (1 rodada por caso — ideal para checar mudanças no prompt ou no modelo)
AI_QUALITY_ROUNDS=1 AI_QUALITY_REPORT=backend/tests/ai_quality/report.md .venv/bin/python -m pytest -m ia backend/tests/ai_quality

# Modo completo (10 rodadas nos casos 5 e 9; 5 nos demais — mede estabilidade estatística)
AI_QUALITY_REPORT=backend/tests/ai_quality/report.md .venv/bin/python -m pytest -m ia backend/tests/ai_quality
```

**Como funciona o monitoramento de qualidade:**
- Envia exemplos sintéticos ao provedor configurado no ambiente (pode gerar consumo de tokens/custos).
- Gera um **Painel de Qualidade** em Markdown com **nota geral (0–100%)**, nota de critérios críticos (`P0`) e de qualidade (`P1`), **nota por dimensão**, taxa de rejeição e latência média/p95.
- Registra cada execução em `backend/tests/ai_quality/history.jsonl` (timestamp, commit Git, notas e latência) e mostra a **variação em pontos percentuais (`+pp` / `-pp`)** em relação à execução anterior. Use `AI_QUALITY_SKIP_HISTORY=1` se quiser rodar sem gravar no histórico.
- Registra saídas brutas e validadas apenas para casos com critérios instáveis ou reprovados, além de listar limitações conhecidas sem quebrar a suíte por variações esperadas.
- Erros HTTP são contabilizados como chamadas rejeitadas sem repetição; a única nova tentativa automática ocorre quando o JSON retornado é ilegível.
- Por segurança, tanto o relatório quanto o `history.jsonl` **nunca gravam URL, cabeçalhos nem credenciais**. Altere o caminho em `AI_QUALITY_REPORT` sempre que quiser preservar relatórios anteriores para comparação.
