"""Inicialização do contêiner: migra o banco e inicia um único worker Uvicorn."""

import os
import subprocess


if __name__ == "__main__":
    subprocess.run(["alembic", "upgrade", "head"], check=True)

    command = [
        "uvicorn",
        "backend.app.main:app",
        "--host",
        "0.0.0.0",
        "--port",
        "8000",
        "--workers",
        "1",
        # Aceita cabeçalhos de um proxy confiável como o Tailscale Serve.
        "--proxy-headers",
        "--forwarded-allow-ips",
        os.environ.get("FORWARDED_ALLOW_IPS", "127.0.0.1"),
    ]
    raise SystemExit(subprocess.call(command))
