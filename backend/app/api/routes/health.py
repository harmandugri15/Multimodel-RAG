from fastapi import APIRouter
from sqlalchemy import text

from app.api.schemas import HealthResponse
from app.core.database import AsyncSessionLocal
from app.providers.llm import llm_provider
from app.retrieval.qdrant_store import qdrant_store

router = APIRouter(tags=["health"])


@router.get("/health", response_model=HealthResponse)
async def health_check():
    sqlite_ok = "ok"
    try:
        async with AsyncSessionLocal() as db:
            await db.execute(text("SELECT 1"))
    except Exception:
        sqlite_ok = "error"

    qdrant_ok = "ok" if qdrant_store.health() else "error"
    ollama_models = await llm_provider.list_models()
    ollama_ok = "ok" if ollama_models else "unavailable"

    overall = "ok" if (sqlite_ok == "ok" and qdrant_ok == "ok") else "degraded"
    return HealthResponse(
        status=overall,
        sqlite=sqlite_ok,
        qdrant=qdrant_ok,
        ollama=ollama_ok,
        ollama_models=ollama_models,
    )
