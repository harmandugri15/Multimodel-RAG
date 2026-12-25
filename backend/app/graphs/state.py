from typing import Any, Dict, List, Optional, TypedDict


class RAGState(TypedDict, total=False):
    request_id: str
    tenant_id: str
    user_id: str
    permission_scope: str
    query_original: str
    history: List[Dict[str, str]]
    document_ids: Optional[List[str]]
    answer_mode: str

    # Layer 1: Query Intelligence
    is_safe: bool
    guard_reason: str
    route: str  # DIRECT, RETRIEVE, CLARIFY, REFUSE, OUT_OF_SCOPE
    route_reason: str
    route_confidence: float
    cache_hit: bool
    rewritten_query: str
    sub_queries: List[str]

    # Layer 2: Retrieval Intelligence
    candidates: List[Dict[str, Any]]
    reranked: List[Dict[str, Any]]
    retrieval_grade: str  # SUFFICIENT, WEAK, EMPTY
    grade_reason: str
    retry_count: int

    # Layer 3: Generation Intelligence
    context_text: str
    citations: List[Dict[str, Any]]
    answer: str
    abstention_reason: Optional[str]
    verification_status: str  # passed, regenerated, abstained, not_applicable
    regen_count: int
