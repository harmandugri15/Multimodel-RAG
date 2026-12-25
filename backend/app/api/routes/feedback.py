from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.schemas import FeedbackRequest, FeedbackResponse
from app.core.database import FeedbackRecord, get_db, new_id

router = APIRouter(prefix="/api/v1", tags=["feedback"])


@router.post("/feedback", response_model=FeedbackResponse)
async def submit_feedback(req: FeedbackRequest, db: AsyncSession = Depends(get_db)):
    fid = new_id()
    db.add(
        FeedbackRecord(
            feedback_id=fid,
            request_id=req.request_id,
            useful=req.useful,
            citation_issue=req.citation_issue,
            comment=req.comment,
        )
    )
    await db.commit()
    return FeedbackResponse(feedback_id=fid, status="recorded")
