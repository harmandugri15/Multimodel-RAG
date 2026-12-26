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
_EXHAUSTIVE_QUERY_RE = re.compile(
    r"\b(all\s+(those|the|of)?|every|complete\s+list|full\s+list|summarize|summary|overview|not\s+all|sub\s*-?topics?|topics?|chapters?)\b",
    re.IGNORECASE,
)
_TARGET_VIDEO_RE = re.compile(r"\b(videos?|youtube|yt|clips?|timestamps?|speaker)\b", re.IGNORECASE)
_TARGET_AUDIO_RE = re.compile(r"\b(audio|recordings?|podcasts?|voice)\b", re.IGNORECASE)
_TARGET_DOC_RE = re.compile(r"\b(pdf|docx|slides?|pptx|papers?|reports?)\b", re.IGNORECASE)
_COMPARE_RE = re.compile(r"\b(compare|comparison|difference|differences|different|contrast|in common|similar|both)\b", re.IGNORECASE)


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

    raw_query = state["query_original"]
    doc_ids = state.get("document_ids") or []

    # Modality-aware filtering when multiple files are connected and user specifies video/audio/pdf
    if len(doc_ids) >= 2 and not _COMPARE_RE.search(raw_query):
        want_vid = bool(_TARGET_VIDEO_RE.search(raw_query))
        want_aud = bool(_TARGET_AUDIO_RE.search(raw_query))
        want_doc = bool(_TARGET_DOC_RE.search(raw_query))
        if want_vid or want_aud or want_doc:
            async with AsyncSessionLocal() as mdb:
                docs_res = await mdb.execute(select(Document).where(Document.document_id.in_(doc_ids)))
                doc_rows = list(docs_res.scalars())
            matching_ids = []
            for d in doc_rows:
                mt = (d.mime_type or "").lower()
                fn = (d.filename or "").lower()
                is_vid = mt.startswith("video/") or fn.endswith("[youtube]")
                is_aud = mt.startswith("audio/")
                is_doc = not is_vid and not is_aud and not mt.startswith("image/")
                if (want_vid and is_vid) or (want_aud and (is_aud or is_vid)) or (want_doc and is_doc):
                    matching_ids.append(d.document_id)
            if matching_ids:
                filtered_scored = [s for s in scored if s.get("document_id") in matching_ids]
                if filtered_scored:
                    scored = filtered_scored
                    doc_ids = matching_ids

    # Ensure balanced coverage across documents when multiple documents are scoped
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
        is_exhaustive = bool(_EXHAUSTIVE_QUERY_RE.search(state["query_original"]))
        if is_exhaustive:
            # Exhaustive / summary query: keep up to TOP_K_RERANK_EXHAUSTIVE chunks sorted in document/timestamp order
            top_items = sorted(
                scored[: settings.TOP_K_RERANK_EXHAUSTIVE],
                key=lambda x: (str(x.get("document_id", "")), int(x.get("page_number", 1))),
            )
        else:
            raw_top = scored[: settings.TOP_K_RERANK]
            if raw_top:
                top_score = float(raw_top[0]["rerank_score"])
                # Dynamic source pruning: when top chunk is a strong match, drop weak tail chunks
                if top_score >= 0.05:
                    cutoff = max(0.005, top_score * 0.15)
                    top_items = [raw_top[0]] + [
                        item for item in raw_top[1:] if float(item["rerank_score"]) >= cutoff
                    ]
                else:
                    top_items = raw_top
            else:
                top_items = []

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
