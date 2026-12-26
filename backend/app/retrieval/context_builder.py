import re
from typing import Any, Dict, List, Optional, Tuple
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import Asset, Document, ParentChunk

_TS_RANGE_RE = re.compile(r"\[(\d{1,2}:)?(\d{2}):(\d{2})\s*-\s*(\d{1,2}:)?(\d{2}):(\d{2})\]")


def _modality_label(mime_type: str = "", filename: str = "") -> str:
    mt = (mime_type or "").lower()
    fn = (filename or "").lower()
    if mt == "video/youtube" or fn.endswith("[youtube]"):
        return "YouTube Video"
    if mt.startswith("video/"):
        return "Video"
    if mt.startswith("audio/"):
        return "Audio"
    if mt.startswith("image/"):
        return "Image"
    if "word" in mt or fn.endswith(".docx"):
        return "Word Document"
    if "presentation" in mt or fn.endswith(".pptx"):
        return "Presentation"
    return "PDF Document"


def _parse_ts_range(text: str) -> Tuple[Optional[float], Optional[float]]:
    m = _TS_RANGE_RE.search(text or "")
    if not m:
        return None, None
    h1 = int(m.group(1).rstrip(":")) if m.group(1) else 0
    s1 = h1 * 3600 + int(m.group(2)) * 60 + int(m.group(3))
    h2 = int(m.group(4).rstrip(":")) if m.group(4) else 0
    s2 = h2 * 3600 + int(m.group(5)) * 60 + int(m.group(6))
    return float(s1), float(s2)


async def build_metadata_summary(
    db: AsyncSession,
    document_ids: List[str],
    include_table_list: bool = True,
) -> str:
    """Build a compact metadata & asset inventory block from SQLite for retrieved/scoped docs."""
    if not document_ids:
        return ""
    docs_res = await db.execute(select(Document).where(Document.document_id.in_(document_ids)))
    docs = docs_res.scalars().all()
    if not docs:
        return ""

    assets_res = await db.execute(select(Asset).where(Asset.document_id.in_(document_ids)))
    assets_by_doc: Dict[str, List[Asset]] = {}
    for a in assets_res.scalars():
        assets_by_doc.setdefault(a.document_id, []).append(a)

    lines = ["[Document Metadata & Asset Inventory]"]
    for d in docs:
        doc_assets = assets_by_doc.get(d.document_id, [])
        tables = [a for a in doc_assets if a.asset_type == "table"]
        figures = [a for a in doc_assets if a.asset_type in {"figure", "image"}]
        mod = _modality_label(d.mime_type, d.filename)
        lines.append(
            f"- {d.filename} [{mod}]: {d.page_count} page(s)/segment(s), {d.chunk_count} chunks, "
            f"{len(tables)} table(s), {len(figures)} figure/image(s)."
        )
        if tables and include_table_list:
            t_desc = ", ".join(f"p.{t.page_number} ({t.caption or 'Table'})" for t in tables[:10])
            lines.append(f"  Tables: {t_desc}")
        if figures:
            f_desc = ", ".join(f"p.{f.page_number} ({f.caption or 'Figure'})" for f in figures[:10])
            lines.append(f"  Figures/Images: {f_desc}")
    return "\n".join(lines)


async def expand_and_assemble_context(
    db: AsyncSession,
    reranked_items: List[Dict[str, Any]],
) -> tuple[str, List[Dict[str, Any]]]:
    """Expand child chunks to parent sections, deduplicate, and respect token budget."""
    parent_ids = list({item["parent_id"] for item in reranked_items if item.get("parent_id")})
    asset_ids = list({item["asset_id"] for item in reranked_items if item.get("asset_id")})

    parents_by_id: Dict[str, ParentChunk] = {}
    if parent_ids:
        res = await db.execute(select(ParentChunk).where(ParentChunk.parent_id.in_(parent_ids)))
        for p in res.scalars():
            parents_by_id[p.parent_id] = p

    assets_by_id: Dict[str, Asset] = {}
    if asset_ids:
        res = await db.execute(select(Asset).where(Asset.asset_id.in_(asset_ids)))
        for a in res.scalars():
            assets_by_id[a.asset_id] = a

    seen_parents: set[str] = set()
    citations: List[Dict[str, Any]] = []
    context_blocks: List[str] = []
    char_budget = settings.MAX_CONTEXT_TOKENS * 4  # ~4 chars per token
    used_chars = 0

    doc_ids_seen = list({item["document_id"] for item in reranked_items if item.get("document_id")})
    yt_urls: Dict[str, str] = {}
    doc_modalities: Dict[str, str] = {}
    if doc_ids_seen:
        docs_q = await db.execute(select(Document).where(Document.document_id.in_(doc_ids_seen)))
        for d in docs_q.scalars():
            doc_modalities[d.document_id] = _modality_label(d.mime_type, d.filename)
            if d.mime_type == "video/youtube" and d.storage_path:
                yt_urls[d.document_id] = d.storage_path

    for idx, item in enumerate(reranked_items, start=1):
        pid = item.get("parent_id") or item["chunk_id"]
        if pid in seen_parents:
            continue
        seen_parents.add(pid)

        parent = parents_by_id.get(item.get("parent_id", ""))
        full_text = parent.text if parent else item["text"]
        asset = assets_by_id.get(item.get("asset_id", "")) if item.get("asset_id") else None

        if used_chars + len(full_text) > char_budget and context_blocks:
            break
        used_chars += len(full_text)

        cit_id = f"C{idx}"
        mod = doc_modalities.get(item.get("document_id"), _modality_label("", item.get("filename", "")))
        header = (
            f"[{cit_id}] File: {item['filename']} | Modality: {mod} | Page: {item['page_number']} | Type: {item['chunk_type']}"
        )
        context_blocks.append(f"{header}\n{full_text}")

        start_sec, end_sec = _parse_ts_range(full_text)
        citations.append(
            {
                "citation_id": cit_id,
                "chunk_id": item["chunk_id"],
                "document_id": item["document_id"],
                "filename": item["filename"],
                "page_number": item["page_number"],
                "chunk_type": item["chunk_type"],
                "excerpt": item["text"][:320],
                "score": round(float(item.get("rerank_score", item.get("score", 0.0))), 4),
                "asset_id": item.get("asset_id"),
                "asset_url": f"/api/v1/assets/{item['asset_id']}" if item.get("asset_id") and asset and asset.storage_uri else None,
                "structured_content": asset.structured_content if asset else None,
                "start_seconds": start_sec,
                "end_seconds": end_sec,
                "source_url": yt_urls.get(item["document_id"]),
            }
        )

    doc_ids_seen = list({item["document_id"] for item in reranked_items if item.get("document_id")})
    has_table_chunks = any(item.get("chunk_type") == "table" for item in reranked_items)
    meta_summary = await build_metadata_summary(db, doc_ids_seen, include_table_list=not has_table_chunks)
    assembled = "\n\n---\n\n".join(context_blocks)
    if meta_summary:
        assembled = f"{meta_summary}\n\n---\n\n{assembled}"
    return assembled, citations
