# Instruções para agentes do Cortex

## Contexto e comunicação

- O Cortex é um app pessoal de tarefas, em português, para um único usuário.
- Responda em português claro. O usuário está aprendendo Python, desenvolvimento web, Docker e deploy.
- Para tarefas de implementação, explique as decisões e, ao concluir cada etapa, inclua como testar e um resumo didático. Para Docker, Compose, variáveis de ambiente e comandos operacionais, explique o que cada bloco faz.
- Mudanças maiores devem começar com um plano curto e a estrutura afetada; peça aprovação antes de alterar código. Em mudanças pequenas, localizadas e já especificadas pelo usuário, implemente sem criar burocracia.
- Preserve alterações preexistentes no worktree. Não reverta mudanças que não fazem parte da solicitação.

## Arquitetura e organização

- Backend: FastAPI em `backend/app/`, Python, SQLAlchemy 2.x, Pydantic e migrações Alembic em `migrations/`.
- Frontend: React/Vite em `frontend/`; use componentes e CSS simples, `dnd-kit` para arrastar e soltar e `date-fns` para operações de calendário.
- Mantenha a lógica de negócio reutilizável em serviços de `backend/app/services/`, separada dos endpoints HTTP.
- Todas as rotas REST pertencem a `/api/v1`. Registre rotas concretas antes do fallback do frontend; o fallback não pode capturar caminhos `/api`.
- Em produção, o FastAPI serve o build `frontend/dist`. Em desenvolvimento, o proxy do Vite encaminha `/api` ao backend; não introduza CORS sem uma necessidade arquitetural concreta.
- O deploy usa um único serviço Compose (`app`) e um Dockerfile multi-stage: Node compila o frontend; Python executa o app final. Preserve compatibilidade ARM64 e o worker Uvicorn único.

## Persistência e dados

- Use Alembic para toda alteração de schema; não dependa de `create_all()` para atualizar bancos existentes.
- SQLite deve manter WAL e `busy_timeout=5000`. Volumes devem montar a pasta inteira do banco para preservar os arquivos auxiliares WAL/SHM.
- Nunca copie o arquivo `.db` ativo com `cp`. Gere backups pela API `sqlite3.Connection.backup()` e documente como restaurá-los.
- Prazo sem valor significa “sem prazo”; não invente uma data para preencher o campo.
- O modelo separa três tipos: lembrete avulso, projeto e tarefa vinculada a projeto. Lembrete tem data obrigatória, hora opcional e pode ser recorrente. Projeto nunca tem prazo. Tarefa pode ter prazo opcional e só existe dentro de um projeto.
- Categorias começam vazias e pertencem somente aos lembretes; usuário ou IA podem criá-las. Excluir uma categoria remove o vínculo apenas dos lembretes, que passam a ficar “Sem categoria”. Projetos e tarefas de projeto não têm categoria; cada projeto tem cor própria.
- Projetos são tarefas principais sem prazo. Cada projeto pode ter tarefas e diretórios opcionais; diretórios só agrupam tarefas e não têm status, prazo, prioridade nem subdiretórios. Mover uma tarefa entre diretórios e a lista solta não é permitido: tarefas do projeto permanecem vinculadas ao projeto ao serem movidas entre diretórios. Marcar todas as tarefas vinculadas como concluídas conclui o projeto automaticamente; reabrir uma tarefa ou adicionar uma tarefa não concluída reabre o projeto. Arquivar é diferente de concluir: projetos arquivados saem do carrossel e da lista ativa, permanecem acessíveis para restauração e preservam as tarefas.
- Tarefas recorrentes têm ocorrências independentes e geração idempotente, protegida por unicidade `(rule_id, occurrence_date)`. Editar uma ocorrência não deve alterar a regra; editar uma regra deve preservar ocorrências concluídas e alterar somente as futuras não concluídas.
- O quadro contém somente tarefas iniciadas pelo usuário, com status “Em andamento” ou outras etapas do fluxo; uma tarefa de projeto sem prazo não entra nele até o botão Iniciar ser acionado. Tarefas com prazo podem continuar aparecendo conforme o filtro e o fluxo do quadro. O filtro por projeto mostra todas as tarefas vinculadas, independentemente do prazo, agrupadas pelo status atual.
- A tela inicial reúne captura, botão “Novo lembrete”, lista “Lembretes de hoje” e carrossel horizontal dos projetos não concluídos. O calendário é uma grade de lembretes, não de tarefas ou projetos, e não deve ter painel “Sem data”. Projetos concluídos ficam fora do carrossel, mas continuam na aba Projetos. Em telas largas o carrossel mostra três cartões inteiros e parte do próximo; em telas pequenas os cartões podem crescer e continuar rolando horizontalmente. A data atual do calendário deve ficar destacada e identificada como “Hoje”, e em telas pequenas o calendário pode rolar horizontalmente.
- O editor oferece conversão explícita entre lembrete e tarefa de projeto. Não converta tipos automaticamente a partir de campos vazios; faça essa mudança no serviço/modelo apenas por uma ação do usuário ou pela confirmação da prévia da captura.
- A interface deve ser responsiva: o quadro usa três colunas em telas largas, duas em tamanhos intermediários e uma em celulares; navegação, formulários, projetos e janelas devem caber e continuar utilizáveis em larguras estreitas.
- Tarefas não concluídas de prioridade alta podem ser remanejadas diariamente após vencer o prazo, preservando o horário; prioridades média e baixa permanecem atrasadas. Alterações manuais de prazo devem limpar o marcador de remanejamento automático.
- Datas relativas, fuso, cálculos, filtros, ordenação e resumos numéricos são determinísticos e pertencem ao código, não ao modelo.

## Segurança e configuração

- Nunca leia em voz alta, registre em logs, exponha em respostas ou grave no Git credenciais e valores sensíveis de `.env`. Não coloque chaves no frontend.
- `.env` é local e deve permanecer ignorado pelo Git. Mantenha apenas exemplos seguros em `.env.example`.
- A senha de login deve ser armazenada como hash Argon2 ou bcrypt, nunca em texto puro. Em Compose, hashes com `$` precisam de tratamento correto; valide com `docker compose config` sem divulgar valores do hash.
- A autenticação web usa cookie HttpOnly, SameSite=Lax e Secure sob HTTPS. A API também pode aceitar Bearer pela mesma dependência de autenticação.
- O Tailscale é a camada de rede de acesso. Não exponha a aplicação à internet pública. Se houver proxy HTTPS, configure corretamente os cabeçalhos de proxy confiável e cookies Secure.
- Não inclua tokens de calendário, cookies, senhas, cabeçalhos Authorization ou corpos sensíveis em logs, capturas de tela ou exemplos.

## Comportamento da IA de tarefas

- A integração de IA é exclusivamente no backend. Use `AI_BASE_URL`, `AI_API_KEY` e `AI_MODEL`; nunca compile esses valores no frontend.
- Uma chamada por captura, prompt curto, temperatura baixa, timeout explícito, limite generoso de saída e no máximo uma nova tentativa.
- Limite de entrada da captura: 4.000 caracteres, validado tanto na interface quanto no backend.
- Exija objeto raiz JSON (`{"tasks": [...]}`), limpe cercas Markdown e texto extra antes de validar com Pydantic. Trate resposta truncada e resposta inválida com erros claros; permita continuar manualmente sem IA.
- O modelo interpreta texto e sugere dados estruturados. O código valida os dados e executa toda regra determinística.
- A captura classifica cada item como lembrete, tarefa ou projeto. Categorias são sugeridas e persistidas somente para lembretes; uma categoria ainda pode servir como pista para nomear um projeto sugerido, mas não é vinculada ao projeto ou tarefa. Lembrete sem dia é agendado para hoje pelo código; projeto com data é corrigido para lembrete; tarefa sem projeto pode sugerir um projeto novo com o nome da categoria ou “Geral”, mas essa sugestão só vira persistência após confirmação explícita.
- Um objetivo amplo como “trabalhar no projeto X” deve ser apresentado como projeto sem prazo e sem subtarefas inventadas. A pessoa define e vincula as próximas tarefas manualmente.
- Sugestões de projeto e diretório da captura são apenas prévias; só crie ou vincule esses itens depois da confirmação explícita.
- Nunca dependa de resposta real do provedor nos testes unitários. Simule a integração; chamadas reais são testes manuais de diagnóstico e não devem exibir credenciais ou respostas sensíveis.

## Qualidade e validação

- Antes de editar, procure padrões existentes e leia os arquivos afetados. Faça mudanças cirúrgicas e preserve o estilo atual.
- Adicione ou atualize testes para o comportamento alterado. Prefira testes focados e execute também o build do frontend quando ele for afetado.
- Testes da API devem usar banco e credenciais isolados; não devem operar no banco persistente nem depender do `.env` pessoal.
- Verifique rotas, permissões, limites e erros no comportamento real, não somente se o código compila.
- Execute validações apropriadas antes de concluir:

  ```bash
  .venv/bin/python -m pytest
  cd frontend && npm run build
  docker compose config
  ```

  Execute apenas os comandos relevantes para a mudança; `docker compose config` é especialmente importante ao alterar Compose ou variáveis de ambiente.
- Não aplique correções automáticas abrangentes de dependências sem necessidade e sem explicar o impacto.
- Atualize o README em português quando houver mudança de comandos, configuração, fluxo ou comportamento visível para o usuário.
