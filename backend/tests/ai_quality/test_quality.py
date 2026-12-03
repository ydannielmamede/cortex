from __future__ import annotations

import asyncio
import json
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
from backend.tests.ai_quality.cases import CASES, EXISTING_CATEGORIES, FIXED_NOW, KNOWN_LIMITATIONS


pytestmark = pytest.mark.ia
ROUNDS_BY_CASE = {"5": 10, "9": 10}
DEFAULT_ROUNDS = 5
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


def rounds_for(case_id: str) -> int:
    return ROUNDS_BY_CASE.get(case_id, DEFAULT_ROUNDS)


def minimum_passes(case_id: str, severity: str, rounds: int) -> int:
    if case_id in {"5", "9"} and severity == "P1":
        return rounds - 1
    return rounds


def markdown_report(results: list[dict]) -> str:
    generated_at = datetime.now().astimezone().isoformat(timespec="seconds")
    lines = [
        "# Relatório da bateria de qualidade do organizador",
        "",
        f"- Gerado em: `{generated_at}`",
        f"- Data/hora congelada: `{FIXED_NOW.isoformat()}` (`America/Belem`)",
        "- Rodadas por caso: 10 nos casos 5 e 9; 5 nos demais.",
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
            status = f"{passed}/{result['rounds']}"
            minimum = minimum_passes(result["case_id"], criterion_result["severity"], result["rounds"])
            classification = "estável" if passed == result["rounds"] else "aceitável" if passed >= minimum else "falha"
            lines.append(
                f"| {result['case_id']} | {criterion_result['name']} | "
                f"{criterion_result['severity']} | {status} | {classification} |"
            )

    lines.extend([
        "",
        "## Limitações conhecidas — critérios originais preservados",
        "",
        "Estes critérios são informativos, não reprovam a suíte e mantêm os requisitos originais visíveis.",
        "",
        "| Caso | Critério original | Critério da execução final | Motivo da alteração | Resultado informativo |",
        "|---|---|---|---|---:|",
    ])
    for result in results:
        for limitation in result["known_limitations"]:
            lines.append(
                f"| {result['case_id']} | {limitation['original']} | {limitation['current']} | "
                f"{limitation['reason']} | {limitation['passed']}/{result['rounds']} |"
            )

    called_cases = [result for result in results if result["case_id"] != "8c"]
    rejected_total = sum(trial["rejected"] for result in called_cases for trial in result["trials"])
    round_total = sum(len(result["trials"]) for result in called_cases)
    provider_request_total = sum(trial["provider_calls"] for result in called_cases for trial in result["trials"])
    lines.extend([
        "",
        "## Chamadas rejeitadas",
        "",
        "Uma chamada é considerada rejeitada quando a execução de `capture_tasks` não retorna uma resposta estruturada para aquela rodada. Retentativas por JSON ilegível contam como requisições adicionais, mas uma rodada só conta como rejeitada se todas falharem.",
        "",
        "| Caso | Rodadas chamadas | Rejeitadas | Taxa de rejeição | Requisições ao provedor |",
        "|---|---:|---:|---:|---:|",
    ])
    for result in called_cases:
        rejected = sum(trial["rejected"] for trial in result["trials"])
        requests = sum(trial["provider_calls"] for trial in result["trials"])
        lines.append(
            f"| {result['case_id']} | {len(result['trials'])} | {rejected} | "
            f"{rejected / len(result['trials']):.0%} | {requests} |"
        )
    lines.append(
        f"| **Total** | **{round_total}** | **{rejected_total}** | "
        f"**{rejected_total / round_total:.1%}** | **{provider_request_total}** |"
    )

    lines.extend(["", "## Tempo de resposta", "", "| Caso | Rodada | Segundos | Resultado da chamada |", "|---|---:|---:|---|"])
    for result in results:
        for trial in result["trials"]:
            outcome = "ok" if trial["schema_valid"] else trial["error"] or "resposta inválida"
            lines.append(f"| {result['case_id']} | {trial['round']} | {trial['elapsed_seconds']:.2f} | {outcome} |")

    failing = [
        result for result in results
        if (
            any(
                criterion["passed"] < minimum_passes(result["case_id"], criterion["severity"], result["rounds"])
                for criterion in result["criteria"]
            )
            or (
                result["case_id"] in {"5", "9"}
                and any(trial["rejected"] for trial in result["trials"])
            )
        )
    ]
    lines.extend(["", "## Respostas brutas dos casos com falha", ""])
    if not failing:
        lines.append("Nenhum caso falhou.")
    for result in failing:
        lines.extend([f"### Caso {result['case_id']} — {result['title']}", ""])
        failed_names = [
            f"{item['severity']}: {item['name']} ({item['passed']}/{result['rounds']})"
            for item in result["criteria"]
            if item["passed"] < minimum_passes(result["case_id"], item["severity"], result["rounds"])
        ]
        if result["case_id"] in {"5", "9"}:
            rejected = sum(trial["rejected"] for trial in result["trials"])
            if rejected:
                failed_names.append(f"chamadas rejeitadas ({rejected}/{result['rounds']})")
        lines.extend(["Critérios com falha:", *[f"- {name}" for name in failed_names], ""])
        for trial in result["trials"]:
            lines.append(
                f"#### Rodada {trial['round']} — {trial['elapsed_seconds']:.2f}s — "
                f"{trial['provider_calls']} requisição(ões)"
            )
            lines.append("")
            if trial["error"]:
                lines.extend([f"Erro tratado: {trial['error']}", ""])
            if trial["raw"]:
                for raw_index, raw in enumerate(trial["raw"], start=1):
                    lines.extend([f"Tentativa do provedor {raw_index}:", "```text", raw, "```", ""])
            else:
                lines.extend(["Sem conteúdo bruto disponível.", ""])
            if trial["schema_valid"]:
                lines.extend([
                    "Objeto validado pelo backend:",
                    "```json",
                    json.dumps(trial["output"], ensure_ascii=False, indent=2),
                    "```",
                    "",
                ])

    total_criteria = sum(len(result["criteria"]) for result in results)
    stable = sum(
        criterion["passed"] == result["rounds"]
        for result in results
        for criterion in result["criteria"]
    )
    accepted = sum(
        criterion["passed"] >= minimum_passes(result["case_id"], criterion["severity"], result["rounds"])
        for result in results
        for criterion in result["criteria"]
    )
    known_passed = sum(
        limitation["passed"] == result["rounds"]
        for result in results
        for limitation in result["known_limitations"]
    )
    lines.extend([
        "",
        "## Resumo",
        "",
        f"- Critérios estáveis: {stable}/{total_criteria}",
        f"- Critérios que atendem ao limiar definido: {accepted}/{total_criteria}",
        f"- Casos com ao menos um critério não estável: {len(failing)}/{len(results)}",
        f"- Limitações conhecidas totalmente atendidas: {known_passed}/{sum(len(result['known_limitations']) for result in results)}",
        "",
    ])
    return "\n".join(lines)


@pytest.fixture(scope="session", autouse=True)
def write_quality_report():
    yield
    REPORT_PATH.parent.mkdir(parents=True, exist_ok=True)
    REPORT_PATH.write_text(markdown_report(RESULTS), encoding="utf-8")


@pytest.mark.parametrize("quality_case", CASES, ids=lambda item: item.case_id)
def test_organizer_quality_rounds(quality_case, monkeypatch):
    rounds = rounds_for(quality_case.case_id)
    case_result = {
        "case_id": quality_case.case_id,
        "title": quality_case.title,
        "rounds": rounds,
        "criteria": [
            {
                "name": item.name,
                "severity": item.severity,
                "passed": 0,
            }
            for item in quality_case.criteria
        ],
        "known_limitations": [
            {
                "original": item.original,
                "current": item.current,
                "reason": item.reason,
                "passed": 0,
            }
            for item in KNOWN_LIMITATIONS
            if item.case_id == quality_case.case_id
        ],
        "trials": [],
    }

    for round_number in range(1, rounds + 1):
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
            "rejected": quality_case.case_id != "8c" and not schema_valid,
            "provider_calls": len(raw_attempts) if quality_case.case_id != "8c" else 0,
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
        for limitation_index, limitation in enumerate(
            item for item in KNOWN_LIMITATIONS if item.case_id == quality_case.case_id
        ):
            if limitation.check(output, raw, quality_case.text):
                case_result["known_limitations"][limitation_index]["passed"] += 1

    RESULTS.append(case_result)
    failures = [
        f"{item['severity']} {item['name']}={item['passed']}/{rounds}"
        for item in case_result["criteria"]
        if item["passed"] < minimum_passes(quality_case.case_id, item["severity"], rounds)
    ]
    if quality_case.case_id in {"5", "9"}:
        rejected = sum(trial["rejected"] for trial in case_result["trials"])
        if rejected:
            failures.append(f"chamadas rejeitadas={rejected}/{rounds}")
    assert not failures, "; ".join(failures)
