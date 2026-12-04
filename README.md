# Cortex

Aplicação de tarefas com IA. Esta etapa entrega o backend, o banco SQLite, login por cookie e autorização Bearer.

## Instalação local

```bash
python -m venv .venv
source .venv/bin/activate
pip install -e .
mkdir -p data
cp .env.example .env
python -c "from argon2 import PasswordHasher; print(PasswordHasher().hash('troque-a-senha'))"
```

Coloque o hash gerado no `.env` em `AUTH_PASSWORD_HASH`. Em um arquivo `.env`, hashes com `$` devem ficar entre aspas simples. Aspas duplas não impedem a interpretação pelo Docker Compose.

Execute as migrações e o servidor:

```bash
alembic upgrade head
uvicorn backend.app.main:app --reload --port 8000
```

## Testar

```bash
pip install pytest httpx
pytest
```

Os testes que fazem chamadas reais ao organizador de IA ficam fora da suíte padrão. Para executá-los, usando a configuração de IA carregada pelo app, rode dez vezes os casos 5 e 9 e cinco vezes os demais:

```bash
AI_QUALITY_REPORT=backend/tests/ai_quality/report.md .venv/bin/python -m pytest -m ia backend/tests/ai_quality
```

Essa bateria envia exemplos sintéticos ao provedor configurado e pode gerar custos. O relatório guarda os tempos, as respostas brutas e as saídas validadas somente para casos com critérios instáveis ou reprovados; também lista critérios originais mantidos como limitações conhecidas, sem reprovar a suíte. Respostas HTTP com erro são registradas como chamadas rejeitadas e não são repetidas; a única nova tentativa ocorre quando o conteúdo JSON é ilegível. Não registra URL, cabeçalhos nem credenciais. Use um caminho novo em `AI_QUALITY_REPORT` para preservar relatórios anteriores.

## API

- `POST /api/v1/auth/login` com `{"password":"..."}` cria um cookie HttpOnly.
- `POST /api/v1/auth/logout` encerra a sessão.
- `GET /api/v1/auth/me` verifica a sessão.
- Clientes futuros podem enviar `Authorization: Bearer <senha>`.

## Frontend em desenvolvimento

A interface React fica em `frontend/` e usa o Vite na porta 5173:

```bash
cd frontend
npm install
npm run dev
```

O Vite encaminha `/api` ao backend em `127.0.0.1:8000`. O frontend usa login por cookie, prévia editável antes de salvar, quadro por status/categoria e resumo determinístico do dia.

O build de produção é gerado por `npm run build` dentro de `frontend/`; o FastAPI serve `frontend/dist/index.html` para caminhos que não sejam `/api` nem arquivos existentes.

No quadro, a visualização inicial mostra tarefas de hoje e tarefas em atraso; o seletor **Mostrar** oferece **Hoje e atrasadas**, **Semana** e **Tudo** para as tarefas pendentes. A coluna **Concluído** mostra apenas o total concluído hoje; as anteriores ficam no link **+N anteriores**, que abre um histórico pesquisável e filtrável por projeto, agrupado por período e dia. Conclusões sem data registrada também ficam acessíveis no histórico. Essa regra vale também ao agrupar por categoria ou filtrar por projeto. Os cartões concluídos são compactos e exibem check, título riscado e projeto quando houver; clique no cartão abre o painel de edição e o check reabre a tarefa. Ao concluir ou reabrir uma tarefa, um aviso oferece **Desfazer** por cinco segundos. Arrastar entre colunas continua alterando o status sem abrir o painel. Tarefas de prioridade alta não concluídas são remanejadas para o dia seguinte depois que o horário do prazo passa, repetindo diariamente até a conclusão. Tarefas de prioridade média ou baixa permanecem atrasadas. O serviço verifica os prazos em segundo plano e também ao carregar a lista de tarefas.

## Projetos

Use **Projetos** para registrar objetivos amplos sem prazo, como “Trabalhar no projeto X”. A aba apresenta uma grade compacta de cards com categoria, anel de progresso, próxima tarefa e prazo, além da contagem de tarefas atrasadas, mostrada apenas quando é maior que zero. A linha inferior identifica a próxima tarefa como **Próxima: título · qua 2** (em vermelho se atrasada); projetos sem tarefas oferecem **+ Adicionar primeira tarefa**, e projetos concluídos mostram **Concluído** com a ação **Arquivar** ou **Restaurar**. Os cards são ordenados por urgência: projetos com tarefas atrasadas primeiro, depois pelo prazo mais próximo, projetos sem tarefas e, por fim, projetos concluídos, que aparecem esmaecidos com um check no anel. Clique no card para abrir sua página (`/projetos/:id`), onde ficam as seções e tarefas; **Voltar aos projetos** retorna à grade. Cada projeto pode ter tarefas sem seção e seções opcionais para agrupá-las; as seções servem apenas para organização, sem status, prazo ou prioridade, e não podem conter outras seções. A grade tem três colunas em telas largas, duas em tamanhos intermediários e uma em celulares. No detalhe, **Nova seção** e **Adicionar tarefa** ficam juntos. Os botões de criação de tarefa em Projetos, Quadro, calendário e nos cards vazios de projeto na tela inicial abrem o mesmo painel usado para editar; na agenda, a data selecionada já vem preenchida. Nas listas, as tarefas pendentes aparecem primeiro e as concluídas ficam agrupadas sob um controle recolhível. O círculo com check marca uma tarefa como concluída ou a reabre. Clique no nome de uma tarefa para abrir o editor: um painel lateral no computador e uma folha inferior no celular, com status, seção, prazo/data e hora, prioridade, categoria, estimativa, descrição, checklist e repetição. As sugestões confirmadas pela captura aparecem preenchidas e podem ser ajustadas. O botão de ação acompanha o status: **Iniciar** muda para **Em andamento**, **Concluir** conclui e **Reabrir** volta para **A fazer**; **Salvar** grava as demais alterações do formulário. Regras de repetição aceitam dias úteis, dias da semana, semanal, mensal ou intervalo em dias; ao editar a regra, ocorrências concluídas são preservadas. No detalhe, o menu de três pontos oferece **Gerenciar**, **Arquivar/Restaurar** e **Excluir**. Ao excluir um projeto, suas seções são removidas e as tarefas vinculadas são mantidas como tarefas sem seção, preservando seus dados. O status do projeto é controlado em **Gerenciar** e passa automaticamente a concluído quando todas as suas tarefas vinculadas estiverem concluídas. Reabrir uma tarefa ou adicionar uma nova tarefa reabre o projeto. Projetos arquivados saem da lista ativa e do carrossel, mas permanecem disponíveis em **Arquivados** para restauração. No Quadro, o seletor **Projeto** mostra todas as tarefas daquele projeto, independentemente do prazo, agrupadas pelo status atual. Pela captura, confirme a opção **Projeto principal (sem prazo)**; a IA também pode sugerir tarefas e seções na prévia, mas nada é criado até a confirmação.

## Recorrência e calendário

Regras recorrentes podem ser diárias, em dias específicos da semana, semanais, mensais ou a cada N dias. O backend gera uma janela de 60 dias e usa a restrição única `(rule_id, occurrence_date)` para evitar duplicatas. Ocorrências podem ser editadas individualmente; editar a regra substitui somente ocorrências futuras ainda não concluídas.

A tela inicial reúne Hoje, a captura rápida compacta, um carrossel horizontal dos projetos não concluídos e o calendário mensal/semanal. Tarefas vencidas em Hoje aparecem destacadas em vermelho; o botão **N atrasadas · Remarcar** envia cada uma para hoje se o horário original ainda não passou ou para amanhã se já passou, preservando a hora. Ao lado do calendário, **Sem data** lista tarefas pendentes sem prazo (projetos não aparecem nessa lista); arraste uma tarefa para um dia para definir seu prazo, ou clique para abrir o editor. Para devolver uma tarefa comum pendente, arraste seu evento do calendário para a lateral **Sem data**; a lateral fica destacada durante o arraste. Tarefas recorrentes e concluídas não podem ser devolvidas por esse gesto. O horário de uma tarefa sem data é definido como 00:00. O atalho **Ctrl+K** (ou **⌘K** no macOS) abre Início e foca o campo de captura em qualquer tela; no campo, **Ctrl+Enter** organiza o texto com IA. Projetos concluídos continuam disponíveis na aba Projetos, mas deixam de aparecer no carrossel. Em telas largas, o carrossel mostra três cartões inteiros e parte do próximo; use as setas quando houver mais conteúdo e arraste os cartões, inclusive com o dedo no celular. A rolagem usa encaixe por cartão, e o chip colorido da categoria segue o padrão da aba Projetos. Cards sem tarefas oferecem **Adicionar primeira tarefa**. A data atual do calendário fica destacada e identificada como **Hoje**; em telas pequenas, o calendário pode rolar horizontalmente quando necessário. As outras opções de navegação abrem o quadro e a grade de projetos. O calendário é feito com date-fns.

A home, o quadro, a grade e o detalhe de projeto e o cabeçalho compartilham o mesmo container centralizado, com largura máxima de 1200 px, padding de 24 px no desktop e 16 px em celulares. Na seção Hoje, prazo, categoria e projeto ficam alinhados em uma linha; abaixo de 640 px, os metadados passam para a linha abaixo do título. A interface adapta o quadro para três colunas em telas largas, duas em telas intermediárias e uma coluna em celulares. Navegação, formulários de prévia e telas de projetos se reorganizam para caber em telas estreitas; janelas de edição ocupam a largura disponível e ficam acessíveis também em celulares. O tema claro ou escuro acompanha automaticamente a preferência de aparência do navegador/sistema.

## Docker e Raspberry Pi

Na arquitetura ARM64, todos os serviços usam uma única imagem que contém o frontend compilado e o FastAPI:

```bash
cp .env.example .env
# Configure AUTH_PASSWORD_HASH, APP_PORT e as demais variáveis.
docker compose config
docker compose up --build -d

# Se já houver um servidor na porta 8000, use outra porta temporariamente:
APP_PORT=8001 docker compose up -d
```

O primeiro estágio usa Node para gerar `frontend/dist`; o segundo usa Python slim e não mantém Node. O volume `cortex_data` monta `/data`, preservando o banco e os arquivos auxiliares WAL/SHM. `cortex_backups` guarda backups.

Acesse pelo endereço Tailscale do Pi, por exemplo `http://100.x.y.z:8000`. Para HTTPS via Tailscale Serve, configure o proxy para encaminhar ao container e ajuste `COOKIE_SECURE=true` e `FORWARDED_ALLOW_IPS` conforme a rede Docker. Não exponha a porta no firewall nem no roteador.

Se um build React consumir muita memória no Pi, construa a imagem em um computador com `docker buildx build --platform linux/arm64` e envie a imagem para o Pi.

Fazer backup dentro do contêiner:

```bash
docker compose exec app python scripts/backup_database.py
```

A cópia é criada em `/backups` usando a API de backup do `sqlite3`, sem copiar o `.db` enquanto ele está ativo.

## Captura por IA

A Etapa 2 expõe `POST /api/v1/capture/preview`. Configure `AI_BASE_URL`, `AI_API_KEY` e `AI_MODEL` no `.env`; estes valores são usados apenas pelo backend.

O endpoint aceita no máximo 4.000 caracteres e exige autenticação. Ele cria uma prévia em memória: nenhum resultado é salvo até o frontend confirmar em uma etapa posterior.

Na captura, uma sugestão única abre o painel de tarefa para revisão; várias sugestões aparecem em uma lista e cada linha abre o mesmo painel. As alterações da lista ficam apenas no navegador até **Salvar N tarefas**. Se uma criação em lote falhar parcialmente, os itens salvos saem da lista e os que falharam permanecem com o erro para nova tentativa. Cancelar uma chamada de IA ou fechar o painel não apaga o texto digitado.

`POST /api/v1/capture/confirm` retorna a contagem de tarefas criadas e o resultado individual de cada tarefa e seção (`index`, `saved` e `error`), permitindo repetir apenas os itens que falharam.

O modelo extrai expressões de data, mas o backend calcula o prazo no fuso configurado, preserva a ausência de horário e rejeita combinações impossíveis sinalizando o trecho original. Recorrências são transportadas como regras estruturadas e salvas com a tarefa; categorias novas também podem levar a cor escolhida no painel.

## Banco e backup

O SQLite usa WAL e `busy_timeout=5000`. Os arquivos auxiliares ficam na mesma pasta que o banco, por isso o volume Docker deve ser `/data`, não o arquivo isolado.

Nunca use `cp` no `.db` enquanto o aplicativo roda. A cópia consistente usa a API de backup do Python:

```bash
python scripts/backup_database.py
```

Para restaurar, pare o aplicativo, substitua `data/cortex.db` pelo arquivo de backup e reinicie.