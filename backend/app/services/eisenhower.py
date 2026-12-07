from backend.app.models.models import EisenhowerQuadrant, TaskPriority

QUADRANT_PRIORITY_MAP: dict[EisenhowerQuadrant, TaskPriority] = {
    EisenhowerQuadrant.Q1: TaskPriority.HIGH,
    EisenhowerQuadrant.Q2: TaskPriority.MEDIUM,
    EisenhowerQuadrant.Q3: TaskPriority.MEDIUM,
    EisenhowerQuadrant.Q4: TaskPriority.LOW,
}


def priority_for_quadrant(quadrant: EisenhowerQuadrant | str | None) -> TaskPriority | None:
    if quadrant is None:
        return None
    resolved = quadrant if isinstance(quadrant, EisenhowerQuadrant) else EisenhowerQuadrant(quadrant)
    return QUADRANT_PRIORITY_MAP[resolved]
