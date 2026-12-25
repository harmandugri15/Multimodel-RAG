import threading
from dataclasses import dataclass
from typing import Any, Dict, List, Optional

from qdrant_client import QdrantClient, models

from app.core.config import settings
from app.ingestion.chunker import ChildChunk
from app.providers.embeddings import embedder

COLLECTION_NAME = "rag_chunks"
DENSE_DIM = 1024  # BGE-M3 dense output dimension


@dataclass
class RetrievedCandidate:
    chunk_id: str
    parent_id: str
    document_id: str
    filename: str
    page_number: int
    chunk_type: str
    text: str
    heading: Optional[str]
    asset_id: Optional[str]
    score: float


class QdrantHybridStore:
    """Local disk Qdrant store supporting dense + sparse BGE-M3 hybrid search with RRF."""

    def __init__(self) -> None:
        self._client: Optional[QdrantClient] = None
        self._lock = threading.Lock()

    @property
    def client(self) -> QdrantClient:
        if self._client is None:
            with self._lock:
                if self._client is None:
                    self._client = QdrantClient(path=str(settings.QDRANT_PATH))
                    self._ensure_collection()
        return self._client

    def _ensure_collection(self) -> None:
        assert self._client is not None
        if not self._client.collection_exists(COLLECTION_NAME):
            self._client.create_collection(
                collection_name=COLLECTION_NAME,
                vectors_config={
                    "dense": models.VectorParams(
                        size=DENSE_DIM,
                        distance=models.Distance.COSINE,
                    )
                },
                sparse_vectors_config={
                    "sparse": models.SparseVectorParams(
                        index=models.SparseIndexParams(on_disk=False)
                    )
                },
            )

    def health(self) -> bool:
        try:
            _ = self.client.get_collections()
            return True
        except Exception:
            return False

    def upsert_chunks(self, chunks: List[ChildChunk]) -> None:
        if not chunks:
            return
        embeddings = embedder.embed_texts([c.text for c in chunks])
        points: List[models.PointStruct] = []
        for chunk, emb in zip(chunks, embeddings):
            points.append(
                models.PointStruct(
                    id=chunk.chunk_id,
                    vector={
                        "dense": emb.dense,
                        "sparse": models.SparseVector(
                            indices=emb.sparse_indices,
                            values=emb.sparse_values,
                        ),
                    },
                    payload={
                        "chunk_id": chunk.chunk_id,
                        "parent_id": chunk.parent_id,
                        "document_id": chunk.document_id,
                        "tenant_id": chunk.tenant_id,
                        "filename": chunk.filename,
                        "heading": chunk.heading,
                        "page_number": chunk.page_number,
                        "text": chunk.text,
                        "chunk_type": chunk.chunk_type,
                        "asset_id": chunk.asset_id,
                        "permissions": chunk.permissions,
                        "index_version": settings.INDEX_VERSION,
                    },
                )
            )
        # Upsert in batches of 64
        for i in range(0, len(points), 64):
            self.client.upsert(collection_name=COLLECTION_NAME, points=points[i : i + 64])

    def delete_document(self, document_id: str) -> None:
        self.client.delete(
            collection_name=COLLECTION_NAME,
            points_selector=models.FilterSelector(
                filter=models.Filter(
                    must=[
                        models.FieldCondition(
                            key="document_id",
                            match=models.MatchValue(value=document_id),
                        )
                    ]
                )
            ),
        )

    def hybrid_search(
        self,
        query: str,
        tenant_id: str,
        document_ids: Optional[List[str]] = None,
        limit: int = 20,
    ) -> List[RetrievedCandidate]:
        if document_ids is not None and len(document_ids) == 0:
            return []

        emb = embedder.embed_query(query)

        must_conditions: List[models.Condition] = [
            models.FieldCondition(key="tenant_id", match=models.MatchValue(value=tenant_id)),
        ]
        if document_ids:
            must_conditions.append(
                models.FieldCondition(
                    key="document_id",
                    match=models.MatchAny(any=document_ids),
                )
            )

        query_filter = models.Filter(must=must_conditions)

        results = self.client.query_points(
            collection_name=COLLECTION_NAME,
            prefetch=[
                models.Prefetch(
                    query=emb.dense,
                    using="dense",
                    limit=settings.TOP_K_DENSE,
                    filter=query_filter,
                ),
                models.Prefetch(
                    query=models.SparseVector(
                        indices=emb.sparse_indices,
                        values=emb.sparse_values,
                    ),
                    using="sparse",
                    limit=settings.TOP_K_SPARSE,
                    filter=query_filter,
                ),
            ],
            query=models.FusionQuery(fusion=models.Fusion.RRF),
            limit=limit,
            with_payload=True,
        )

        candidates: List[RetrievedCandidate] = []
        for pt in results.points:
            p: Dict[str, Any] = pt.payload or {}
            candidates.append(
                RetrievedCandidate(
                    chunk_id=str(p.get("chunk_id", pt.id)),
                    parent_id=str(p.get("parent_id", "")),
                    document_id=str(p.get("document_id", "")),
                    filename=str(p.get("filename", "")),
                    page_number=int(p.get("page_number", 1)),
                    chunk_type=str(p.get("chunk_type", "text")),
                    text=str(p.get("text", "")),
                    heading=p.get("heading"),
                    asset_id=p.get("asset_id"),
                    score=float(pt.score or 0.0),
                )
            )
        return candidates


qdrant_store = QdrantHybridStore()
