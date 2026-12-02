import difflib
import unicodedata


def normalize_category_name(name: str) -> str:
    normalized = unicodedata.normalize("NFKD", name.strip().lower())
    normalized = "".join(character for character in normalized if not unicodedata.combining(character))
    normalized = " ".join(normalized.split())
    if normalized.endswith("s") and len(normalized) > 3:
        return normalized[:-1]
    return normalized


def match_category(proposed: str, existing_names: list[str]) -> str:
    proposed_normalized = normalize_category_name(proposed)
    best_name = proposed
    best_score = 0.0
    for existing in existing_names:
        score = difflib.SequenceMatcher(
            None,
            proposed_normalized,
            normalize_category_name(existing),
        ).ratio()
        if score > best_score:
            best_name = existing
            best_score = score
    if best_score >= 0.78:
        return best_name
    return proposed.strip()
