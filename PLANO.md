# Plano: ordenação manual persistente no Quadro

## Diagnóstico

### Causa confirmada

- O Quadro usa `@dnd-kit/core` (`DndContext`, `useDraggable` e `useDroppable`), não um componente de lista ordenável. Os cards são arrastáveis e as colunas são os destinos; o ponto de soltura entre cards não é armazenado.
- `GET /api/v1/tasks` retorna tarefas em `created_at DESC`. O Quadro filtra essa resposta por status, prazo, projeto e categoria e renderiza a sequência resultante. Os `.sort()` encontrados em `main.jsx` servem a outras telas/rotinas, não definem a ordem manual dos cards do Quadro.
- `handleDragEnd` em `frontend/src/main.jsx` resolve somente mudança de status/categoria usando `resolveBoardDrop` e envia um `PATCH /api/v1/tasks/{id}`. Se status e categoria não mudaram, o drop é ignorado. O servidor não recebe vizinhos nem posição.
- Portanto, hoje não há informação de posição persistida no modelo `Task`; após recarregar ou consultar de outro dispositivo, a API volta à ordenação por data de criação.
- A ordem inicial da migração deve refletir a resposta atual da API (`created_at DESC`) dentro de cada status. A vista por categoria é um subconjunto da mesma sequência.

### Persistência e migrações

- A persistência é SQLite, acessada por SQLAlchemy 2.x em `backend/app/db/session.py`; o modelo `Task` está em `backend/app/models/models.py`. SQLite já usa WAL e `busy_timeout=5000`.
- As migrações são Alembic em `migrations/versions/`, encadeadas por `revision`/`down_revision`. O comando local documentado é `alembic upgrade head`; o entrypoint do contêiner também executa esse comando ao iniciar.
- Os testes da API isolam o banco em um arquivo temporário SQLite via `backend/tests/conftest.py`.

### Escopo atual de recorrências

As ocorrências são linhas `TaskOccurrence` geradas a partir de uma `RecurrenceRule` e aparecem no calendário. Elas não são registros `Task` e não entram em `GET /api/v1/tasks`, portanto hoje não são cards do Quadro. O plano fará novos registros `Task` (inclusive os confirmados pela captura com IA) começarem no fim da coluna; não mudará a representação das ocorrências no calendário.

## Compatibilidade do arraste por categoria

Na vista “Agrupar por categoria”, soltar um card em outra categoria atualmente altera `category_id` por meio de `resolveBoardDrop`. O endpoint solicitado especifica somente `status`, `antes_id` e `depois_id`; com esses dados, o servidor não consegue identificar uma nova categoria, especialmente quando a coluna de destino está vazia.

Para preservar o comportamento existente, o plano prevê estender o corpo do endpoint com `category_id` opcional. A ausência do campo mantém o contrato descrito para movimentações por status; quando informado, status, categoria e ordem serão atualizados na mesma transação. Esta extensão é aditiva e evita desativar a mudança de categoria que já ocorre por arraste.

## Arquivos previstos

### Backend

- `migrations/versions/20261204_08_task_order.py` — adicionar o campo de ordem e preencher os registros existentes pela sequência atual, em passos de 1000 por status.
- `backend/app/models/models.py` — mapear o novo campo no modelo `Task`.
- `backend/app/schemas/schemas.py` — definir o corpo validado para mover tarefa e, se aprovado, incluir categoria de destino.
- `backend/app/services/task_ordering.py` — centralizar o cálculo de posição, inclusão no fim da coluna, leitura da ordem da coluna e renumeração atômica.
- `backend/app/api/v1/tasks.py` — ordenar a listagem do Quadro por ordem, adicionar `PATCH /tasks/{id}/mover`, e fazer mudanças de status fora do drag enviarem a tarefa ao fim da coluna de destino.
- `backend/app/api/v1/projects.py` — iniciar tarefas de projeto/diretório no fim da coluna correspondente.
- `backend/app/api/v1/capture.py` — iniciar tarefas e projetos criados pela confirmação da captura no fim da coluna correspondente.
- `backend/tests/test_task_ordering.py` (novo) — testar o cálculo e as operações de movimentação no banco de teste.

### Frontend e documentação

- `frontend/src/main.jsx` — seletor Manual/Prazo/Prioridade; vizinhos calculados a partir da lista visível; chamada do endpoint; atualização otimista com reversão e aviso; marcador do ponto de soltura; ativação por toque de 250 ms.
- `frontend/src/boardDropActions.js` e `frontend/src/boardDropActions.test.js` — suportar a determinação de vizinhos/posição e cobrir drops sem mudança e drops entre colunas.
- `frontend/src/styles.css` — estilos estritamente necessários ao indicador de soltura e à dica do modo de ordenação.
- `README.md` — registrar o novo comportamento e os modos de ordenação do Quadro.

Não estão previstos novos pacotes, mudanças no Compose, deploy, alterações do painel unificado de edição ou mudanças em outras telas.

## Etapas de execução

Cada etapa abaixo será concluída e validada antes do commit indicado. Não haverá commit nesta etapa de diagnóstico.

### 1. Persistir e migrar a ordem existente

**Mudanças:** criar a revisão Alembic encadeada após `20261202_07`; adicionar o campo numérico ao modelo; preencher a ordem existente segundo `created_at DESC`, agrupada por status e espaçada em 1000; incluir tie-breaker estável para datas iguais.

**Critério de conclusão:** a migração sobe e desce; todas as tarefas existentes recebem ordem; a sequência inicial do Quadro continua equivalente à sequência atual após a migração.

**Como testar:** aplicar `alembic upgrade head` em banco temporário e validar a migração com tarefas em mais de um status e datas repetidas; executar os testes de migração/modelo aplicáveis.

**Commit:** `feat: persist task board order`

### 2. Implementar cálculo e API de movimentação

**Mudanças:** criar o serviço de ordenação e endpoint autenticado `PATCH /api/v1/tasks/{id}/mover`; calcular posição no servidor usando IDs dos vizinhos; usar o vizinho restante caso o outro tenha desaparecido; enviar ao fim se nenhum existir; renumerar a coluna completa em passos de 1000 quando a distância for menor que `0.0001`, na mesma transação; devolver IDs ordenados. O corpo inclui `category_id` opcional para preservar o arraste entre categorias. Fazer a listagem usada pelo Quadro retornar `ordem ASC`. Garantir que criações e mudanças de status fora do drag vão ao fim da coluna de destino.

**Critério de conclusão:** meio, início, fim e coluna vazia produzem as posições previstas; vizinhos obsoletos são tratados conforme definido; status e ordem são persistidos juntos; a renumeração é atômica; tarefas da API ficam ordenadas por `ordem ASC`.

**Como testar:** testes automatizados para cálculo (incluindo limiar/renumeração), endpoint (ordem/status na mesma operação, vizinho inexistente e categoria opcional), criação e mudança de status; executar `.venv/bin/python -m pytest` após os testes focados.

**Commit:** `feat: add transactional task move endpoint`

### 3. Conectar o Quadro à movimentação manual

**Mudanças:** em modo Manual, preservar a sequência recebida do backend; descobrir vizinhos pela sequência renderizada da coluna, respeitando o filtro ativo; não enviar requisição ao soltar no mesmo lugar; aplicar o retorno ordenado do servidor à atualização otimista; reverter a posição e avisar em caso de falha. Acrescentar o seletor de ordenação e os modos por prazo/prioridade. Nos modos não manuais, impedir reordenação dentro da coluna, mas continuar permitindo mudança de status ao soltar em outra coluna. Exibir indicador de posição e ajustar o sensor de toque do Quadro de 200 para aproximadamente 250 ms.

**Critério de conclusão:** a posição visual segue o local de soltura em modo Manual; a ordem permanece após recarga porque é salva pelo servidor; erro restaura a ordem anterior e avisa; os outros modos ordenam apenas para exibição e respeitam a regra de não reordenar dentro da coluna; arrastar entre status continua funcionando; o filtro de categoria é respeitado; toque longo não bloqueia a rolagem antes de ativar.

**Como testar:** testes focados de helpers de drop; `cd frontend && npm test -- --run` (ou execução dos arquivos focados disponíveis), `npm run lint` e `npm run build`; conferir manualmente no computador e celular.

**Commit:** `feat: add manual ordering controls to board`

### 4. Documentar o uso

**Mudanças:** atualizar o README em português com a ordenação Manual/Prazo/Prioridade, persistência entre dispositivos e o comportamento de arraste.

**Critério de conclusão:** documentação descreve o comportamento entregue sem alterar comandos ou configuração de deploy.

**Como testar:** revisão textual; sem testes automatizados esperados para documentação.

**Commit:** `docs: explain board ordering modes`

## Critérios finais de aceitação

- Arrastar entre dois cards e recarregar com F5 mantém a posição.
- Outro dispositivo vê a mesma ordem.
- Arrastar para coluna vazia e para o fim funciona.
- Arrastar com filtro de categoria ativo usa os vizinhos visíveis corretos.
- No celular, o arrasto inicia após cerca de 250 ms e não atrapalha a rolagem.
- Reordenação muito próxima aciona renumeração sem colisões; as mudanças de ordem e status são transacionais.
- Não são alterados Compose, deploy, bibliotecas ou o painel de edição unificado.
