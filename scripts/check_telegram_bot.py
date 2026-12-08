"""Diagnóstico manual da configuração do bot do Telegram (sem expor credenciais).

Uso:
  .venv/bin/python scripts/check_telegram_bot.py
"""

import asyncio
import sys

from backend.app.core.config import settings
from backend.app.services.telegram_bot import (
    TelegramAPIError,
    TelegramBotClient,
    parse_allowed_user_ids,
)


async def _run_check() -> int:
    token = settings.telegram_bot_token.strip()
    if not token:
        print("ERRO: TELEGRAM_BOT_TOKEN está vazio no .env.")
        return 1

    allowed_ids = parse_allowed_user_ids(settings.telegram_allowed_user_ids)
    if not allowed_ids:
        print("ERRO: TELEGRAM_ALLOWED_USER_IDS está vazio ou inválido no .env.")
        return 1

    print(f"Configuração local OK: {len(allowed_ids)} usuário(s) autorizado(s).")

    client = TelegramBotClient(
        token=token,
        poll_timeout_seconds=settings.telegram_poll_timeout_seconds,
    )
    try:
        bot_info = await client.get_me()
    except TelegramAPIError as error:
        print(f"ERRO ao conectar na Bot API do Telegram: {error}")
        return 1
    finally:
        await client.close()

    username = bot_info.get("username") or "sem-username"
    first_name = bot_info.get("first_name") or "Bot"
    print(f"Conexão com o Telegram OK: {first_name} (@{username}).")
    return 0


def main() -> None:
    raise SystemExit(asyncio.run(_run_check()))


if __name__ == "__main__":
    main()
