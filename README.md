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

## Captura por IA

A Etapa 2 expõe `POST /api/v1/capture/preview`. Configure `AI_BASE_URL`, `AI_API_KEY` e `AI_MODEL` no `.env`; estes valores são usados apenas pelo backend.

O endpoint aceita no máximo 4.000 caracteres e exige autenticação. Ele cria uma prévia em memória: nenhum resultado é salvo até o frontend confirmar em uma etapa posterior.

## Banco e backup

O SQLite usa WAL e `busy_timeout=5000`. Os arquivos auxiliares ficam na mesma pasta que o banco, por isso o volume Docker deve ser `/data`, não o arquivo isolado.

Nunca use `cp` no `.db` enquanto o aplicativo roda. A cópia consistente usa a API de backup do Python:

```bash
python scripts/backup_database.py
```

Para restaurar, pare o aplicativo, substitua `data/cortex.db` pelo arquivo de backup e reinicie.