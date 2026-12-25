import threading
from typing import List

from app.core.config import settings


class BGEReranker:
    """Lazy-loaded full BGE-Reranker-Large cross-encoder."""

    def __init__(self) -> None:
        self._model = None
        self._lock = threading.Lock()

    def _load(self):
        if self._model is None:
            with self._lock:
                if self._model is None:
                    from FlagEmbedding import FlagReranker

                    use_fp16 = settings.RERANKER_DEVICE != "cpu"
                    self._model = FlagReranker(
                        settings.RERANKER_MODEL,
                        use_fp16=use_fp16,
                        device=settings.RERANKER_DEVICE,
                    )
        return self._model

    def score(self, query: str, passages: List[str]) -> List[float]:
        if not passages:
            return []
        model = self._load()
        pairs = [[query, p] for p in passages]
        scores = model.compute_score(pairs, normalize=True)
        if isinstance(scores, (int, float)):
            return [float(scores)]
        return [float(s) for s in scores]


reranker = BGEReranker()
