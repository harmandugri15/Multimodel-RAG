from datetime import datetime
from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, Field


class DocumentOut(BaseModel):
    document_id: str
    filename: str
    mime_type: str
    status: str
    version: int
    page_count: int
    chunk_count: int
    asset_count: int
    created_at: datetime


class DocumentUploadResponse(BaseModel):
    document_id: str
    job_id: str
    filename: str
    status: str


class YouTubeIngestRequest(BaseModel):
    url: str = Field(..., min_length=8, max_length=500)


class IngestionJobOut(BaseModel):
    job_id: str
    document_id: str
    status: str
    progress: int
    stage: str
    error_message: Optional[str] = None
    created_at: datetime
    updated_at: datetime


class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str


class ChatRequest(BaseModel):
    query: str = Field(..., min_length=1, max_length=4000)
    history: List[ChatMessage] = Field(default_factory=list)
    document_ids: Optional[List[str]] = None
    answer_mode: Literal["concise", "detailed", "comparison", "json"] = "detailed"
    stream: bool = False


class CitationOut(BaseModel):
    citation_id: str
    chunk_id: str
    document_id: str
    filename: str
    page_number: int
    chunk_type: str
    excerpt: str
    score: float
    asset_id: Optional[str] = None
    asset_url: Optional[str] = None
    structured_content: Optional[str] = None
    start_seconds: Optional[float] = None
    end_seconds: Optional[float] = None
    source_url: Optional[str] = None


class TraceMetadataOut(BaseModel):
    request_id: str
    route: str
    route_reason: str
    cache_hit: bool
    rewritten_query: Optional[str] = None
    sub_queries: List[str] = Field(default_factory=list)
    retry_count: int = 0
    retrieval_grade: Optional[str] = None
    verification_status: str = "not_applicable"
    latency_ms: float = 0.0
    confidence: Optional[int] = None
    candidate_scores: List[Dict[str, Any]] = Field(default_factory=list)


class ChatResponse(BaseModel):
    request_id: str
    answer: str
    citations: List[CitationOut] = Field(default_factory=list)
    route: str
    retrieval_performed: bool
    abstention_reason: Optional[str] = None
    confidence: Optional[int] = None
    trace: TraceMetadataOut


class SearchRequest(BaseModel):
    query: str = Field(..., min_length=1, max_length=2000)
    document_ids: Optional[List[str]] = None
    top_k: int = Field(default=8, ge=1, le=30)


class SearchResponse(BaseModel):
    query: str
    results: List[CitationOut]


class FeedbackRequest(BaseModel):
    request_id: str
    useful: bool
    citation_issue: bool = False
    comment: Optional[str] = None


class FeedbackResponse(BaseModel):
    feedback_id: str
    status: str = "recorded"


class HealthResponse(BaseModel):
    status: str
    sqlite: str
    qdrant: str
    ollama: str
    ollama_models: List[str] = Field(default_factory=list)
