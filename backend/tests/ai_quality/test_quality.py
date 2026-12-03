from __future__ import annotations

import asyncio
import os
import time
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

import pytest
from pydantic import ValidationError

from backend.app.schemas.capture import CaptureRequest
from backend.app.services import ai_capture
from backend.app.services.ai_capture import AICaptureError
from backend.app.services.category_matcher import match_category
from backend.tests.ai_quality.cases import CASES, EXISTING_CATEGORIES, FIXED_NOW


pytestmark = pytest.mark.ia
ROUNDS = 3
REPORT_PATH = Path(os.environ.get(
    "AI_QUALITY_REPORT",
    Path(__file__).with_name("report.md"),
))
RESULTS: list[dict] = []


class FrozenDatetime(datetime):
    @classmethod
    def now(cls, tz=None):
        fixed = FIXED_NOW
        if tz is not None:
            return fixed.astimezone(tz)
        return fixed.replace(tzinfo=None)


def parse_raw_object(content: str) -> dict:
    try:
        return ai_capture.extract_json_object(content)
    except AICaptureError:
        return {}


def markdown_report(results: list[dict]) -> str:
    generated_at = datetime.now().astimezone().isoformat(timespec="seconds")
    lines = [
        "# Relatório da bateria de qualidade do organizador",
        "",
        f"- Gerado em: `{generated_at}`",
        f"- Data/hora congelada: `{FIXED_NOW.isoformat()}` (`America/Belem`)",
        f"- Rodadas por caso: {ROUNDS}",
        "- Chamadas realizadas exclusivamente à função `capture_tasks`; nenhum endpoint de gravação é chamado.",
        "- A URL do gateway, cabeçalhos, credenciais e valores de configuração não são registrados.",
        "",
        "## Resultado por critério",
        "",
        "| Caso | Critério | Severidade | Resultado | Classificação |",
        "|---|---|---:|---:|---|",
    ]
    for result in results:
        for criterion_result in result["criteria"]:
            passed = criterion_result["passed"]
            status = f"{passed}/{ROUNDS}"
            classification = "estável" if passed == ROUNDS else "instável" if passed else "falha"
            lines.append(
                f"| {result['case_id']} | {criterion_result['name']} | "
                f"{criterion_result['severity']} | {status} | {classification} |"
            )

    lines.extend(["", "## Tempo de resposta", "", "| Caso | Rodada | Segundos | Resultado da chamada |", "|---|---:|---:|---|"])
    for result in results:
        for trial in result["trials"]:
            outcome = "ok" if trial["schema_valid"] else trial["error"] or "resposta inválida"
            lines.append(f"| {result['case_id']} | {trial['round']} | {trial['elapsed_seconds']:.2f} | {outcome} |")

    failing = [
        result for result in results
        if any(criterion["passed"] < ROUNDS for criterion in result["criteria"])
    ]
    lines.extend(["", "## Respostas brutas dos casos com falha", ""])
    if not failing:
        lines.append("Nenhum caso falhou.")
    for result in failing:
        lines.extend([f"### Caso {result['case_id']} — {result['title']}", ""])
        failed_names = [
            f"{item['severity']}: {item['name']} ({item['passed']}/{ROUNDS})"
            for item in result["criteria"]
            if item["passed"] < ROUNDS
        ]
        lines.extend(["Critérios com falha:", *[f"- {name}" for name in failed_names], ""])
        for trial in result["trials"]:
            lines.append(f"#### Rodada {trial['round']} — {trial['elapsed_seconds']:.2f}s")
            lines.append("")
            if trial["raw"]:
                for raw_index, raw in enumerate(trial["raw"], start=1):
                    lines.extend([f"Tentativa do provedor {raw_index}:", "```text", raw, "```", ""])
            elif trial["error"]:
                lines.extend([f"Erro tratado: {trial['error']}", ""])
            else:
                lines.extend(["Sem conteúdo bruto disponível.", ""])

    total_criteria = sum(len(result["criteria"]) for result in results)
    stable = sum(
        criterion["passed"] == ROUNDS
        for result in results
        for criterion in result["criteria"]
    )
    lines.extend([
        "",
        "## Resumo",
        "",
        f"- Critérios estáveis: {stable}/{total_criteria}",
        f"- Casos com ao menos um critério não estável: {len(failing)}/{len(results)}",
        "",
    ])
    return "\n".join(lines)


@pytest.fixture(scope="session", autouse=True)
def write_quality_report():
    yield
    REPORT_PATH.parent.mkdir(parents=True, exist_ok=True)
    REPORT_PATH.write_text(markdown_report(RESULTS), encoding="utf-8")


@pytest.mark.parametrize("quality_case", CASES, ids=lambda item: item.case_id)
def test_organizer_quality_three_rounds(quality_case, monkeypatch):
    case_result = {
        "case_id": quality_case.case_id,
        "title": quality_case.title,
        "criteria": [
            {
                "name": item.name,
                "severity": item.severity,
                "passed": 0,
            }
            for item in quality_case.criteria
        ],
        "trials": [],
    }

    for round_number in range(1, ROUNDS + 1):
        if quality_case.case_id == "8c":
            started = time.perf_counter()
            try:
                CaptureRequest.model_validate({"text": quality_case.text})
                output = {"_rejected": False}
                raw = {}
                schema_valid = False
                error = "A entrada acima do limite foi aceita."
            except ValidationError:
                output = {"_rejected": True}
                raw = {}
                schema_valid = True
                error = ""
            elapsed = time.perf_counter() - started
        else:
            raw_attempts: list[str] = []
            original_client = ai_capture.httpx.AsyncClient

            class RecordingClient:
                def __init__(self, **kwargs):
                    self.client = original_client(**kwargs)

                async def __aenter__(self):
                    await self.client.__aenter__()
                    return self

                async def __aexit__(self, *args):
                    return await self.client.__aexit__(*args)

                async def post(self, *args, **kwargs):
                    response = await self.client.post(*args, **kwargs)
                    try:
                        body = response.json()
                        choice = body.get("choices", [{}])[0]
                        message = choice.get("message", {})
                        raw_attempts.append(str(message.get("content", "")))
                    except (ValueError, KeyError, IndexError, AttributeError):
                        raw_attempts.append("")
                    return response

            monkeypatch.setattr(ai_capture.httpx, "AsyncClient", RecordingClient)
            monkeypatch.setattr(ai_capture, "datetime", FrozenDatetime)
            monkeypatch.setattr(ai_capture.settings, "tz", "America/Belem")
            started = time.perf_counter()
            try:
                response = asyncio.run(ai_capture.capture_tasks(
                    quality_case.text,
                    EXISTING_CATEGORIES,
                    projects=[],
                ))
                output = response.model_dump(mode="json")
                output["_schema_valid"] = True
                for task in output["tasks"]:
                    task["category"] = match_category(task["category"], EXISTING_CATEGORIES)
                raw = next((parse_raw_object(item) for item in reversed(raw_attempts) if item), {})
                schema_valid = True
                error = ""
            except AICaptureError as capture_error:
                output = {"_schema_valid": False}
                raw = next((parse_raw_object(item) for item in reversed(raw_attempts) if item), {})
                schema_valid = False
                error = str(capture_error)
            finally:
                elapsed = time.perf_counter() - started
                monkeypatch.setattr(ai_capture.httpx, "AsyncClient", original_client)

        trial = {
            "round": round_number,
            "elapsed_seconds": elapsed,
            "schema_valid": schema_valid,
            "error": error,
            "raw": raw_attempts if quality_case.case_id != "8c" else [],
            "output": output,
            "raw_object": raw,
        }
        case_result["trials"].append(trial)

        for criterion_index, criterion in enumerate(quality_case.criteria):
            passed = bool(criterion.check(output, raw, quality_case.text))
            if passed:
                case_result["criteria"][criterion_index]["passed"] += 1

    RESULTS.append(case_result)
    failures = [
        f"{item['severity']} {item['name']}={item['passed']}/{ROUNDS}"
        for item in case_result["criteria"]
        if item["passed"] < ROUNDS
    ]
    assert not failures, "; ".join(failures)
