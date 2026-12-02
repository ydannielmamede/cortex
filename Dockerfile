# --- Fase 1: frontend ---
# Node é necessário apenas para transformar React/Vite em arquivos estáticos.
FROM node:22-bookworm-slim AS frontend-builder

WORKDIR /frontend

# Copiamos primeiro os manifestos para aproveitar o cache de dependências.
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci

# Copiamos o código e geramos a pasta frontend/dist.
COPY frontend/ ./
RUN npm run build

# --- Fase 2: aplicação final ---
# A imagem Python enxuta recebe apenas backend e arquivos compilados do frontend.
FROM python:3.13-slim AS runtime

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app

# Instala ferramentas mínimas necessárias ao uvicorn e à migração SQLite.
COPY pyproject.toml README.md ./
COPY backend ./backend
COPY migrations ./migrations
COPY alembic.ini ./alembic.ini
COPY scripts ./scripts

# Copia o frontend compilado sem instalar Node na imagem final.
COPY --from=frontend-builder /frontend/dist ./frontend/dist

RUN pip install --no-cache-dir --upgrade pip setuptools wheel \
    && pip install --no-cache-dir --editable .

# Estruturas persistentes: /data guarda DB/WAL e /backups guarda cópias SQLite.
RUN mkdir -p /data /backups

COPY docker-entrypoint.py ./docker-entrypoint.py

EXPOSE 8000

# O healthcheck usa apenas Python, pois a imagem slim não inclui curl.
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/v1/health', timeout=3)" || exit 1

ENTRYPOINT ["python", "docker-entrypoint.py"]
