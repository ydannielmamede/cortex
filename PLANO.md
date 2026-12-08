# Plano: Simplificação Minimalista da Tela Início

## 1. Diagnóstico do Código Atual (commit `e375ed9`)

### 1.1 Componentes e estilos da tela Início e do menu superior
- **Shell e menu superior**:
  - `frontend/src/App.jsx` (linhas 313–385): `<header>`, `.app-header-content`, `.desktop-nav`, `.mobile-nav-panel`, `.nav-active-indicator` e `<IconText>` com os ícones `House`, `LayoutDashboard`, `FolderKanban` e `ChartColumn`.
  - `frontend/src/styles/base.css` (linhas 72–160): estilos de `.app header`, `.app nav`, `.app nav button` (hoje com `border: 1px solid var(--border-strong)` e `background: var(--bg-surface)`), `.nav-active-indicator` (com `border: 1px solid var(--accent-border)` e `background: var(--accent-soft)`).
  - `frontend/src/styles/responsive.css` (linhas 20–67): comportamento mobile do cabeçalho e `.mobile-nav-panel`.
- **Tela Início (`page === 'capture'`)**:
  - `frontend/src/App.jsx` (linhas 409–414): `<main key="capture" className="home-view page-container page-enter" style={pageWillChange}>` renderizando `<HomeToday />`, `<Capture />`, `<HomeProjectCarousel />` e `<CalendarView />`.
  - `frontend/src/features/capture/Capture.jsx`:
    - Campo de texto (linhas 65–79): `<h2 className="capture-title">Despejo rápido</h2>` e `<textarea rows={2} maxLength={4000}>`. No CSS (`home.css`, linhas 7–14), o textarea tem altura fixa `180px` colapsada para `max-height: 4.5em` até receber foco ou conteúdo, em vez de crescer automaticamente de 3 até ~8 linhas.
    - Ações do campo (linhas 80–88): `.capture-meta` mostra `.capture-counter` sempre visível (`{text.length}/4000`) e o botão `Organizar com IA`, sem a dica de atalho `Ctrl+Enter` / `⌘+Enter`.
    - Prévia (linhas 91–210): cabeçalho `<h2>Prévia — nada foi salvo</h2>`, cartões `.capture-preview-row` (projeto, tarefa, lembrete — cada um exibindo até 5 chips coloridos e abrindo o modal `TaskEditor` ao clicar), `.capture-preview-directory` (inputs abertos) e `.capture-preview-time-block` (4 inputs abertos direto na prévia).
    - Rodapé (linhas 212–230): `.capture-save-bar` dentro de `<section className="capture">`, com botão `Descartar tudo` e botão principal longo (`Salvar 2 lembretes, 1 projeto, 1 tarefa e 1 bloco`).
  - `frontend/src/features/capture/useCaptureController.js`: lógica de estado, API `/api/v1/capture/preview` e `/api/v1/capture/confirm`. **Não será alterada na lógica de IA, nas rotas nem no formato de dados.**
  - `frontend/src/styles/home.css` (linhas 1–236) e `frontend/src/styles/responsive.css` (linhas 143–150 e 205–217): estilos da captura, prévia e rodapé.

### 1.2 Onde os chips são renderizados e compartilhamento com outras telas
- **Exclusivos da prévia (seguros para reescrever sem afetar outras telas)**: `.capture-preview-reminder`, `.capture-preview-priority`, `.capture-preview-quadrant`, `.capture-preview-status`, `.capture-preview-date`, `.capture-preview-project`, `.capture-preview-time-block-badge` — usados apenas em `Capture.jsx` e estilizados apenas em `home.css`.
- **Compartilhados com outras telas (NÃO alterar)**:
  - `.category-badge` (`base.css`, linhas 293–307) e `CategoryBadge.jsx`: usados em `TaskCard.jsx` (Quadro e Início/Hoje) e `SummaryView.jsx`. A prévia deixará de usar `.category-badge` e passará a usar o novo formato minimalista exclusivo da prévia.
  - `QuadrantBadge.jsx` e `TaskOriginBadge.jsx`: usados em Quadro/Matriz/Time Blocking; não são usados na prévia e permanecem intocados.
  - `IconText.jsx`: usado em várias telas com cores automáticas por ícone (`ICON_TONES`). Para deixar os ícones do menu superior em cor única (`currentColor`) sem afetar outras telas, o ajuste será escopado exclusivamente em `.app header nav` (ou renderizando os ícones diretamente nos botões de navegação).

### 1.3 Valores padrão de prioridade, status e cálculo do quadrante Eisenhower
- **Prioridade padrão**: `"média"` (`TaskPriority.MEDIUM` em `backend/app/models/models.py:70`, `ai_capture.py:243`, `draft.js:81` e `constants.js:3-7`). Valores válidos: `"baixa"`, `"média"` (padrão) e `"alta"`.
- **Status padrão**: `"A fazer"` (`TaskStatus.TODO` em `backend/app/models/models.py:79`, `ai_capture.py:248`, `draft.js:90` e `constants.js:1`). Valores válidos: `"A fazer"` (padrão), `"Em andamento"` e `"Concluído"`.
- **Quadrante Eisenhower (`eisenhower_quadrant`)**:
  - Padrão: `null` (Caixa de entrada); projetos sempre têm `null`.
  - Mapeamento automático em `backend/app/services/eisenhower.py` e `frontend/src/features/board/eisenhower.js`: `Q1 → alta`, `Q2 → média`, `Q3 → média`, `Q4 → baixa`.
  - Na prévia minimalista, `draft.eisenhowerQuadrant` permanece intacto nos dados (e editável na expansão inline), mas não é exibido na linha recolhida. Como `Q1` já define `priority = "alta"`, o item urgente exibe `Alta` em vermelho naturalmente.

### 1.4 Causa raiz do corte do botão de salvar na borda inferior
Foram identificados três fatores combinados:
1. **Ancestral com `transform` / `will-change`**: `.capture-save-bar` (`position: fixed; bottom: 0`) é renderizada *dentro* de `<main className="home-view page-container page-enter" style={pageWillChange}>` (`App.jsx:409`). Em CSS, `.page-enter` (animação com `transform: translateY`) e `will-change: transform, opacity` transformam o `<main>` em *containing block* de elementos `position: fixed`, deslocando a barra para fora da borda inferior da viewport.
2. **Altura rígida combinada com texto longo no botão**: o botão principal listava todos os tipos por extenso (`Salvar 2 lembretes, 1 projeto, 1 tarefa e 1 bloco`) em uma barra de `min-height: 68px`, estourando a altura prevista em larguras menores e gerando corte visual junto à borda inferior.
3. **Ausência de `padding-bottom` compensatório na página**: apenas `.capture-preview` possuía `padding-bottom: 78px`, mas `<HomeProjectCarousel />` e `<CalendarView />` vêm depois de `<Capture />` dentro de `.home-view`, ficando parcialmente encobertos atrás do rodapé fixo ao rolar a tela.

**Correção planejada**:
- Renderizar `.capture-save-bar` via `createPortal(..., document.body)` (de `react-dom`, já instalado) para que `position: fixed; bottom: 0` sempre use a viewport real como referência.
- Garantir `padding-bottom: calc(12px + env(safe-area-inset-bottom))` e altura fluida (`height: auto`) acomodando os botões e a linha de resumo abaixo.
- Aplicar classe `.has-capture-save-bar` em `main.home-view` quando o rodapé estiver montado, adicionando `padding-bottom: calc(var(--capture-save-bar-height) + env(safe-area-inset-bottom))` para que nenhum conteúdo fique escondido atrás do rodapé (e ajustar `.home-today-toast.above-capture-bar` proporcionalmente).

### 1.5 Biblioteca de ícones e tokens existentes
- **Ícones**: `lucide-react` (`^1.86.0`), com todos os ícones necessários já disponíveis e verificados:
  - Projeto: `Folder`
  - Tarefa: `Check`
  - Lembrete: `Bell`
  - Bloco de tempo: `Clock3`
  - Tópico/diretório solto (quando existir): `Folder`
  - Lixeira: `Trash2`
  - Ação da IA: `Sparkles`
  - Menu superior: `House`, `LayoutDashboard`, `FolderKanban`, `ChartColumn`
- **Tokens CSS existentes (`frontend/src/styles/tokens.css`, modo claro e escuro)**:
  - Textos: `--text-primary`, `--text-secondary`, `--text-muted`, `--text-subtle`, `--text-faint`
  - Superfícies e bordas: `--bg-surface`, `--bg-subtle`, `--bg-muted`, `--bg-input`, `--bg-save-bar`, `--border-default`, `--border-hairline`, `--border-subtle`, `--border-input`
  - Destaque (`+ novo projeto`, `+ Categoria`, botão principal, aba ativa): `--accent`, `--accent-hover`, `--accent-focus`, `--accent-soft`, `--accent-text`
  - Prioridade `Alta`: `--danger-text` (`#b91c1c` no claro, `#fca5a5` no escuro — contraste AA garantido)
  - Animação: `--duracao-rapida: 150ms` (dentro do teto de 200 ms) e `--easing-padrao` / `--easing-entrada`.

---

## 2. Arquivos que serão alterados ou criados

| Arquivo | Tipo | Finalidade |
| :--- | :--- | :--- |
| `frontend/src/features/capture/capturePreviewHelpers.js` | Novo | Funções puras de formatação da prévia (data relativa, detalhes fora do padrão, dedup de `+` de novo, plural do resumo e contagem total). |
| `frontend/src/features/capture/capturePreviewHelpers.test.js` | Novo | Testes unitários Vitest cobrindo todas as regras das funções auxiliares. |
| `frontend/src/features/capture/CapturePreviewRow.jsx` | Novo | Componente dedicado para a linha compacta somente leitura e sua expansão inline (projeto, tarefa, lembrete, bloco de tempo e tópico solto), mantendo isolamento total das demais telas. |
| `frontend/src/features/capture/Capture.jsx` | Alterado | Campo auto-expansível (3–8 linhas), contador condicional (> 85%), dica `Ctrl+Enter`/`⌘+Enter`, rótulos minimalistas, uso de `CapturePreviewRow`, controle de uma única linha expandida (com `Esc` e clique fora) e rodapé fixo via `createPortal` com `Salvar tudo (N)` e resumo. |
| `frontend/src/App.jsx` | Alterado | Classe `.has-capture-save-bar` em `main.home-view` quando o rodapé está visível; ajuste semântico do menu superior para ícones de cor única sem tocar em `IconText.jsx`. |
| `frontend/src/styles/home.css` | Alterado | Estilos minimalistas do campo auto-grow, rótulos, linhas compactas (40–45 px), expansão inline (≤ 200 ms), lixeira (área de toque ≥ 44 px) e rodapé fixo com `safe-area-inset-bottom` e compensação em `.home-view`. |
| `frontend/src/styles/base.css` | Alterado | Menu superior sem borda nas abas, ícones monocromáticos (`currentColor`) e aba ativa com fundo suave/sublinhado; ajuste de `.home-today-toast.above-capture-bar`. |
| `frontend/src/styles/responsive.css` | Alterado | Ajustes para 360 px (título com reticências, detalhes quebrando para segunda linha, zero rolagem horizontal, rodapé intacto no mobile). |
| `frontend/src/styles/motion.css` | Alterado | Suporte a `prefers-reduced-motion` para a animação de expansão inline da linha da prévia. |

> **Não serão alterados**: nenhum arquivo de `backend/`, `migrations/`, `docker-compose.yml`, `BoardView.jsx`, `ProjectsView.jsx`, `SummaryView.jsx`, `CategoryBadge.jsx`, `QuadrantBadge.jsx`, `TaskOriginBadge.jsx` ou `IconText.jsx`.

---

## 3. Passos de Execução (1 commit por passo)

### Passo 1 — Funções auxiliares puras com testes
- **O que fazer**: criar `frontend/src/features/capture/capturePreviewHelpers.js` e `frontend/src/features/capture/capturePreviewHelpers.test.js` com:
  - `formatPreviewDate(dateStr, timeStr, referenceDate)`: retorna `"hoje"`, `"amanhã"` ou `"ter 15 dez"` (incluindo o ano se `ano !== referenceDate.getFullYear()`), anexando `", HH:MM"` quando `timeStr` estiver presente (ex.: `"ter 15 dez, 10:00"`, `"hoje, 14:00"` ou `"hoje"`).
  - `formatTimeBlockDetail(blockDate, startTime, endTime, referenceDate)`: retorna `"hoje · 14:00–16:00"` (ou `"ter 15 dez · 14:00–16:00"`).
  - `buildTaskPreviewDetails(draft, { projects, isFirstNewCategory, referenceDate })`:
    - Para projeto (`isProject`): retorna marcador `"+ novo projeto"` (cor de destaque).
    - Para tarefa/lembrete: monta tokens na ordem exata `projeto ou categoria · prioridade · status · data/hora`, omitindo vazios e valores padrão (`priority === 'média'` e `status === 'A fazer'`).
    - Mostra `"Alta"` (com `tone: 'danger'`), `"Baixa"` e `"em andamento"`.
    - Nunca exibe quadrante (`Q1`–`Q4`) na linha fechada.
    - Para categoria nova (`category.type === 'new'`): inclui `+ <Nome>` com `tone: 'accent'` **apenas** quando `isFirstNewCategory` for `true`; nas linhas seguintes da mesma categoria nova mostra apenas `<Nome>` em cinza.
    - Para tarefa vinculada a projeto novo: mostra apenas o nome do projeto (sem repetir `novo`, pois o `+ novo projeto` já aparece na linha do projeto).
  - `computeFirstNewCategoryIds(previewItems)`: identifica, na ordem da prévia, qual `item.id` é a primeira ocorrência de cada categoria nova.
  - `formatSaveBarSummary({ preview, directoryPreview, timeBlockPreview })`: retorna `{ total, buttonLabel: 'Salvar tudo (N)', summaryText }` com plural correto (`1 lembrete`/`2 lembretes`, `1 projeto`/`2 projetos`, `1 tarefa`/`2 tarefas`, `1 tópico`/`2 tópicos`, `1 bloco`/`2 blocos`), omitindo tipos com quantidade `0`.
  - `shouldShowCharCounter(length, limit = 4000)`: retorna `true` apenas quando `length > limit * 0.85` (`> 3400`).
- **Critério de conclusão**: `cd frontend && npm test` passa 100% com todos os cenários cobertos (datas hoje/amanhã/outro dia/outro ano/com hora, bloco de tempo, prioridade padrão oculta, `Alta`/`Baixa`/`em andamento`, quadrante oculto, `+` de novo sem repetição, plural e total do resumo, limiar de 85% do contador).
- **Commit**: `feat(capture): add minimal preview formatting helpers and unit tests`

### Passo 2 — Linha compacta da prévia para os quatro tipos de item
- **O que fazer**: criar `frontend/src/features/capture/CapturePreviewRow.jsx` e os estilos correspondentes em `frontend/src/styles/home.css` e `frontend/src/styles/responsive.css`:
  - Renderiza cada item no formato `[ícone do tipo] título | detalhes em cinza separados por " · " | lixeira à direita`.
  - Altura da linha fechada entre `40px` e `45px` (desktop), sem chips coloridos de fundo.
  - Ícones via `lucide-react`: `Folder` (projeto), `Check` (tarefa), `Bell` (lembrete), `Clock3` (bloco de tempo).
  - Lixeira: somente ícone `Trash2`, cor suave (`--text-muted`, hover `--danger`), sempre visível, área de toque `>= 44px × 44px`, com `aria-label` descritivo.
  - Em `360px`: título com `text-overflow: ellipsis` em linha única, detalhes quebrando para segunda linha abaixo do título, sem rolagem horizontal.
  - Integrar `CapturePreviewRow` na prévia de `Capture.jsx` (ainda mantendo o clique funcionando até o Passo 3).
- **Critério de conclusão**: todos os tipos (projeto, tarefa, lembrete, bloco de tempo e tópico solto) renderizam no formato compacto de 1 linha no desktop (40–45 px) e 2 linhas limpas em 360 px, sem chips coloridos e sem quebrar testes/lint/build.
- **Commit**: `feat(capture): add minimalist preview row component for all item types`

### Passo 3 — Expansão inline da linha para edição (incluindo bloco de tempo)
- **O que fazer**: implementar a edição inline dentro de `CapturePreviewRow.jsx` + controle de estado único em `Capture.jsx` + animação `<= 200ms` (`150ms`) em `home.css` e `motion.css`:
  - Estado único `expandedItemKey` em `Capture.jsx` garantindo **somente uma linha expandida por vez**.
  - Clicar na linha (ou pressionar `Enter` com foco na linha) alterna abrir/fechar; `aria-expanded` atualizado.
  - `Esc` ou clique fora da linha expandida recolhe imediatamente (com foco acessível preservado ao fechar via `Esc`).
  - Campos inline conforme o tipo do item (preservando todos os dados existentes do draft sem alterar o contrato da API):
    - **Projeto**: título, cor do projeto, descrição.
    - **Tarefa de projeto**: título, projeto/seção, prioridade, quadrante Eisenhower (`Q1`–`Q4` / Caixa de entrada + `q2_promote_days_before` se Q2), status (`A fazer`, `Em andamento`, `Concluído`), data/hora opcional, estimativa em minutos, descrição.
    - **Lembrete**: título, categoria (existente ou nova com nome/cor), prioridade, quadrante Eisenhower (com `q2_promote_days_before` se Q2), status, data, hora, recorrência, descrição.
    - **Bloco de tempo**: título, tarefa vinculada (informativo/editável se aplicável), data, horário de início, horário de fim, notas.
    - **Tópico solto (`directoryPreview`)**: projeto e nome do tópico.
  - Animação suave de expansão `<= 200ms` (`var(--duracao-rapida)` = `150ms`) respeitando `@media (prefers-reduced-motion: reduce)`.
- **Critério de conclusão**: clicar ou pressionar `Enter` expande a edição inline (somente uma por vez), alterar qualquer campo atualiza o draft/bloco que será salvo em `/confirm`, `Esc` e clique fora recolhem, e o quadrante aparece na linha expandida mas nunca na linha fechada.
- **Commit**: `feat(capture): support single inline editing expansion for preview rows`

### Passo 4 — Campo de texto auto-expansível, contador condicional e atalho `Ctrl+Enter`
- **O que fazer**: ajustar o campo "Despejo rápido" em `Capture.jsx` e `home.css`:
  - Remover o truque atual de `height: 180px; max-height: 4.5em` e implementar auto-ajuste de altura via `useLayoutEffect` / `ref` no `<textarea>`: altura mínima de **3 linhas** (`rows={3}`), crescendo automaticamente conforme o texto até **~8 linhas** (`max-height` equivalente em `em`/`line-height`) e rolando verticalmente depois disso.
  - Exibir o contador `{text.length}/4000` **somente** quando `shouldShowCharCounter(text.length)` for `true` (`> 85%`, isto é, acima de 3.400 caracteres).
  - Exibir a dica discreta `Ctrl+Enter` (ou `⌘+Enter` em macOS) ao lado do botão `Organizar com IA`, mantendo o atalho funcionando no `onKeyDown`.
- **Critério de conclusão**: textarea inicia com 3 linhas, cresce suavemente até ~8 linhas sem saltar layout, rola após ~8 linhas, contador fica oculto abaixo de 3.400 caracteres e aparece acima de 85%, e `Ctrl+Enter`/`⌘+Enter` dispara a organização.
- **Commit**: `feat(capture): add auto-growing textarea, conditional counter, and shortcut hint`

### Passo 5 — Rodapé fixo sem corte, resumo pluralizado e rótulos minimalistas
- **O que fazer**: atualizar `Capture.jsx`, `App.jsx`, `home.css`, `base.css` e `responsive.css`:
  - Rótulos: `"Despejo rápido"` e `"Prévia"` com o mesmo tamanho pequeno e cor secundária (`--text-muted`); `"nada foi salvo ainda"` ao lado de `"Prévia"` separado por `" · "` em cinza (`Prévia · nada foi salvo ainda`).
  - Rodapé renderizado via `createPortal(..., document.body)` fora de `<main className="page-enter">`:
    - Linha superior: botão discreto de texto `"Descartar"` à esquerda + botão principal curto `"Salvar tudo (N)"` à direita.
    - Linha inferior: resumo pequeno em cinza com plural correto (`2 lembretes · 1 projeto · 1 tarefa · 1 bloco`), exibindo apenas os tipos presentes.
    - `padding-bottom: calc(12px + env(safe-area-inset-bottom))` e altura fluida (`height: auto`).
  - Compensação na área de conteúdo: `main.home-view.has-capture-save-bar` recebe `padding-bottom` igual à altura do rodapé (`--capture-save-bar-height`), garantindo que nenhum conteúdo fique escondido atrás dele nem no desktop nem no celular. Ajustar `.home-today-toast.above-capture-bar` para não colidir com o rodapé.
- **Critério de conclusão**: o botão `"Salvar tudo (N)"` e o resumo abaixo aparecem inteiros sem corte em 1280 px e 360 px; o último elemento da página continua totalmente acessível ao rolar; salvar e descartar preservam exatamente o comportamento atual.
- **Commit**: `fix(capture): redesign fixed save footer, summary text, and section labels`

### Passo 6 — Menu superior minimalista
- **O que fazer**: ajustar `App.jsx`, `base.css` e `responsive.css`:
  - Remover bordas das abas do menu superior desktop (`.app .desktop-nav button` com `border: 0; background: transparent`).
  - Deixar ícones da navegação em uma única cor (`color: currentColor`), sem modificar `IconText.jsx` (assim as outras telas mantêm seus ícones coloridos originais).
  - Aba ativa com fundo suave (`--accent-soft` ou sublinhado discreto em `--accent`, mantendo contraste AA nos modos claro e escuro).
  - Preservar foco visível (`:focus-visible`) e a usabilidade do menu mobile.
- **Critério de conclusão**: menu superior sem bordas nas abas, ícones monocromáticos, aba ativa destacada com suavidade, e telas **Quadro**, **Projetos** e **Resumo** visualmente intocadas.
- **Commit**: `style(nav): simplify top navigation tabs with borderless monochrome style`

### Passo 7 — Conferência visual (360 px e 1280 px) e revisão final
- **O que fazer**:
  - Rodar toda a suíte de testes (`npm test`, `npm run lint`, `npm run build` no frontend e `.venv/bin/python -m pytest` no backend para garantir zero regressão).
  - Se houver navegador headless/integrado disponível no ambiente, subir a aplicação localmente em modo isolado e validar visualmente em `360px` e `1280px` (verificando altura das linhas, quebra em 360 px, ausência de rolagem horizontal, rodapé sem corte e console sem erros). Caso não haja navegador disponível no sandbox, informar explicitamente e orientar o checklist manual.
  - Comparar ponto a ponto o resultado final com este `PLANO.md` e listar qualquer divergência na entrega.
- **Critério de conclusão**: testes, lint e build 100% verdes, conferência visual realizada (ou bloqueio reportado com transparência) e revisão final entregue ao usuário.

---

## 4. Como testar após a implementação

### Testes automatizados
```bash
cd frontend && npm test && npm run lint && npm run build
.venv/bin/python -m pytest
```
- **O que validam**: regras puras de formatação (datas relativas, filtros de valores padrão, marcador `+` único, pluralização e limiar de 85% do contador), preservação de estado da captura entre abas, linting sem erros, build de produção sem falhas e integridade total do backend.

### Checklist manual de verificação
- [ ] Os cinco tipos de linha (projeto, tarefa, lembrete, lembrete com categoria nova e bloco de tempo) aparecem com ícone, título e detalhes em cinza separados por ` · `, altura entre 40 e 45 px no desktop.
- [ ] Prioridade `Média` e status `A fazer` não aparecem; `Alta` aparece em vermelho e `em andamento` aparece nos detalhes.
- [ ] O quadrante Eisenhower (`Q1`–`Q4`) não aparece na linha fechada, mas aparece e pode ser editado ao expandir a linha.
- [ ] O `+` de novo aparece apenas na linha que cria o projeto (`+ novo projeto`) ou na primeira linha que cria uma categoria nova (`+ Saúde`), sem repetir em outras linhas.
- [ ] Clicar na linha (ou pressionar `Enter` com foco nela) expande a edição inline (somente uma por vez), inclusive no bloco de tempo; `Esc` ou clicar fora recolhe.
- [ ] O campo "Despejo rápido" começa com 3 linhas, cresce sozinho até ~8 linhas, rola depois disso, só exibe o contador acima de 85% (3.400 caracteres) e `Ctrl+Enter` (`⌘+Enter` no Mac) aciona "Organizar com IA".
- [ ] O botão `"Salvar tudo (N)"` e o resumo abaixo aparecem inteiros, sem corte, tanto em `360 px` quanto em `1280 px`, e nada fica escondido atrás do rodapé ao rolar.
- [ ] Salvar e descartar funcionam exatamente como antes (inclusive mantendo o comportamento da API e confirmação parcial).
- [ ] As telas **Quadro**, **Projetos** e **Resumo** continuam visualmente iguais.
