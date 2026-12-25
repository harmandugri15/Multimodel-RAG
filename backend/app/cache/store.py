import hashlib
import math
from typing import Any, Dict, List, Optional

from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import CacheEntry


def _normalize(text: str) -> str:
    return " ".join(text.strip().lower().split())


def make_cache_key(query: str, tenant_id: str, permission_scope: str, doc_scope: str, route: str = "RETRIEVE") -> str:
    raw = f"{_normalize(query)}|{route}|{tenant_id}|{permission_scope}|{doc_scope}|{settings.INDEX_VERSION}"
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def _cosine_sim(a: List[float], b: List[float]) -> float:
    if not a or not b or len(a) != len(b):
        return 0.0
    dot = sum(x * y for x, y in zip(a, b))
    na = math.sqrt(sum(x * x for x in a))
    nb = math.sqrt(sum(y * y for y in b))
    return dot / (na * nb) if na > 0 and nb > 0 else 0.0


def _doc_scope_key(document_ids: Optional[List[str]]) -> str:
    if document_ids is None:
        return "ALL"
    if len(document_ids) == 0:
        return "NONE"
    return ",".join(sorted(document_ids))


async def lookup_cache(
    db: AsyncSession,
    query: str,
    tenant_id: str,
    permission_scope: str,
    document_ids: Optional[List[str]] = None,
    query_embedding: Optional[List[float]] = None,
    route: str = "RETRIEVE",
) -> Optional[Dict[str, Any]]:
    doc_scope = _doc_scope_key(document_ids)
    key = make_cache_key(query, tenant_id, permission_scope, doc_scope, route)

    # 1. Exact cache lookup
    res = await db.execute(select(CacheEntry).where(CacheEntry.cache_key == key))
    entry = res.scalar_one_or_none()
    if entry is not None:
        return entry.response_payload

    # 2. Permission-aware semantic cache lookup
    if query_embedding:
        rows = await db.execute(
            select(CacheEntry).where(
                CacheEntry.tenant_id == tenant_id,
                CacheEntry.permission_scope == permission_scope,
                CacheEntry.index_version == settings.INDEX_VERSION,
            )
        )
        best_sim = 0.0
        best_payload: Optional[Dict[str, Any]] = None
        for row in rows.scalars():
            if row.query_embedding:
                sim = _cosine_sim(query_embedding, row.query_embedding)
                if sim > 0.94 and sim > best_sim:
                    best_sim = sim
                    best_payload = row.response_payload
        if best_payload is not None:
            return best_payload
    return None


async def store_cache(
    db: AsyncSession,
    query: str,
    tenant_id: str,
    permission_scope: str,
    document_ids: Optional[List[str]],
    payload: Dict[str, Any],
    query_embedding: Optional[List[float]] = None,
    route: str = "RETRIEVE",
) -> None:
    doc_scope = _doc_scope_key(document_ids)
    key = make_cache_key(query, tenant_id, permission_scope, doc_scope, route)
    existing = await db.get(CacheEntry, key)
    if existing:
        existing.response_payload = payload
        existing.query_embedding = query_embedding
    else:
        db.add(
            CacheEntry(
                cache_key=key,
                normalized_query=_normalize(query),
                tenant_id=tenant_id,
                permission_scope=permission_scope,
                index_version=settings.INDEX_VERSION,
                query_embedding=query_embedding,
                response_payload=payload,
            )
        )
    await db.commit()


async def invalidate_tenant_cache(db: AsyncSession, tenant_id: str) -> None:
    await db.execute(delete(CacheEntry).where(CacheEntry.tenant_id == tenant_id))
    await db.commit()
