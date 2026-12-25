from app.cache.store import lookup_cache
from app.core.database import AsyncSessionLocal
from app.graphs.state import RAGState


async def cache_lookup_node(state: RAGState) -> RAGState:
    """Check permission-aware exact cache before expensive retrieval/generation."""
    route = state.get("route", "RETRIEVE")
    # Skip cache for non-retrieval routes and multi-turn follow-ups (context-dependent)
    if route in {"DIRECT", "REFUSE", "OUT_OF_SCOPE", "CLARIFY"} or state.get("history"):
        return {**state, "cache_hit": False}

    async with AsyncSessionLocal() as db:
        cached = await lookup_cache(
            db=db,
            query=state["query_original"],
            tenant_id=state["tenant_id"],
            permission_scope=state["permission_scope"],
            document_ids=state.get("document_ids"),
            route=route,
        )
    if cached:
        return {
            **state,
            "cache_hit": True,
            "answer": cached.get("answer", ""),
            "citations": cached.get("citations", []),
            "abstention_reason": cached.get("abstention_reason"),
            "verification_status": cached.get("verification_status", "passed"),
        }
    return {**state, "cache_hit": False}
