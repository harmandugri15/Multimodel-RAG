import asyncio
import re
from sqlalchemy import select

from app.core.config import settings
from app.core.database import Asset, AsyncSessionLocal, Document
from app.graphs.state import RAGState
from app.providers.reranker import reranker
from app.retrieval.context_builder import expand_and_assemble_context

_VISUAL_QUERY_RE = re.compile(r"\b(images?|figures?|diagrams?|charts?|pictures?|visuals?)\b", re.IGNORECASE)
_TABLE_QUERY_RE = re.compile(r"\b(tables?|tabular)\b", re.IGNORECASE)


async def rerank_node(state: RAGState) -> RAGState:
    """Layer 2: Cross-encoder reranking (BGE-Reranker-Large) + parent expansion."""
    candidates = state.get("candidates") or []
    if not candidates:
        return {
            **state,
            "reranked": [],
            "context_text": "",
            "citations": [],
        }

    query = state.get("rewritten_query") or state["query_original"]
    passages = [c["text"] for c in candidates]
    scores = await asyncio.to_thread(reranker.score, query, passages)

    scored = []
    for cand, r_score in zip(candidates, scores):
        item = {**cand, "rerank_score": r_score}
        scored.append(item)

    scored.sort(key=lambda x: x["rerank_score"], reverse=True)

    # Ensure balanced coverage across documents when multiple documents are scoped
    doc_ids = state.get("document_ids") or []
    if len(doc_ids) >= 2:
        top_items = []
        used_ids = set()
        per_doc_quota = max(2, settings.TOP_K_RERANK // len(doc_ids))
        for did in doc_ids:
            doc_hits = [x for x in scored if x["document_id"] == did][:per_doc_quota]
            for h in doc_hits:
                if h["chunk_id"] not in used_ids:
                    top_items.append(h)
                    used_ids.add(h["chunk_id"])
        for h in scored:
            if len(top_items) >= settings.TOP_K_RERANK:
                break
            if h["chunk_id"] not in used_ids:
                top_items.append(h)
                used_ids.add(h["chunk_id"])
    else:
        top_items = scored[: settings.TOP_K_RERANK]

    async with AsyncSessionLocal() as db:
        # When user asks for images/figures or tables, include matching Asset records from SQLite
        want_visuals = bool(_VISUAL_QUERY_RE.search(query))
        want_tables = bool(_TABLE_QUERY_RE.search(query))
        if want_visuals or want_tables:
            target_doc_ids = doc_ids or list({x["document_id"] for x in top_items})
            if target_doc_ids:
                existing_assets = {x.get("asset_id") for x in top_items if x.get("asset_id")}
                docs_map = {
                    d.document_id: d.filename
                    for d in (await db.execute(select(Document).where(Document.document_id.in_(target_doc_ids)))).scalars()
                }
                wanted_types = []
                if want_visuals:
                    wanted_types.extend(["figure", "image"])
                if want_tables:
                    wanted_types.append("table")
                assets = (
                    await db.execute(
                        select(Asset).where(
                            Asset.document_id.in_(target_doc_ids),
                            Asset.asset_type.in_(wanted_types),
                        )
                    )
                ).scalars().all()
                for a in assets:
                    if a.asset_id not in existing_assets and (a.storage_uri or a.structured_content):
                        top_items.insert(
                            0,
                            {
                                "chunk_id": f"asset_{a.asset_id}",
                                "parent_id": "",
                                "document_id": a.document_id,
                                "filename": docs_map.get(a.document_id, "document"),
                                "page_number": a.page_number,
                                "chunk_type": a.asset_type,
                                "text": (a.caption or "") + ("\n" + a.structured_content if a.structured_content else ""),
                                "heading": a.caption,
                                "asset_id": a.asset_id,
                                "score": 1.0,
                                "rerank_score": 0.99,
                            },
                        )

        context_text, citations = await expand_and_assemble_context(db, top_items)

    return {
        **state,
        "reranked": top_items,
        "context_text": context_text,
        "citations": citations,
    }
