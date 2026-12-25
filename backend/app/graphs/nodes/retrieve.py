import asyncio
from typing import Any, Dict

from app.core.config import settings
from app.graphs.state import RAGState
from app.retrieval.qdrant_store import qdrant_store


async def retrieve_node(state: RAGState) -> RAGState:
    """Layer 2: Hybrid dense + sparse Qdrant search with RRF across sub-queries."""
    sub_queries = state.get("sub_queries") or [state.get("rewritten_query") or state["query_original"]]
    by_chunk_id: Dict[str, Dict[str, Any]] = {}

    for sq in sub_queries:
        hits = await asyncio.to_thread(
            qdrant_store.hybrid_search,
            sq,
            state["tenant_id"],
            state.get("document_ids"),
            settings.TOP_K_DENSE,
        )
        for h in hits:
            existing = by_chunk_id.get(h.chunk_id)
            if existing is None or h.score > existing["score"]:
                by_chunk_id[h.chunk_id] = {
                    "chunk_id": h.chunk_id,
                    "parent_id": h.parent_id,
                    "document_id": h.document_id,
                    "filename": h.filename,
                    "page_number": h.page_number,
                    "chunk_type": h.chunk_type,
                    "text": h.text,
                    "heading": h.heading,
                    "asset_id": h.asset_id,
                    "score": h.score,
                }

    candidates = sorted(by_chunk_id.values(), key=lambda x: x["score"], reverse=True)[:16]
    return {
        **state,
        "candidates": candidates,
    }
