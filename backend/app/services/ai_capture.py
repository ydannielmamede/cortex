import json
import re
from datetime import date, datetime

import httpx
from pydantic import ValidationError

from backend.app.core.config import settings
from backend.app.schemas.capture import AIResponse


class AICaptureError(Exception):
    pass


def extract_json_object(text: str) -> dict:
    cleaned = text.strip()
    fenced = re.search(r"```(?:json)?\s*(.*?)\s*```", cleaned, flags=re.DOTALL | re.IGNORECASE)
    if fenced:
        cleaned = fenced.group(1).strip()

    if cleaned.startswith("["):
        raise AICaptureError("A resposta da IA deve ser um objeto raiz como {\"tasks\": [...]}.")

    start = cleaned.find("{")
    end = cleaned.rfind("}")
    if start == -1 or end < start:
        raise AICaptureError("A IA não devolveu um objeto JSON válido.")

    candidate = cleaned[start:end + 1]
    try:
        parsed = json.loads(candidate)
    except json.JSONDecodeError as error:
        raise AICaptureError("A resposta da IA ficou incompleta ou cortada.") from error
    if not isinstance(parsed, dict):
        raise AICaptureError("A resposta da IA deve ter um objeto raiz como {\"tasks\": [...]}.")
    return parsed


def validate_ai_response(text: str) -> AIResponse:
    parsed = extract_json_object(text)
    tasks = parsed.get("tasks")
    if isinstance(tasks, list):
        for task in tasks:
            if isinstance(task, dict) and task.get("estimated_minutes") is None:
                task["estimated_minutes"] = 0
    try:
        return AIResponse.model_validate(parsed)
    except ValidationError as error:
        raise AICaptureError("A IA devolveu campos que não correspondem ao contrato esperado.") from error


def validate_due_dates(response: AIResponse, today: date) -> AIResponse:
    for task in response.tasks:
        if task.due_at:
            due = task.due_at.date()
            if due.year < 2000:
                raise AICaptureError("Prazo inválido devolvido pela IA.")
    return response


async def capture_tasks(text: str, categories: list[str], projects: list[dict] | None = None) -> AIResponse:
    if not settings.ai_base_url or not settings.ai_api_key:
        raise AICaptureError("A captura por IA não está configurada no backend.")

    today = datetime.now().date().isoformat()
    prompt = (
        "Interprete o texto em português em tarefas. Hoje é " + today + ", fuso " + settings.tz + ". "
        "Categorias existentes: " + json.dumps(categories, ensure_ascii=False) + ". "
        "Projetos e diretórios existentes: " + json.dumps(projects or [], ensure_ascii=False) + ". "
        "Devolva exclusivamente JSON no formato {\"tasks\":[{\"title\",\"description\",\"category\","
        "\"is_project\",\"project_name\",\"directory_name\",\"priority\",\"due_at\","
        "\"estimated_minutes\",\"status\",\"subtasks\"}],\"directories\":[{\"project_name\",\"name\"}]}. "
        "Se o texto pedir tarefas dentro de um projeto/diretório, preencha project_name e, quando "
        "aplicável, directory_name em cada tarefa. Se pedir para criar um diretório sem detalhar "
        "tarefas, devolva-o em directories. Sugestões são apenas prévias e serão salvas após confirmação. "
        "Use o nome exato de projetos existentes quando possível. "
        "priority: baixa, média ou alta. status: A fazer, Em andamento ou Concluído. "
        "estimated_minutes deve ser um número inteiro; use 0 quando não houver estimativa. "
        "Para objetivos amplos de trabalho em projeto sem passos concretos (por exemplo, "
        "'trabalhar no projeto X'), devolva uma única tarefa com is_project=true, sem prazo "
        "e sem subtarefas. Não invente etapas nem datas. "
        "due_at em ISO 8601 ou null. Interpretar termos relativos como amanhã e sexta. "
        "Subtasks deve ser uma lista curta de objetos {\"title\",\"completed\"}."
    )

    headers = {"Authorization": "Bearer " + settings.ai_api_key}
    payload = {
        "model": settings.ai_model,
        "messages": [{"role": "user", "content": prompt + "\nTexto: " + text}],
        "temperature": 0.1,
        "max_tokens": 4000,
        "reasoning_effort": "low",
        "response_format": {"type": "json_object"},
        "stream": False,
    }

    last_error: AICaptureError | None = None
    for attempt in range(2):
        try:
            async with httpx.AsyncClient(timeout=settings.ai_timeout_seconds) as client:
                result = await client.post(settings.ai_base_url.rstrip("/") + "/chat/completions", headers=headers, json=payload)
            if result.status_code >= 400:
                raise AICaptureError("O provedor de IA respondeu com erro HTTP " + str(result.status_code) + ".")
            body = result.json()
            choice = body.get("choices", [{}])[0]
            content = choice.get("message", {}).get("content", "")
            if choice.get("finish_reason") == "length":
                raise AICaptureError("A resposta da IA foi cortada pelo limite de saída.")
            response = validate_ai_response(content)
            return validate_due_dates(response, datetime.now().date())
        except (AICaptureError, httpx.HTTPError, json.JSONDecodeError) as error:
            last_error = error if isinstance(error, AICaptureError) else AICaptureError("Falha de comunicação com o provedor de IA.")
    raise last_error or AICaptureError("Não foi possível interpretar a captura.")
