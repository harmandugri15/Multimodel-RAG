from app.core.security import check_deterministic_guard
from app.graphs.state import RAGState


async def input_guard_node(state: RAGState) -> RAGState:
    """Layer 1: Deterministic prompt-injection & policy check."""
    query = state["query_original"]
    is_safe, reason = check_deterministic_guard(query)
    if not is_safe:
        return {
            **state,
            "is_safe": False,
            "guard_reason": reason,
            "route": "REFUSE",
            "route_reason": reason,
            "route_confidence": 1.0,
        }
    return {
        **state,
        "is_safe": True,
        "guard_reason": "ok",
    }
