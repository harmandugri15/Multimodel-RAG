from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.schemas import IngestionJobOut
from app.core.database import IngestionJob, get_db

router = APIRouter(prefix="/api/v1", tags=["ingestion"])


@router.get("/ingestion/{job_id}", response_model=IngestionJobOut)
async def get_ingestion_status(job_id: str, db: AsyncSession = Depends(get_db)):
    job = await db.get(IngestionJob, job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Ingestion job not found.")
    return IngestionJobOut(
        job_id=job.job_id,
        document_id=job.document_id,
        status=job.status,
        progress=job.progress,
        stage=job.stage,
        error_message=job.error_message,
        created_at=job.created_at,
        updated_at=job.updated_at,
    )
