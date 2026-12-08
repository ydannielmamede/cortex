from dataclasses import dataclass
import ipaddress
import json
from typing import Any
from urllib.parse import urlparse

import httpx

OPENAI_BASE_URL = "https://api.openai.com/v1"
ANTHROPIC_BASE_URL = "https://api.anthropic.com"
GEMINI_BASE_URL = "https://generativelanguage.googleapis.com"
ANTHROPIC_VERSION = "2023-06-01"

AI_PROVIDER_CATALOG: dict[str, dict[str, Any]] = {
    "openai": {
        "label": "ChatGPT (OpenAI)",
        "fixed_base_url": OPENAI_BASE_URL,
        "default_model": "gpt-4o-mini",
        "suggested_models": ["gpt-4o-mini", "gpt-4.1-mini", "gpt-4.1", "gpt-5-mini"],
        "requires_base_url": False,
        "docs_hint": "Crie uma chave em platform.openai.com/api-keys.",
    },
    "anthropic": {
        "label": "Claude (Anthropic)",
        "fixed_base_url": ANTHROPIC_BASE_URL,
        "default_model": "claude-sonnet-4-5",
        "suggested_models": ["claude-sonnet-4-5", "claude-haiku-4-5", "claude-3-5-sonnet-latest"],
        "requires_base_url": False,
        "docs_hint": "Crie uma chave em console.anthropic.com/settings/keys.",
    },
    "gemini": {
        "label": "Gemini (Google AI)",
        "fixed_base_url": GEMINI_BASE_URL,
        "default_model": "gemini-2.5-flash",
        "suggested_models": ["gemini-2.5-flash", "gemini-2.5-pro", "gemini-2.0-flash"],
        "requires_base_url": False,
        "docs_hint": "Crie uma chave em aistudio.google.com/apikey.",
    },
    "custom": {
        "label": "Personalizado (OpenAI-compatível)",
        "fixed_base_url": None,
        "default_model": "gpt-oss-120b",
        "suggested_models": ["gpt-oss-120b"],
        "requires_base_url": True,
        "docs_hint": "Para 9router, Ollama, LM Studio, OpenRouter ou qualquer endpoint /v1 compatível.",
    },
}

_BLOCKED_HOSTNAMES = {
    "metadata.google.internal",
    "metadata.goog",
    "instance-data",
}


class AIProviderError(Exception):
    """Erro de configuração ou comunicação com o provedor de IA."""


class UnreadableProviderResponseError(AIProviderError):
    """Resposta HTTP recebida, porém sem conteúdo JSON legível ou truncada."""


@dataclass(frozen=True)
class ResolvedAIConfig:
    provider: str
    base_url: str
    api_key: str
    model: str
    timeout_seconds: float
    source: str  # "ui" | "env"


def validate_custom_base_url(raw_url: str) -> str:
    cleaned = raw_url.strip().rstrip("/")
    if not cleaned:
        raise AIProviderError("Informe a URL base do provedor personalizado.")

    parsed = urlparse(cleaned)
    if parsed.scheme not in {"http", "https"}:
        raise AIProviderError("A URL base deve começar com http:// ou https://.")
    if not parsed.hostname:
        raise AIProviderError("A URL base precisa ter um endereço válido.")
    if parsed.username or parsed.password:
        raise AIProviderError("Não inclua usuário ou senha diretamente na URL.")
    if parsed.query or parsed.fragment:
        raise AIProviderError("A URL base não deve conter parâmetros de consulta ou fragmentos.")

    host = parsed.hostname.lower()
    if host in _BLOCKED_HOSTNAMES:
        raise AIProviderError("Endereço bloqueado por segurança.")

    try:
        ip = ipaddress.ip_address(host)
    except ValueError:
        ip = None

    if ip is not None and (ip.is_link_local or ip.is_multicast or ip.is_unspecified):
        raise AIProviderError("Endereço IP bloqueado por segurança (link-local/metadados).")

    return cleaned


def _build_openai_payload(config: ResolvedAIConfig, prompt: str, text: str) -> dict[str, Any]:
    payload: dict[str, Any] = {
        "model": config.model,
        "messages": [{"role": "user", "content": prompt + "\nTexto: " + text}],
        "temperature": 0.1,
        "max_tokens": 4000,
        "response_format": {"type": "json_object"},
        "stream": False,
    }
    if config.provider == "custom":
        payload["reasoning_effort"] = "low"
    return payload


async def _call_openai_compatible(
    config: ResolvedAIConfig,
    prompt: str,
    text: str,
    *,
    client_factory: Any = httpx.AsyncClient,
) -> tuple[str, str | None]:
    headers = {"Authorization": f"Bearer {config.api_key}"}
    payload = _build_openai_payload(config, prompt, text)
    url = config.base_url.rstrip("/") + "/chat/completions"

    try:
        async with client_factory(timeout=config.timeout_seconds) as client:
            result = await client.post(url, headers=headers, json=payload)
    except httpx.HTTPError as error:
        raise AIProviderError("Falha de comunicação com o provedor de IA.") from error

    if result.status_code >= 400:
        raise AIProviderError(f"O provedor de IA respondeu com erro HTTP {result.status_code}.")

    try:
        body = result.json()
        choice = body.get("choices", [{}])[0]
        content = choice.get("message", {}).get("content", "")
        finish_reason = choice.get("finish_reason")
    except (json.JSONDecodeError, AttributeError, IndexError, TypeError, ValueError) as error:
        raise UnreadableProviderResponseError("A resposta do provedor não contém JSON legível.") from error

    if not isinstance(content, str) or not content.strip():
        raise UnreadableProviderResponseError("A IA não devolveu conteúdo JSON.")
    return content, finish_reason


async def _call_anthropic(
    config: ResolvedAIConfig,
    prompt: str,
    text: str,
    *,
    client_factory: Any = httpx.AsyncClient,
) -> tuple[str, str | None]:
    headers = {
        "x-api-key": config.api_key,
        "anthropic-version": ANTHROPIC_VERSION,
        "content-type": "application/json",
    }
    payload = {
        "model": config.model,
        "max_tokens": 4000,
        "temperature": 0.1,
        "system": "Responda exclusivamente com um objeto JSON válido seguindo exatamente o formato solicitado.",
        "messages": [{"role": "user", "content": prompt + "\nTexto: " + text}],
    }
    url = f"{ANTHROPIC_BASE_URL}/v1/messages"

    try:
        async with client_factory(timeout=config.timeout_seconds) as client:
            result = await client.post(url, headers=headers, json=payload)
    except httpx.HTTPError as error:
        raise AIProviderError("Falha de comunicação com a API da Anthropic (Claude).") from error

    if result.status_code >= 400:
        raise AIProviderError(f"A API da Anthropic respondeu com erro HTTP {result.status_code}.")

    try:
        body = result.json()
        blocks = body.get("content") or []
        text_parts = [
            block.get("text", "")
            for block in blocks
            if isinstance(block, dict) and block.get("type") == "text"
        ]
        content = "\n".join(part for part in text_parts if part).strip()
        stop_reason = body.get("stop_reason")
    except (json.JSONDecodeError, AttributeError, TypeError, ValueError) as error:
        raise UnreadableProviderResponseError("A resposta do Claude não contém JSON legível.") from error

    if not content:
        raise UnreadableProviderResponseError("O Claude não devolveu conteúdo JSON.")
    finish_reason = "length" if stop_reason == "max_tokens" else stop_reason
    return content, finish_reason


async def _call_gemini(
    config: ResolvedAIConfig,
    prompt: str,
    text: str,
    *,
    client_factory: Any = httpx.AsyncClient,
) -> tuple[str, str | None]:
    headers = {
        "x-goog-api-key": config.api_key,
        "content-type": "application/json",
    }
    model_path = config.model.strip()
    if model_path.startswith("models/"):
        model_path = model_path[len("models/") :]
    url = f"{GEMINI_BASE_URL}/v1beta/models/{model_path}:generateContent"
    payload = {
        "contents": [{"role": "user", "parts": [{"text": prompt + "\nTexto: " + text}]}],
        "generationConfig": {
            "temperature": 0.1,
            "maxOutputTokens": 4000,
            "responseMimeType": "application/json",
        },
    }

    try:
        async with client_factory(timeout=config.timeout_seconds) as client:
            result = await client.post(url, headers=headers, json=payload)
    except httpx.HTTPError as error:
        raise AIProviderError("Falha de comunicação com a API do Google Gemini.") from error

    if result.status_code >= 400:
        raise AIProviderError(f"A API do Gemini respondeu com erro HTTP {result.status_code}.")

    try:
        body = result.json()
        candidate = (body.get("candidates") or [{}])[0]
        parts = (candidate.get("content") or {}).get("parts") or []
        content = "\n".join(
            part.get("text", "")
            for part in parts
            if isinstance(part, dict) and isinstance(part.get("text"), str)
        ).strip()
        raw_finish = candidate.get("finishReason")
    except (json.JSONDecodeError, AttributeError, IndexError, TypeError, ValueError) as error:
        raise UnreadableProviderResponseError("A resposta do Gemini não contém JSON legível.") from error

    if not content:
        raise UnreadableProviderResponseError("O Gemini não devolveu conteúdo JSON.")
    finish_reason = "length" if raw_finish == "MAX_TOKENS" else raw_finish
    return content, finish_reason


async def call_ai_provider(
    config: ResolvedAIConfig,
    prompt: str,
    text: str,
    *,
    client_factory: Any = httpx.AsyncClient,
) -> tuple[str, str | None]:
    if config.provider == "anthropic":
        return await _call_anthropic(config, prompt, text, client_factory=client_factory)
    if config.provider == "gemini":
        return await _call_gemini(config, prompt, text, client_factory=client_factory)
    return await _call_openai_compatible(config, prompt, text, client_factory=client_factory)


async def test_ai_connection(
    config: ResolvedAIConfig,
    *,
    client_factory: Any = httpx.AsyncClient,
) -> tuple[bool, str]:
    timeout = min(float(config.timeout_seconds or 20.0), 20.0)
    try:
        async with client_factory(timeout=timeout) as client:
            if config.provider == "anthropic":
                response = await client.post(
                    f"{ANTHROPIC_BASE_URL}/v1/messages",
                    headers={
                        "x-api-key": config.api_key,
                        "anthropic-version": ANTHROPIC_VERSION,
                        "content-type": "application/json",
                    },
                    json={
                        "model": config.model,
                        "max_tokens": 8,
                        "messages": [{"role": "user", "content": "Responda apenas: ok"}],
                    },
                )
            elif config.provider == "gemini":
                model_path = config.model.strip().removeprefix("models/")
                response = await client.post(
                    f"{GEMINI_BASE_URL}/v1beta/models/{model_path}:generateContent",
                    headers={
                        "x-goog-api-key": config.api_key,
                        "content-type": "application/json",
                    },
                    json={
                        "contents": [{"role": "user", "parts": [{"text": "Responda apenas: ok"}]}],
                        "generationConfig": {"maxOutputTokens": 8},
                    },
                )
            else:
                response = await client.post(
                    config.base_url.rstrip("/") + "/chat/completions",
                    headers={"Authorization": f"Bearer {config.api_key}"},
                    json={
                        "model": config.model,
                        "messages": [{"role": "user", "content": "Responda apenas: ok"}],
                        "max_tokens": 8,
                        "stream": False,
                    },
                )
    except httpx.HTTPError:
        return False, "Não foi possível conectar ao provedor de IA (erro de rede ou timeout)."

    if response.status_code in {401, 403}:
        return False, f"Credencial rejeitada pelo provedor (HTTP {response.status_code})."
    if response.status_code == 404:
        return False, f"Modelo ou endpoint não encontrado (HTTP 404). Verifique o modelo '{config.model}'."
    if response.status_code >= 400:
        return False, f"O provedor retornou erro HTTP {response.status_code}."
    return True, f"Conexão validada com sucesso ({AI_PROVIDER_CATALOG[config.provider]['label']} · {config.model})."
