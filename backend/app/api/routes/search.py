import asyncio
from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.schemas import CitationOut, SearchRequest, SearchResponse
from app.core.database import get_db
from app.core.security import UserContext, get_user_context
from app.providers.reranker import reranker
from app.retrieval.context_builder import expand_and_assemble_context
from app.retrieval.qdrant_store import qdrant_store

router = APIRouter(prefix="/api/v1", tags=["search"])


@router.post("/search", response_model=SearchResponse)
async def debug_search(
    req: SearchRequest,
    db: AsyncSession = Depends(get_db),
    user: UserContext = Depends(get_user_context),
):
    """Retrieve and rerank evidence without LLM generation (developer/debug endpoint)."""
    hits = await asyncio.to_thread(
        qdrant_store.hybrid_search,
        req.query,
        user.tenant_id,
        req.document_ids,
        max(req.top_k * 2, 15),
    )
    if not hits:
        return SearchResponse(query=req.query, results=[])

    candidates = [
        {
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
        for h in hits
    ]
    scores = await asyncio.to_thread(reranker.score, req.query, [c["text"] for c in candidates])
    for cand, sc in zip(candidates, scores):
        cand["rerank_score"] = sc
    candidates.sort(key=lambda x: x["rerank_score"], reverse=True)

    _, citations = await expand_and_assemble_context(db, candidates[: req.top_k])
    return SearchResponse(query=req.query, results=[CitationOut(**c) for c in citations])
