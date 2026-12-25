import threading
from dataclasses import dataclass
from typing import Dict, List

from app.core.config import settings


@dataclass
class HybridEmbedding:
    dense: List[float]
    sparse_indices: List[int]
    sparse_values: List[float]


class BGEM3Embedder:
    """Lazy-loaded full BGE-M3 dense + sparse embedding provider."""

    def __init__(self) -> None:
        self._model = None
        self._lock = threading.Lock()

    def _load(self):
        if self._model is None:
            with self._lock:
                if self._model is None:
                    from FlagEmbedding import BGEM3FlagModel

                    use_fp16 = settings.EMBEDDING_DEVICE != "cpu"
                    self._model = BGEM3FlagModel(
                        settings.EMBEDDING_MODEL,
                        use_fp16=use_fp16,
                        device=settings.EMBEDDING_DEVICE,
                    )
        return self._model

    def embed_texts(self, texts: List[str]) -> List[HybridEmbedding]:
        if not texts:
            return []
        model = self._load()
        output = model.encode(
            texts,
            batch_size=settings.EMBEDDING_BATCH_SIZE,
            return_dense=True,
            return_sparse=True,
            return_colbert_vecs=False,
        )
        dense_vecs = output["dense_vecs"]
        lexical_weights: List[Dict] = output["lexical_weights"]

        results: List[HybridEmbedding] = []
        for dense, lex in zip(dense_vecs, lexical_weights):
            indices: List[int] = []
            values: List[float] = []
            for token_id, weight in lex.items():
                w = float(weight)
                if w > 0:
                    indices.append(int(token_id))
                    values.append(w)
            results.append(
                HybridEmbedding(
                    dense=[float(x) for x in dense],
                    sparse_indices=indices,
                    sparse_values=values,
                )
            )
        return results

    def embed_query(self, text: str) -> HybridEmbedding:
        return self.embed_texts([text])[0]


embedder = BGEM3Embedder()
