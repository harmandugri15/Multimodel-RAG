import uuid
from datetime import datetime, timezone
from typing import AsyncGenerator

from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    JSON,
)
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import declarative_base

from app.core.config import settings

engine = create_async_engine(settings.SQLITE_URL, echo=False, future=True)
AsyncSessionLocal = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
Base = declarative_base()


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def new_id() -> str:
    return str(uuid.uuid4())


class Document(Base):
    __tablename__ = "documents"

    document_id = Column(String, primary_key=True, default=new_id)
    tenant_id = Column(String, nullable=False, index=True)
    owner_id = Column(String, nullable=False, index=True)
    filename = Column(String, nullable=False)
    mime_type = Column(String, nullable=False)
    storage_path = Column(String, nullable=False)
    checksum = Column(String, nullable=False, index=True)
    version = Column(Integer, default=1, nullable=False)
    status = Column(String, default="queued", nullable=False)  # queued, processing, completed, failed
    page_count = Column(Integer, default=0)
    chunk_count = Column(Integer, default=0)
    asset_count = Column(Integer, default=0)
    permissions = Column(JSON, default=list)
    created_at = Column(DateTime(timezone=True), default=utcnow)


class IngestionJob(Base):
    __tablename__ = "ingestion_jobs"

    job_id = Column(String, primary_key=True, default=new_id)
    document_id = Column(String, ForeignKey("documents.document_id", ondelete="CASCADE"), nullable=False)
    status = Column(String, default="queued", nullable=False)
    progress = Column(Integer, default=0)
    stage = Column(String, default="queued")
    error_message = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


class Asset(Base):
    __tablename__ = "assets"

    asset_id = Column(String, primary_key=True, default=new_id)
    document_id = Column(String, ForeignKey("documents.document_id", ondelete="CASCADE"), nullable=False, index=True)
    asset_type = Column(String, nullable=False)  # table, figure, image, page
    page_number = Column(Integer, default=1)
    storage_uri = Column(String, nullable=True)
    caption = Column(Text, nullable=True)
    structured_content = Column(Text, nullable=True)
    bounding_box = Column(JSON, nullable=True)
    metadata_json = Column(JSON, default=dict)


class ParentChunk(Base):
    __tablename__ = "parent_chunks"

    parent_id = Column(String, primary_key=True, default=new_id)
    document_id = Column(String, ForeignKey("documents.document_id", ondelete="CASCADE"), nullable=False, index=True)
    tenant_id = Column(String, nullable=False, index=True)
    heading = Column(String, nullable=True)
    page_number = Column(Integer, default=1)
    text = Column(Text, nullable=False)
    chunk_type = Column(String, default="text")  # text, table, figure
    asset_id = Column(String, nullable=True)
    metadata_json = Column(JSON, default=dict)


class RetrievalTrace(Base):
    __tablename__ = "retrieval_traces"

    request_id = Column(String, primary_key=True, default=new_id)
    tenant_id = Column(String, nullable=False)
    user_id = Column(String, nullable=False)
    query_original = Column(Text, nullable=False)
    query_rewritten = Column(Text, nullable=True)
    route = Column(String, nullable=False)
    cache_hit = Column(Boolean, default=False)
    candidate_ids = Column(JSON, default=list)
    scores = Column(JSON, default=list)
    retry_count = Column(Integer, default=0)
    decision = Column(String, nullable=False)
    latency_ms = Column(Float, default=0.0)
    created_at = Column(DateTime(timezone=True), default=utcnow)


class AnswerRecord(Base):
    __tablename__ = "answers"

    answer_id = Column(String, primary_key=True, default=new_id)
    request_id = Column(String, ForeignKey("retrieval_traces.request_id", ondelete="CASCADE"), nullable=False)
    answer_text = Column(Text, nullable=False)
    citation_ids = Column(JSON, default=list)
    verification_status = Column(String, default="not_applicable")
    model_id = Column(String, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow)


class FeedbackRecord(Base):
    __tablename__ = "feedback"

    feedback_id = Column(String, primary_key=True, default=new_id)
    request_id = Column(String, nullable=False, index=True)
    useful = Column(Boolean, nullable=False)
    citation_issue = Column(Boolean, default=False)
    comment = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow)


class CacheEntry(Base):
    __tablename__ = "cache_entries"

    cache_key = Column(String, primary_key=True)
    normalized_query = Column(Text, nullable=False, index=True)
    tenant_id = Column(String, nullable=False, index=True)
    permission_scope = Column(String, nullable=False)
    index_version = Column(String, nullable=False)
    query_embedding = Column(JSON, nullable=True)
    response_payload = Column(JSON, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow)


async def init_db() -> None:
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    async with AsyncSessionLocal() as session:
        yield session
