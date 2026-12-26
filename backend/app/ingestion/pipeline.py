import asyncio
from pathlib import Path
from typing import Dict

from sqlalchemy import delete

from app.cache.store import invalidate_tenant_cache
from app.core.config import settings
from app.core.database import Asset, AsyncSessionLocal, Document, IngestionJob, ParentChunk, new_id
from app.ingestion.chunker import build_parent_child_chunks
from app.ingestion.parser import parse_document_sync
from app.providers.llm import OllamaUnavailableError, llm_provider
from app.retrieval.qdrant_store import qdrant_store


async def _update_job(job_id: str, status: str, progress: int, stage: str, error: str | None = None) -> None:
    async with AsyncSessionLocal() as db:
        job = await db.get(IngestionJob, job_id)
        if job:
            job.status = status
            job.progress = progress
            job.stage = stage
            job.error_message = error
            await db.commit()


async def run_ingestion_job(document_id: str, job_id: str) -> None:
    """Async background worker for parsing, captioning, chunking, and Qdrant indexing."""
    try:
        async with AsyncSessionLocal() as db:
            doc = await db.get(Document, document_id)
            if not doc:
                await _update_job(job_id, "failed", 0, "error", "Document record not found.")
                return
            doc.status = "processing"
            await db.commit()
            file_path = Path(doc.storage_path)
            raw_storage_path = doc.storage_path
            mime_type = doc.mime_type
            tenant_id = doc.tenant_id
            filename = doc.filename

        await _update_job(job_id, "processing", 15, "parsing")
        if mime_type == "video/youtube":
            from app.ingestion.media import parse_youtube_sync

            parsed = await asyncio.to_thread(parse_youtube_sync, raw_storage_path, document_id)
        else:
            parsed = await asyncio.to_thread(parse_document_sync, file_path, document_id)

        # Optional VLM captioning for figures/images
        if settings.ENABLE_VLM_CAPTIONING:
            await _update_job(job_id, "processing", 40, "captioning_visuals")
            for block in parsed.blocks:
                if block.block_type in {"figure", "image"} and block.asset_path:
                    try:
                        desc = await llm_provider.describe_image(Path(block.asset_path))
                        if desc:
                            block.text = f"{block.caption or ''}\n{desc}".strip()
                    except OllamaUnavailableError:
                        pass

        # Save Assets in SQLite & build block-index -> asset_id map
        await _update_job(job_id, "processing", 55, "saving_assets")
        asset_map: Dict[int, str] = {}
        async with AsyncSessionLocal() as db:
            # Clear prior assets/parents if re-indexing
            await db.execute(delete(Asset).where(Asset.document_id == document_id))
            await db.execute(delete(ParentChunk).where(ParentChunk.document_id == document_id))

            for idx, block in enumerate(parsed.blocks):
                if block.block_type in {"table", "figure", "image"}:
                    aid = new_id()
                    asset_map[idx] = aid
                    db.add(
                        Asset(
                            asset_id=aid,
                            document_id=document_id,
                            asset_type=block.block_type,
                            page_number=block.page_number,
                            storage_uri=block.asset_path,
                            caption=block.caption,
                            structured_content=block.structured_content,
                            bounding_box=block.bounding_box,
                        )
                    )
            await db.commit()

        await _update_job(job_id, "processing", 70, "chunking")
        parents, children = build_parent_child_chunks(
            parsed=parsed,
            document_id=document_id,
            tenant_id=tenant_id,
            filename=filename,
            asset_map=asset_map,
        )

        async with AsyncSessionLocal() as db:
            for p in parents:
                db.add(
                    ParentChunk(
                        parent_id=p.parent_id,
                        document_id=p.document_id,
                        tenant_id=p.tenant_id,
                        heading=p.heading,
                        page_number=p.page_number,
                        text=p.text,
                        chunk_type=p.chunk_type,
                        asset_id=p.asset_id,
                        metadata_json=p.metadata,
                    )
                )
            await db.commit()

        await _update_job(job_id, "processing", 85, "embedding_and_indexing")
        # Guard against document deleted while parsing/chunking
        async with AsyncSessionLocal() as db:
            if not await db.get(Document, document_id):
                return
        await asyncio.to_thread(qdrant_store.delete_document, document_id)
        await asyncio.to_thread(qdrant_store.upsert_chunks, children)

        async with AsyncSessionLocal() as db:
            doc = await db.get(Document, document_id)
            if doc:
                doc.status = "completed"
                doc.page_count = parsed.page_count
                doc.chunk_count = len(children)
                doc.asset_count = len(asset_map)
                await db.commit()
            await invalidate_tenant_cache(db, tenant_id)

        await _update_job(job_id, "completed", 100, "completed")
    except Exception as exc:
        async with AsyncSessionLocal() as db:
            doc = await db.get(Document, document_id)
            if doc:
                doc.status = "failed"
                await db.commit()
        await _update_job(job_id, "failed", 0, "error", str(exc))
