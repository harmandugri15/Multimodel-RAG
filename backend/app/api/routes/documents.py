import shutil
from pathlib import Path
from typing import List

from fastapi import APIRouter, BackgroundTasks, Depends, File, HTTPException, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.schemas import DocumentOut, DocumentUploadResponse, YouTubeIngestRequest
from app.cache.store import invalidate_tenant_cache
from app.core.config import settings
from app.core.database import Asset, Document, IngestionJob, get_db, new_id
from app.core.security import UserContext, compute_sha256, get_user_context, validate_upload_file
from app.ingestion.media import extract_youtube_id, fetch_youtube_title
from app.ingestion.pipeline import run_ingestion_job
from app.retrieval.qdrant_store import qdrant_store

router = APIRouter(prefix="/api/v1", tags=["documents"])


@router.post("/documents", response_model=DocumentUploadResponse, status_code=status.HTTP_202_ACCEPTED)
async def upload_document(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    user: UserContext = Depends(get_user_context),
):
    suffix = validate_upload_file(file)
    safe_name = Path(file.filename).name
    existing_doc = await db.execute(
        select(Document.document_id)
        .where(
            Document.tenant_id == user.tenant_id,
            func.lower(Document.filename) == safe_name.lower(),
        )
        .limit(1)
    )
    if existing_doc.scalar_one_or_none() is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"A file named '{safe_name}' is already in your library. Remove it first or rename the new file.",
        )

    raw_bytes = await file.read()
    max_bytes = settings.MAX_UPLOAD_MB * 1024 * 1024
    if len(raw_bytes) > max_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"File exceeds {settings.MAX_UPLOAD_MB} MB limit.",
        )

    checksum = compute_sha256(raw_bytes)
    doc_id = new_id()
    job_id = new_id()

    doc_dir = settings.UPLOAD_DIR / doc_id
    doc_dir.mkdir(parents=True, exist_ok=True)
    dest_path = doc_dir / safe_name
    dest_path.write_bytes(raw_bytes)

    doc = Document(
        document_id=doc_id,
        tenant_id=user.tenant_id,
        owner_id=user.user_id,
        filename=safe_name,
        mime_type=file.content_type or f"application/{suffix.lstrip('.')}",
        storage_path=str(dest_path),
        checksum=checksum,
        version=1,
        status="queued",
        permissions=user.roles,
    )
    job = IngestionJob(
        job_id=job_id,
        document_id=doc_id,
        status="queued",
        progress=0,
        stage="queued",
    )
    db.add(doc)
    db.add(job)
    await db.commit()

    background_tasks.add_task(run_ingestion_job, doc_id, job_id)
    return DocumentUploadResponse(
        document_id=doc_id,
        job_id=job_id,
        filename=safe_name,
        status="queued",
    )


@router.post("/documents/youtube", response_model=DocumentUploadResponse, status_code=status.HTTP_202_ACCEPTED)
async def ingest_youtube_document(
    req: YouTubeIngestRequest,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
    user: UserContext = Depends(get_user_context),
):
    video_id = extract_youtube_id(req.url)
    if not video_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please provide a valid YouTube video URL (youtube.com/watch?v=... or youtu.be/...).",
        )

    checksum = f"youtube:{video_id}"
    existing = await db.execute(
        select(Document.document_id)
        .where(Document.tenant_id == user.tenant_id, Document.checksum == checksum)
        .limit(1)
    )
    if existing.scalar_one_or_none() is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This YouTube video is already in your library.",
        )

    title = fetch_youtube_title(req.url, video_id)
    display_name = f"{title} [YouTube]"
    doc_id = new_id()
    job_id = new_id()

    doc = Document(
        document_id=doc_id,
        tenant_id=user.tenant_id,
        owner_id=user.user_id,
        filename=display_name,
        mime_type="video/youtube",
        storage_path=req.url.strip(),
        checksum=checksum,
        version=1,
        status="queued",
        permissions=user.roles,
    )
    job = IngestionJob(
        job_id=job_id,
        document_id=doc_id,
        status="queued",
        progress=0,
        stage="queued",
    )
    db.add(doc)
    db.add(job)
    await db.commit()

    background_tasks.add_task(run_ingestion_job, doc_id, job_id)
    return DocumentUploadResponse(
        document_id=doc_id,
        job_id=job_id,
        filename=display_name,
        status="queued",
    )


@router.get("/documents", response_model=List[DocumentOut])
async def list_documents(
    db: AsyncSession = Depends(get_db),
    user: UserContext = Depends(get_user_context),
):
    res = await db.execute(
        select(Document)
        .where(Document.tenant_id == user.tenant_id)
        .order_by(Document.created_at.desc())
    )
    docs = res.scalars().all()
    return [
        DocumentOut(
            document_id=d.document_id,
            filename=d.filename,
            mime_type=d.mime_type,
            status=d.status,
            version=d.version,
            page_count=d.page_count,
            chunk_count=d.chunk_count,
            asset_count=d.asset_count,
            created_at=d.created_at,
        )
        for d in docs
    ]


@router.get("/documents/{document_id}", response_model=DocumentOut)
async def get_document(
    document_id: str,
    db: AsyncSession = Depends(get_db),
    user: UserContext = Depends(get_user_context),
):
    doc = await db.get(Document, document_id)
    if not doc or doc.tenant_id != user.tenant_id:
        raise HTTPException(status_code=404, detail="Document not found.")
    return DocumentOut(
        document_id=doc.document_id,
        filename=doc.filename,
        mime_type=doc.mime_type,
        status=doc.status,
        version=doc.version,
        page_count=doc.page_count,
        chunk_count=doc.chunk_count,
        asset_count=doc.asset_count,
        created_at=doc.created_at,
    )


@router.post("/documents/{document_id}/reindex", response_model=DocumentUploadResponse)
async def reindex_document(
    document_id: str,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
    user: UserContext = Depends(get_user_context),
):
    doc = await db.get(Document, document_id)
    if not doc or doc.tenant_id != user.tenant_id:
        raise HTTPException(status_code=404, detail="Document not found.")

    job_id = new_id()
    doc.status = "queued"
    doc.version += 1
    db.add(IngestionJob(job_id=job_id, document_id=document_id, status="queued", progress=0, stage="queued"))
    await db.commit()

    background_tasks.add_task(run_ingestion_job, document_id, job_id)
    return DocumentUploadResponse(
        document_id=doc.document_id,
        job_id=job_id,
        filename=doc.filename,
        status="queued",
    )


@router.delete("/documents/{document_id}")
async def delete_document(
    document_id: str,
    db: AsyncSession = Depends(get_db),
    user: UserContext = Depends(get_user_context),
):
    doc = await db.get(Document, document_id)
    if not doc or doc.tenant_id != user.tenant_id:
        raise HTTPException(status_code=404, detail="Document not found.")

    qdrant_store.delete_document(document_id)
    await db.delete(doc)
    await db.commit()
    await invalidate_tenant_cache(db, user.tenant_id)

    for folder in (settings.UPLOAD_DIR / document_id, settings.ASSETS_DIR / document_id):
        if folder.exists():
            shutil.rmtree(folder, ignore_errors=True)

    return {"status": "deleted", "document_id": document_id}


@router.get("/documents/{document_id}/file")
async def get_document_file(
    document_id: str,
    db: AsyncSession = Depends(get_db),
    user: UserContext = Depends(get_user_context),
):
    doc = await db.get(Document, document_id)
    if not doc or doc.tenant_id != user.tenant_id:
        raise HTTPException(status_code=404, detail="Document not found.")
    path = Path(doc.storage_path)
    if not path.exists():
        raise HTTPException(status_code=404, detail="Document file missing on disk.")
    return FileResponse(path, media_type=doc.mime_type)


@router.get("/assets/{asset_id}")
async def get_asset(
    asset_id: str,
    db: AsyncSession = Depends(get_db),
):
    asset = await db.get(Asset, asset_id)
    if not asset or not asset.storage_uri or not Path(asset.storage_uri).exists():
        raise HTTPException(status_code=404, detail="Asset not found.")
    return FileResponse(asset.storage_uri)
