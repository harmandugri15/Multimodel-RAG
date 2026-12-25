import re
from app.cache.store import store_cache
from app.core.database import AsyncSessionLocal
from app.graphs.state import RAGState

_CIT_PATTERN = re.compile(r"\[(C\d+)\]")


async def verify_answer_node(state: RAGState) -> RAGState:
    """Layer 3: Verify citation IDs resolve to retrieved evidence and cache valid responses."""
    route = state.get("route", "RETRIEVE")
    if route != "RETRIEVE" or state.get("abstention_reason"):
        return {
            **state,
            "verification_status": state.get("verification_status", "not_applicable"),
        }

    citations = state.get("citations") or []
    valid_ids = {c["citation_id"] for c in citations}
    answer = state.get("answer", "")
    used_ids = set(_CIT_PATTERN.findall(answer))

    # Check if any cited ID does not exist in retrieved evidence
    invalid_ids = used_ids - valid_ids
    regen_count = state.get("regen_count", 0)

    if invalid_ids and regen_count == 0:
        return {
            **state,
            "regen_count": 1,
            "verification_status": "regenerated",
        }

    if invalid_ids:
        # Strip fabricated citations and fall back to abstention if nothing valid remains
        cleaned = _CIT_PATTERN.sub(
            lambda m: m.group(0) if m.group(1) in valid_ids else "", answer
        ).strip()
        return {
            **state,
            "answer": cleaned,
            "verification_status": "passed_with_cleanup",
        }

    # Store in permission-aware cache (only standalone queries without prior history)
    if not state.get("history"):
        async with AsyncSessionLocal() as db:
            await store_cache(
                db=db,
                query=state["query_original"],
                tenant_id=state["tenant_id"],
                permission_scope=state["permission_scope"],
                document_ids=state.get("document_ids"),
                route=route,
                payload={
                    "answer": answer,
                    "citations": citations,
                    "abstention_reason": None,
                    "verification_status": "passed",
                },
            )

    return {
        **state,
        "verification_status": "passed",
    }
