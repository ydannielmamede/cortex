import asyncio
import json
from pathlib import Path
import tempfile

from alembic import command as alembic_command
from alembic.config import Config as AlembicConfig
from fastapi.testclient import TestClient
import httpx
import pytest

import backend.app.api.v1.integrations as integrations_api
import backend.app.main as main_module
from backend.app.core.config import settings
from backend.app.db.session import Base, SessionLocal, engine
from backend.app.models.models import IntegrationConfig
from backend.app.services.ai_providers import (
    AIProviderError,
    ResolvedAIConfig,
    call_ai_provider,
    test_ai_connection as probe_ai_connection,
    validate_custom_base_url,
)
from backend.app.services.secret_vault import (
    SecretVaultError,
    decrypt_secret,
    encrypt_secret,
    mask_secret_hint,
    vault_status,
)
from backend.tests.conftest import PASSWORD

Base.metadata.create_all(bind=engine)


def _clear_integrations() -> None:
    integrations_api._rate_buckets.clear()
    db = SessionLocal()
    try:
        db.query(IntegrationConfig).delete(synchronize_session=False)
        db.commit()
    finally:
        db.close()


def _auth_client() -> TestClient:
    client = TestClient(main_module.app)
    response = client.post("/api/v1/auth/login", json={"password": PASSWORD})
    assert response.status_code == 200
    return client


def test_secret_vault_encrypt_decrypt_aad_and_tamper_protection(monkeypatch):
    monkeypatch.setattr(settings, "cortex_master_key", "super-dedicated-master-key-for-tests")
    secret = "sk-ant-api03-secret-value-9876"

    enc_1 = encrypt_secret(secret, "ai_anthropic")
    enc_2 = encrypt_secret(secret, "ai_anthropic")

    assert enc_1 != enc_2
    assert secret not in enc_1
    assert decrypt_secret(enc_1, "ai_anthropic") == secret
    assert decrypt_secret(enc_2, "ai_anthropic") == secret

    # Contexto (AAD) diferente não decifra
    with pytest.raises(SecretVaultError):
        decrypt_secret(enc_1, "ai_openai")

    # Adulteração no ciphertext falha na tag GCM
    parts = enc_1.split(":")
    tampered = f"{parts[0]}:{parts[1]}:{parts[2][:-2]}AA"
    with pytest.raises(SecretVaultError):
        decrypt_secret(tampered, "ai_anthropic")

    # Trocar a chave mestre impede decifrar com a chave antiga
    monkeypatch.setattr(settings, "cortex_master_key", "another-master-key")
    with pytest.raises(SecretVaultError):
        decrypt_secret(enc_1, "ai_anthropic")


def test_vault_status_and_secret_masking(monkeypatch):
    monkeypatch.setattr(settings, "cortex_master_key", "dedicated-key")
    status_master = vault_status()
    assert status_master["ready"] is True
    assert status_master["dedicated_master_key"] is True
    assert status_master["warning"] is None

    monkeypatch.setattr(settings, "cortex_master_key", "")
    monkeypatch.setattr(settings, "session_secret_key", "")
    status_fallback = vault_status()
    assert status_fallback["ready"] is True
    assert status_fallback["key_source"] == "password_hash"
    assert status_fallback["dedicated_master_key"] is False
    assert status_fallback["warning"] is not None

    assert mask_secret_hint("short") == "••••"
    assert mask_secret_hint("sk-proj-1234567890abcd") == "••••abcd"


def test_validate_custom_base_url_blocks_ssrf_and_invalid_schemes():
    assert validate_custom_base_url("https://openrouter.ai/api/v1/") == "https://openrouter.ai/api/v1"
    assert validate_custom_base_url("http://127.0.0.1:20128/v1") == "http://127.0.0.1:20128/v1"
    assert validate_custom_base_url("http://100.80.10.5:11434/v1") == "http://100.80.10.5:11434/v1"

    blocked_urls = [
        "",
        "file:///etc/passwd",
        "ftp://example.com/v1",
        "http://user:pass@example.com/v1",
        "http://169.254.169.254/latest/meta-data",
        "http://metadata.google.internal/computeMetadata/v1",
        "http://0.0.0.0:8000/v1",
        "https://example.com/v1?api_key=123",
    ]
    for bad_url in blocked_urls:
        with pytest.raises(AIProviderError):
            validate_custom_base_url(bad_url)


def test_ai_provider_adapters_for_claude_openai_and_gemini():
    recorded: list[dict] = []

    def make_client_factory(response_json: dict, status_code: int = 200):
        def handler(request: httpx.Request) -> httpx.Response:
            recorded.append(
                {
                    "url": str(request.url),
                    "headers": dict(request.headers),
                    "body": json.loads(request.content.decode("utf-8")),
                }
            )
            return httpx.Response(status_code, json=response_json)

        return lambda *, timeout: httpx.AsyncClient(
            transport=httpx.MockTransport(handler), timeout=timeout
        )

    # 1. Claude (Anthropic)
    claude_cfg = ResolvedAIConfig(
        provider="anthropic",
        base_url="https://api.anthropic.com",
        api_key="sk-ant-test-key",
        model="claude-sonnet-4-5",
        timeout_seconds=30.0,
        source="ui",
    )
    content, finish = asyncio.run(
        call_ai_provider(
            claude_cfg,
            "prompt",
            "Comprar leite",
            client_factory=make_client_factory(
                {"content": [{"type": "text", "text": '{"tasks":[]}'}], "stop_reason": "end_turn"}
            ),
        )
    )
    assert content == '{"tasks":[]}'
    assert finish == "end_turn"
    assert recorded[-1]["url"] == "https://api.anthropic.com/v1/messages"
    assert recorded[-1]["headers"]["x-api-key"] == "sk-ant-test-key"
    assert recorded[-1]["headers"]["anthropic-version"] == "2023-06-01"

    # 2. Gemini (Google AI) — chave somente no header, nunca na URL
    gemini_cfg = ResolvedAIConfig(
        provider="gemini",
        base_url="https://generativelanguage.googleapis.com",
        api_key="AIzaSy-test-key-secret",
        model="gemini-2.5-flash",
        timeout_seconds=30.0,
        source="ui",
    )
    content, finish = asyncio.run(
        call_ai_provider(
            gemini_cfg,
            "prompt",
            "Comprar leite",
            client_factory=make_client_factory(
                {
                    "candidates": [
                        {"content": {"parts": [{"text": '{"tasks":[]}'}]}, "finishReason": "STOP"}
                    ]
                }
            ),
        )
    )
    assert content == '{"tasks":[]}'
    assert finish == "STOP"
    assert recorded[-1]["url"] == "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent"
    assert "AIzaSy-test-key-secret" not in recorded[-1]["url"]
    assert recorded[-1]["headers"]["x-goog-api-key"] == "AIzaSy-test-key-secret"

    # 3. ChatGPT (OpenAI) + teste de conexão 401 sem vazar chave
    openai_cfg = ResolvedAIConfig(
        provider="openai",
        base_url="https://api.openai.com/v1",
        api_key="sk-openai-super-secret",
        model="gpt-4o-mini",
        timeout_seconds=30.0,
        source="ui",
    )
    ok, message = asyncio.run(
        probe_ai_connection(
            openai_cfg,
            client_factory=make_client_factory({"error": "invalid"}, status_code=401),
        )
    )
    assert ok is False
    assert "401" in message
    assert "sk-openai-super-secret" not in message


def test_integrations_api_auth_step_up_encryption_and_no_secret_leak():
    _clear_integrations()
    try:
        anonymous = TestClient(main_module.app)
        assert anonymous.get("/api/v1/integrations").status_code == 401

        client = _auth_client()
        secret_key = "sk-ant-api03-never-leak-this-9999"

        # Senha errada bloqueia escrita com 403
        wrong_pw = client.put(
            "/api/v1/integrations/ai/anthropic",
            json={
                "current_password": "senha-errada",
                "model": "claude-sonnet-4-5",
                "api_key": secret_key,
                "activate": True,
            },
        )
        assert wrong_pw.status_code == 403

        # Salvar Claude com senha correta
        saved = client.put(
            "/api/v1/integrations/ai/anthropic",
            json={
                "current_password": PASSWORD,
                "model": "claude-sonnet-4-5",
                "api_key": secret_key,
                "activate": True,
            },
        )
        assert saved.status_code == 200
        assert secret_key not in saved.text
        body = saved.json()
        assert body["ai"]["active_provider"] == "anthropic"
        claude_entry = next(p for p in body["ai"]["providers"] if p["provider"] == "anthropic")
        assert claude_entry["configured"] is True
        assert claude_entry["active"] is True
        assert claude_entry["source"] == "ui"
        assert claude_entry["secret_hint"] == "••••9999"

        # Confirma no banco SQLite que a chave está cifrada e não em texto puro
        db = SessionLocal()
        try:
            row = db.query(IntegrationConfig).filter(IntegrationConfig.key == "ai_anthropic").one()
            assert row.encrypted_secret is not None
            assert row.encrypted_secret.startswith("v1:")
            assert secret_key not in row.encrypted_secret
            assert secret_key not in row.config_json
            assert secret_key not in (row.secret_hint or "")
        finally:
            db.close()

        # GET nunca expõe a chave
        overview = client.get("/api/v1/integrations")
        assert overview.status_code == 200
        assert secret_key not in overview.text

        # Salvar também OpenAI sem perder Claude e alternar entre eles
        openai_key = "sk-openai-live-8888"
        saved_openai = client.put(
            "/api/v1/integrations/ai/openai",
            json={
                "current_password": PASSWORD,
                "model": "gpt-4o-mini",
                "api_key": openai_key,
                "activate": False,
            },
        )
        assert saved_openai.status_code == 200
        assert saved_openai.json()["ai"]["active_provider"] == "anthropic"

        switched = client.post(
            "/api/v1/integrations/ai/active",
            json={"current_password": PASSWORD, "provider": "openai"},
        )
        assert switched.status_code == 200
        assert switched.json()["ai"]["active_provider"] == "openai"

        # Remover OpenAI limpa o registro cifrado
        deleted = client.post(
            "/api/v1/integrations/ai/openai/delete",
            json={"current_password": PASSWORD},
        )
        assert deleted.status_code == 200
        openai_after = next(p for p in deleted.json()["ai"]["providers"] if p["provider"] == "openai")
        assert openai_after["configured"] is False
    finally:
        _clear_integrations()


def test_telegram_ui_save_triggers_hot_reload_and_test_endpoint(monkeypatch):
    _clear_integrations()
    events: list[str] = []

    class DummyClient:
        async def close(self):
            events.append("closed")

    class DummyBot:
        async def run_forever(self):
            events.append("started")
            try:
                await asyncio.sleep(60)
            except asyncio.CancelledError:
                events.append("cancelled")
                raise

    def fake_builder(cfg):
        if getattr(cfg, "telegram_bot_token", "") and getattr(cfg, "telegram_allowed_user_ids", ""):
            events.append(f"built:{cfg.telegram_allowed_user_ids}")
            return DummyClient(), DummyBot()
        return None

    monkeypatch.setattr(main_module, "build_telegram_bot_from_settings", fake_builder)

    async def fake_get_me(self):
        return {"id": 77, "first_name": "Cortex", "username": "meu_cortex_bot"}

    monkeypatch.setattr(integrations_api.TelegramBotClient, "get_me", fake_get_me)

    tg_secret = "123456789:TELEGRAM_SUPER_SECRET_TOKEN_7777"
    try:
        with TestClient(main_module.app) as client:
            assert client.post("/api/v1/auth/login", json={"password": PASSWORD}).status_code == 200

            # Testar token antes de salvar
            test_resp = client.post(
                "/api/v1/integrations/telegram/test",
                json={"bot_token": tg_secret},
            )
            assert test_resp.status_code == 200
            assert test_resp.json()["ok"] is True
            assert test_resp.json()["username"] == "meu_cortex_bot"
            assert tg_secret not in test_resp.text

            # Salvar e ativar dispara hot-reload
            put_resp = client.put(
                "/api/v1/integrations/telegram",
                json={
                    "current_password": PASSWORD,
                    "enabled": True,
                    "bot_token": tg_secret,
                    "allowed_user_ids": "123456, 789012",
                    "poll_timeout_seconds": 20,
                },
            )
            assert put_resp.status_code == 200
            assert tg_secret not in put_resp.text
            tg_data = put_resp.json()["telegram"]
            assert tg_data["enabled"] is True
            assert tg_data["source"] == "ui"
            assert tg_data["secret_hint"] == "••••7777"
            assert tg_data["runtime"]["state"] == "running"
            assert "built:123456, 789012" in events

            # Desativar para o bot imediatamente
            stop_resp = client.put(
                "/api/v1/integrations/telegram",
                json={
                    "current_password": PASSWORD,
                    "enabled": False,
                    "allowed_user_ids": "123456, 789012",
                },
            )
            assert stop_resp.status_code == 200
            assert stop_resp.json()["telegram"]["runtime"]["state"] == "stopped"
            assert "closed" in events
    finally:
        _clear_integrations()


def test_alembic_migration_20261208_15_upgrades_and_downgrades_cleanly(monkeypatch):
    with tempfile.TemporaryDirectory() as tmpdir:
        db_file = Path(tmpdir) / "migration_check.db"
        monkeypatch.setattr(settings, "database_url", f"sqlite:///{db_file}")
        alembic_cfg = AlembicConfig("alembic.ini")
        alembic_cfg.set_main_option("sqlalchemy.url", f"sqlite:///{db_file}")

        alembic_command.upgrade(alembic_cfg, "head")
        alembic_command.downgrade(alembic_cfg, "20261208_14")
        alembic_command.upgrade(alembic_cfg, "head")


def test_capture_preview_uses_active_claude_provider_from_vault(monkeypatch):
    import backend.app.services.ai_capture as ai_capture_module

    _clear_integrations()
    captured_request: dict = {}

    def handler(request: httpx.Request) -> httpx.Response:
        captured_request["url"] = str(request.url)
        captured_request["x_api_key"] = request.headers.get("x-api-key")
        return httpx.Response(
            200,
            json={
                "content": [
                    {
                        "type": "text",
                        "text": '{"tasks":[{"title":"Revisar contrato","priority":"média","item_type":"reminder"}]}',
                    }
                ],
                "stop_reason": "end_turn",
            },
        )

    real_async_client = httpx.AsyncClient
    monkeypatch.setattr(
        ai_capture_module.httpx,
        "AsyncClient",
        lambda *, timeout: real_async_client(transport=httpx.MockTransport(handler), timeout=timeout),
    )

    try:
        client = _auth_client()
        save_resp = client.put(
            "/api/v1/integrations/ai/anthropic",
            json={
                "current_password": PASSWORD,
                "model": "claude-sonnet-4-5",
                "api_key": "sk-ant-capture-vault-5555",
                "activate": True,
            },
        )
        assert save_resp.status_code == 200

        preview_resp = client.post(
            "/api/v1/capture/preview",
            json={"text": "Me lembra de revisar contrato hoje"},
        )
        assert preview_resp.status_code == 200
        assert preview_resp.json()["tasks"][0]["title"] == "Revisar contrato"
        assert captured_request["url"] == "https://api.anthropic.com/v1/messages"
        assert captured_request["x_api_key"] == "sk-ant-capture-vault-5555"
    finally:
        _clear_integrations()
