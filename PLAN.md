# Projeto: Agendador de tarefas com IA (estilo Microsoft Planner)

## Objetivo
Construir uma aplicação web de gerenciamento de tarefas, parecida com o Microsoft Planner, em que uma IA organiza as tarefas por mim. Hoje as minhas tarefas estão só na minha cabeça: quero despejar tudo em texto livre e a IA transforma em tarefas organizadas. Depois, sempre que surgir uma tarefa nova, a IA categoriza e preenche os campos. Uso pessoal, um único usuário (eu).

## Sobre mim (importante para o jeito de trabalhar)
- Estou aprendendo Python e desenvolvimento web. Sou iniciante em Docker e em deploy.
- Para cada elemento que você configurar (Dockerfile, docker-compose.yml, variáveis de ambiente, comandos), explique o que ele faz, linha a linha ou bloco a bloco, com comentários nos próprios arquivos e um resumo didático no fim de cada etapa. Não entregue só o código.
- Antes de escrever código, apresente o plano e a estrutura de pastas e espere eu aprovar. Depois construa em etapas pequenas e, ao fim de cada uma, diga como testar:
  1. Backend, banco e login.
  2. Captura com IA (despejo de texto e prévia).
  3. Front-end com captura, prévia, quadro e resumo do dia.
  4. Docker Compose (um único contêiner) rodando no Raspberry Pi.
  5. Recorrência e calendário.
- As etapas 1 a 4 devem entregar um app já utilizável. Só comece a etapa 5 depois que eu confirmar que as anteriores funcionam.

## Stack
- Backend: FastAPI (Python), rodando com uvicorn e UM único worker (suficiente para uso pessoal). SQLite como banco. SQLAlchemy 2.x com migrações (Alembic). Validação com Pydantic.
- Front-end separado: React com Vite, em uma pasta própria do repositório. Bibliotecas sugeridas (pode propor alternativas e explicar): dnd-kit para arrastar e soltar; date-fns para datas. Escolha o jeito mais simples de estilizar (CSS próprio ou Tailwind) e explique a escolha.
- SEM nginx: o próprio FastAPI entrega o build do React. Toda a API fica sob o prefixo /api/v1; os arquivos estáticos do build são servidos pelo FastAPI (StaticFiles) e qualquer caminho que não seja /api e não seja um arquivo existente deve devolver o index.html (para o roteamento do React funcionar ao recarregar a página). Garanta que as rotas da API tenham prioridade sobre o fallback. Explique como isso funciona e a ordem de registro das rotas.
- Deploy: Docker e docker compose no Raspberry Pi (ARM64; conferir que todas as imagens têm versão arm64). UM serviço só, "app", construído por um Dockerfile de duas fases (multi-stage): a primeira fase usa Node para gerar o build do React; a segunda usa uma imagem Python enxuta, instala o backend e copia o build para dentro dela. Explique cada fase e por que o Node não fica na imagem final. Avise se o build do front-end for pesado para a memória do Pi e sugira alternativas (por exemplo, construir a imagem em outra máquina com buildx).
- Como o front e a API respondem na mesma origem, o login por cookie funciona direto e não é preciso configurar CORS. Para desenvolver localmente, o servidor de desenvolvimento do Vite deve repassar /api para o backend (proxy), mantendo o mesmo comportamento.
- Acesso: somente por mim, pelo celular e pelo computador, via Tailscale. Não expor para a internet pública. Deixe a porta de escuta configurável e explique como acessar pelo endereço Tailscale do Pi. Se for usar HTTPS com tailscale serve (que age como proxy na frente do app), explique o que configurar no uvicorn para que ele reconheça o esquema https (cabeçalhos de proxy).
- Deixe a arquitetura pronta para, no futuro, colocar um proxy reverso (como o nginx) na frente, caso eu queira HTTPS próprio ou mais serviços, sem reescrever o app.

## Banco de dados (SQLite)
- Ativar o modo WAL (PRAGMA journal_mode=WAL) e busy_timeout de 5000 ms em toda conexão (via evento de conexão do SQLAlchemy), já na etapa 1, para evitar o erro "database is locked" quando a rotina interna, a interface e clientes futuros escreverem ao mesmo tempo. Explique o que é o WAL.
- O volume do Docker deve ser a PASTA do banco (ex.: /data), não só o arquivo, porque o WAL cria arquivos auxiliares ao lado dele.
- Backup: NUNCA copiar o .db com cp enquanto o contêiner roda. Criar um script de backup que use a API de backup do módulo sqlite3 do Python (a imagem slim normalmente não tem o comando sqlite3), gravando em uma pasta de backups. Documentar também como restaurar.

## Autenticação
- Login de usuário único: senha definida no .env (guardar só o hash, com argon2 ou bcrypt). Como front e API estão na mesma origem, use cookie HttpOnly com SameSite=Lax (e Secure quando houver HTTPS) para a interface web, sem guardar token no localStorage.
- No mesmo ponto de verificação do FastAPI (dependency), aceitar também o cabeçalho Authorization: Bearer <API_TOKEN> para os clientes futuros (Telegram, WhatsApp, terminal).
- Cuidado com o caractere $ nos hashes: o docker compose interpreta $ como variável. No .env, coloque o valor do hash entre ASPAS SIMPLES (aspas duplas não resolvem) ou escape com $$, e valide com "docker compose config". Explique esse problema no plano, porque ele causa erros de login difíceis de depurar.
- O Tailscale é a primeira camada de proteção; o login é a segunda.

## Uso da IA
- A IA é o modelo gpt-oss-120b, acessado pelo meu 9router (proxy compatível com a API da OpenAI, caminho /v1). Use as variáveis de ambiente AI_BASE_URL, AI_API_KEY e AI_MODEL, lidas só pelo backend. Crie .env.example com valores de exemplo, coloque .env no .gitignore e NUNCA coloque a chave no front-end nem no repositório.
- Não sobrecarregue o modelo: UMA chamada por captura (não uma por tarefa), prompts curtos, temperatura baixa, timeout e no máximo uma nova tentativa. Se o provedor suportar, usar esforço de raciocínio baixo.
- Limite de entrada: a caixa de despejo aceita no máximo 4.000 caracteres (validar no front e no backend). Se eu tiver mais, mostrar uma mensagem pedindo para dividir em partes.
- Limite de saída: o gpt-oss é um modelo de raciocínio e os tokens de raciocínio costumam contar no limite de saída, então defina um max_tokens folgado (ex.: 4.000) e trate o caso de resposta cortada (finish_reason "length") com mensagem clara, sem quebrar o app.
- Contrato de resposta: peça SEMPRE um objeto raiz, como {"tasks": [...]}, nunca uma lista solta. Tente usar response_format (json_schema ou json_object) se o 9router aceitar, mas NÃO dependa disso: antes de validar, limpe cercas de markdown (```json ... ```) e texto extra ao redor, depois valide com Pydantic. Se for inválido, tente de novo uma vez; se continuar falhando, mostre erro claro e permita preencher a tarefa manualmente. O app deve continuar útil sem a IA.
- Divisão de responsabilidades: o modelo SÓ interpreta texto livre e devolve dados estruturados (e, opcionalmente, escreve o texto do resumo). TUDO que é determinístico roda no código do Raspberry Pi, não no modelo: cálculo de datas, regras de recorrência, comparação de categorias, filtros, ordenação, contagens, resumo numérico, calendário e banco.
- Envie ao modelo, em cada chamada: a data de hoje, o fuso horário (padrão America/Belem, configurável), a lista de categorias existentes e o schema esperado. O modelo devolve datas relativas já interpretadas ("sexta", "amanhã") em formato ISO, e o código valida.

## Campos de uma tarefa
Título, descrição/notas, categoria, prioridade (baixa, média, alta), prazo (data e hora opcional), tempo estimado (minutos), status (A fazer, Em andamento, Concluído), subtarefas (checklist), regra de recorrência (opcional) e datas de criação/conclusão. A IA preenche categoria, prioridade, prazo, tempo estimado e subtarefas (quando a tarefa for grande, divide em subtarefas).

## Categorias
- Lista inicial fixa: Faculdade, SENAC, Projetos pessoais, Casa, Treino, Finanças, Saúde (cada uma com cor).
- Se uma tarefa não encaixar em nenhuma, a IA pode propor uma categoria nova. Antes de criar, o código compara o nome com as existentes (sem acento, maiúsculas, singular/plural e similaridade) e reaproveita a existente se for parecida demais (ex.: "Estudo" vs "Estudos"). A categoria nova só passa a existir quando eu confirmar a prévia.

## Captura (tela de despejo)
- Uma caixa de texto grande onde eu escrevo ou colo tudo, do jeito bagunçado que vier, e um botão "Organizar com IA". Também deve haver um jeito rápido de adicionar uma única tarefa; o fluxo é o mesmo.
- SEMPRE mostrar uma prévia antes de salvar: lista das tarefas separadas, com todos os campos editáveis (editar, remover, trocar categoria). Nada é salvo sem eu confirmar.

## Visões
1. Quadro estilo Planner com cartões arrastáveis. Deve alternar entre agrupar por status (A fazer / Em andamento / Concluído) e agrupar por categoria, com um botão simples. No celular, arrastar é incômodo: cada cartão deve ter também um menu rápido para mudar status e categoria com um toque, sem depender do arrastar e soltar. Ao usar o dnd-kit, configure o toque para não brigar com a rolagem (atraso de ativação ou alça de arrastar).
2. Resumo: um botão "Resumo" que, ao clicar, mostra o resumo do dia: tarefas de hoje, atrasadas, próximas, de prioridade alta e o tempo estimado total de hoje. Os números vêm do código. O texto opcional escrito pela IA é um botão separado, com cache para não chamar o modelo à toa.
3. Calendário (etapa 5): grade de mês e de semana feita com date-fns, mostrando as tarefas nos dias de prazo, inclusive as recorrentes. Não precisa arrastar por horário. Prefira essa grade simples e leve em vez do FullCalendar, a menos que você justifique bem o contrário.

## Tarefas recorrentes (etapa 5)
- Tenho tarefas que se repetem, por exemplo academia todos os dias da semana. Suporte: diária, dias da semana específicos, semanal, mensal e a cada N dias.
- Cada ocorrência é independente: concluir a de hoje não afeta a de amanhã. Guarde a regra e gere as ocorrências em uma janela à frente (por exemplo, 60 dias). As concluídas ficam como histórico.
- A geração deve ser IDEMPOTENTE: restrição UNIQUE(regra_id, data_da_ocorrência) no banco, para nunca duplicar. Execute a verificação na inicialização da API, uma vez por dia (tarefa assíncrona no ciclo de vida do FastAPI, com um único worker) e também quando uma regra for criada ou editada. Assim, se o Pi ficar desligado na hora marcada, nenhum dia é perdido.
- Regras de edição: editar uma ocorrência altera SOMENTE aquela ocorrência; editar a regra afeta só as ocorrências futuras ainda não concluídas.
- A captura deve entender textos como "academia todo dia" e já preencher a regra na prévia.

## Preparação para o futuro (NÃO implementar agora, só deixar a arquitetura pronta)
- Captura por Telegram, WhatsApp e terminal: coloque a lógica de negócio numa camada de serviços separada, exponha uma API REST versionada (/api/v1) e faça o endpoint de captura reutilizável por qualquer cliente. O resumo do dia também deve ser reutilizável para ser enviado por mensagem no futuro.
- Servidor CalDAV para ver as tarefas no calendário do celular: apenas modele os dados de prazo e recorrência de forma compatível com eventos de calendário (datas em UTC com fuso guardado).
- Sem lembretes ativos nem notificações por enquanto.

## Qualidade
- Testes com pytest para: recorrência (incluindo a idempotência da geração), datas relativas, comparação de categorias, limpeza e validação da resposta da IA (cercas de markdown, objeto raiz, JSON cortado), regras de edição de ocorrências e o fallback do index.html sem atrapalhar as rotas /api. A IA deve ser simulada nos testes, sem chamar a API de verdade.
- README em português com: como subir (docker compose up --build), como configurar o .env (incluindo o cuidado com o $ no hash), como acessar pelo Tailscale, como rodar em modo de desenvolvimento (Vite + backend) e como fazer backup e restaurar o banco.
- Healthcheck no contêiner, logs legíveis e erros da IA tratados sem derrubar o app.
