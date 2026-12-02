import pytest

from backend.app.services.ai_capture import AICaptureError, validate_ai_response
from backend.app.services.category_matcher import match_category


def test_markdown_fence_and_extra_text_are_cleaned():
    content = 'Aqui está: ```json\n{"tasks":[{"title":"Estudar","category":"Faculdade","priority":"alta","due_at":null,"estimated_minutes":60,"status":"A fazer","subtasks":[]}]}\n``` obrigado'
    response = validate_ai_response(content)
    assert response.tasks[0].title == "Estudar"


def test_json_must_have_root_tasks():
    with pytest.raises(AICaptureError):
        validate_ai_response('[{"title":"Lista solta"}]')


def test_cut_json_is_rejected():
    with pytest.raises(AICaptureError):
        validate_ai_response('{"tasks":[{"title":"Cortada"}')


def test_category_similarity_reuses_existing_category():
    assert match_category("projetos pessoal", ["Projetos pessoais", "Casa"]) == "Projetos pessoais"


def test_proposed_new_category_is_preserved():
    assert match_category("Viagem", ["Faculdade", "Casa"]) == "Viagem"


def test_capture_text_limit():
    from backend.app.schemas.capture import CaptureRequest
    from pydantic import ValidationError

    with pytest.raises(ValidationError):
        CaptureRequest(text="x" * 4001)
