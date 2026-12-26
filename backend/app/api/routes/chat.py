import json
import time
from typing import AsyncGenerator

from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.schemas import ChatRequest, ChatResponse, CitationOut, TraceMetadataOut
from app.core.config import settings
from app.core.database import AnswerRecord, Asset, AsyncSessionLocal, RetrievalTrace, get_db, new_id
from app.core.security import UserContext, get_user_context
from app.graphs.nodes.cache_lookup import cache_lookup_node
from app.graphs.nodes.classify_query import classify_query_node
from app.graphs.nodes.generate import _DIRECT_PROMPT, _RAG_PROMPT
from app.graphs.nodes.grade_retrieval import grade_retrieval_node
from app.graphs.nodes.input_guard import input_guard_node
from app.graphs.nodes.rerank import rerank_node
from app.graphs.nodes.retrieve import retrieve_node
from app.graphs.nodes.rewrite_query import rewrite_query_node
from app.graphs.nodes.verify_answer import verify_answer_node
from app.graphs.rag_graph import rag_graph
from app.providers.llm import OllamaUnavailableError, llm_provider

router = APIRouter(prefix="/api/v1", tags=["chat"])


def _build_initial_state(req: ChatRequest, user: UserContext, request_id: str) -> dict:
    return {
        "request_id": request_id,
        "tenant_id": user.tenant_id,
        "user_id": user.user_id,
        "permission_scope": user.permission_scope,
        "query_original": req.query,
        "history": [m.model_dump() for m in req.history],
        "document_ids": req.document_ids,
        "answer_mode": req.answer_mode,
        "retry_count": 0,
        "regen_count": 0,
        "cache_hit": False,
    }


def _compute_confidence(result: dict, citations: list, route: str) -> int:
    """Compute a grounded 0-100 confidence score from retrieval scores, verification, and route."""
    if result.get("abstention_reason"):
        return 15
    if route in {"REFUSE", "OUT_OF_SCOPE", "CLARIFY"}:
        return 95
    if route == "DIRECT":
        rc = float(result.get("route_confidence", 0.9))
        return max(60, min(99, round(rc * 100)))

    # RETRIEVE route: combine top rerank score + mean citation score + verification status
    scores = [float(c.score) for c in citations if c.score is not None]
    if not scores:
        scores = [
            float(item.get("rerank_score", item.get("score", 0.0)))
            for item in (result.get("reranked") or [])
        ]
    if not scores:
        return 30

    top_s = max(scores)
    mean_s = sum(scores[:3]) / len(scores[:3])
    if top_s >= 0.05:
        raw = (0.7 * top_s + 0.3 * mean_s) * 100
        conf = max(55, min(98, round(raw)))
    else:
        # Broad summary / cross-doc comparison where literal cross-encoder scores are small
        conf = min(88, 64 + len(scores) * 4)

    if result.get("verification_status") == "passed_with_cleanup":
        conf = max(40, conf - 10)
    return int(conf)


def _to_chat_response(result: dict, request_id: str, latency_ms: float) -> ChatResponse:
    route = result.get("route", "RETRIEVE")
    citations = [CitationOut(**c) for c in (result.get("citations") or [])]
    reranked = result.get("reranked") or []
    candidate_scores = [
        {
            "chunk_id": item["chunk_id"],
            "filename": item["filename"],
            "page_number": item["page_number"],
            "rerank_score": round(float(item.get("rerank_score", item.get("score", 0.0))), 4),
        }
        for item in reranked
    ]

    confidence = _compute_confidence(result, citations, route)

    trace = TraceMetadataOut(
        request_id=request_id,
        route=route,
        route_reason=result.get("route_reason", ""),
        cache_hit=bool(result.get("cache_hit", False)),
        rewritten_query=result.get("rewritten_query"),
        sub_queries=result.get("sub_queries") or [],
        retry_count=int(result.get("retry_count", 0)),
        retrieval_grade=result.get("retrieval_grade"),
        verification_status=result.get("verification_status", "not_applicable"),
        latency_ms=round(latency_ms, 1),
        confidence=confidence,
        candidate_scores=candidate_scores,
    )

    return ChatResponse(
        request_id=request_id,
        answer=result.get("answer", ""),
        citations=citations,
        route=route,
        retrieval_performed=(route == "RETRIEVE" and not result.get("cache_hit", False)),
        abstention_reason=result.get("abstention_reason"),
        confidence=confidence,
        trace=trace,
    )


async def _persist_trace(db: AsyncSession, result: dict, resp: ChatResponse, user: UserContext) -> None:
    db.add(
        RetrievalTrace(
            request_id=resp.request_id,
            tenant_id=user.tenant_id,
            user_id=user.user_id,
            query_original=result.get("query_original", ""),
            query_rewritten=resp.trace.rewritten_query,
            route=resp.route,
            cache_hit=resp.trace.cache_hit,
            candidate_ids=[c.chunk_id for c in resp.citations],
            scores=resp.trace.candidate_scores,
            retry_count=resp.trace.retry_count,
            decision=resp.trace.retrieval_grade or resp.route,
            latency_ms=resp.trace.latency_ms,
        )
    )
    db.add(
        AnswerRecord(
            request_id=resp.request_id,
            answer_text=resp.answer,
            citation_ids=[c.citation_id for c in resp.citations],
            verification_status=resp.trace.verification_status,
            model_id=settings.OLLAMA_TEXT_MODEL,
        )
    )
    await db.commit()


@router.post("/chat")
async def chat_endpoint(
    req: ChatRequest,
    db: AsyncSession = Depends(get_db),
    user: UserContext = Depends(get_user_context),
):
    request_id = new_id()
    init_state = _build_initial_state(req, user, request_id)
    start = time.perf_counter()

    if not req.stream:
        result = await rag_graph.ainvoke(init_state)
        latency_ms = (time.perf_counter() - start) * 1000
        resp = _to_chat_response(result, request_id, latency_ms)
        await _persist_trace(db, result, resp, user)
        return resp

    async def event_stream() -> AsyncGenerator[str, None]:
        try:
            state = dict(init_state)

            # Layer 1: Guard -> Classify -> Cache
            yield f"event: stage\ndata: {json.dumps({'node': 'input_guard'})}\n\n"
            state = await input_guard_node(state)

            if state.get("is_safe", True):
                yield f"event: stage\ndata: {json.dumps({'node': 'classify'})}\n\n"
                state = await classify_query_node(state)

                yield f"event: stage\ndata: {json.dumps({'node': 'cache_lookup'})}\n\n"
                state = await cache_lookup_node(state)

            if state.get("cache_hit"):
                latency_ms = (time.perf_counter() - start) * 1000
                resp = _to_chat_response(state, request_id, latency_ms)
                await _persist_trace(db, state, resp, user)
                yield f"event: done\ndata: {resp.model_dump_json()}\n\n"
                return

            route = state.get("route", "RETRIEVE")

            # Layer 2: Retrieval + Bounded Retry (if RETRIEVE)
            if route == "RETRIEVE":
                while True:
                    yield f"event: stage\ndata: {json.dumps({'node': 'rewrite'})}\n\n"
                    state = await rewrite_query_node(state)

                    yield f"event: stage\ndata: {json.dumps({'node': 'retrieve'})}\n\n"
                    state = await retrieve_node(state)

                    yield f"event: stage\ndata: {json.dumps({'node': 'rerank'})}\n\n"
                    state = await rerank_node(state)

                    yield f"event: stage\ndata: {json.dumps({'node': 'grade'})}\n\n"
                    state = await grade_retrieval_node(state)

                    grade = state.get("retrieval_grade", "EMPTY")
                    if grade in {"WEAK", "EMPTY"} and state.get("retry_count", 0) <= settings.MAX_RETRIEVAL_RETRIES:
                        continue
                    break

            # Layer 3: Real-time token streaming from Ollama for DIRECT & SUFFICIENT RETRIEVE
            streamed_answer = ""
            if route == "DIRECT":
                yield f"event: stage\ndata: {json.dumps({'node': 'generate'})}\n\n"
                history_msgs = [
                    {"role": m["role"], "content": m["content"][:1000]}
                    for m in (state.get("history") or [])[-6:]
                ]
                try:
                    async for tok in llm_provider.stream_chat(
                        [
                            {"role": "system", "content": _DIRECT_PROMPT},
                            *history_msgs,
                            {"role": "user", "content": state["query_original"]},
                        ]
                    ):
                        streamed_answer += tok
                        yield f"event: token\ndata: {json.dumps({'token': tok})}\n\n"
                    state["answer"] = streamed_answer.strip()
                    state["verification_status"] = "not_applicable"
                except OllamaUnavailableError as exc:
                    state["answer"] = f"Local Ollama is not available yet: {exc}"
                    state["verification_status"] = "not_applicable"

            elif route == "RETRIEVE" and state.get("retrieval_grade") == "SUFFICIENT" and (state.get("context_text") or "").strip():
                yield f"event: stage\ndata: {json.dumps({'node': 'generate'})}\n\n"
                from app.graphs.nodes.rerank import _TABLE_QUERY_RE
                table_citations = [
                    c for c in (state.get("citations") or [])
                    if c.get("chunk_type") == "table" and c.get("structured_content")
                ]
                if _TABLE_QUERY_RE.search(state["query_original"]) and table_citations:
                    # Stream the actual extracted Markdown tables directly so they are never replaced by an index summary
                    parts = []
                    for tc in table_citations[:5]:
                        block = f"### {tc['filename']} (Page {tc['page_number']}) [{tc['citation_id']}]\n\n{tc['structured_content']}\n"
                        parts.append(block)
                    direct_tables = "\n".join(parts)
                    for chunk_start in range(0, len(direct_tables), 32):
                        tok = direct_tables[chunk_start : chunk_start + 32]
                        streamed_answer += tok
                        yield f"event: token\ndata: {json.dumps({'token': tok})}\n\n"
                    state["answer"] = streamed_answer.strip()
                    state["abstention_reason"] = None
                else:
                    context_text = state["context_text"]
                    visual_notes = []
                    fig_citations = [
                        c for c in (state.get("citations") or [])
                        if c.get("asset_id") and c.get("chunk_type") in {"figure", "image"}
                    ][:2]
                    if fig_citations:
                        from pathlib import Path
                        async with AsyncSessionLocal() as adb:
                            for fc in fig_citations:
                                asset = await adb.get(Asset, fc["asset_id"])
                                if asset and asset.storage_uri and not asset.structured_content:
                                    try:
                                        desc = await llm_provider.describe_image(Path(asset.storage_uri))
                                        if desc:
                                            asset.structured_content = desc
                                            await adb.commit()
                                            visual_notes.append(f"[{fc['citation_id']} Visual Description]: {desc}")
                                    except OllamaUnavailableError:
                                        break
                    enriched_context = (
                        context_text + "\n\n---\n\n" + "\n\n".join(visual_notes)
                        if visual_notes
                        else context_text
                    )
                    history_msgs = [
                        {"role": m["role"], "content": m["content"][:800]}
                        for m in (state.get("history") or [])[-4:]
                        if not str(m.get("content", "")).startswith("Insufficient evidence")
                    ]
                    system_prompt = _RAG_PROMPT.format(answer_mode=state.get("answer_mode", "detailed"))
                    user_msg = (
                        f"Answer ONLY the current question below using <evidence>. Do not answer an earlier question from chat history.\n\n"
                        f"Current Question: {state['query_original']}\n\n"
                        f"<evidence>\n{enriched_context}\n</evidence>"
                    )
                    try:
                        async for tok in llm_provider.stream_chat(
                            [
                                {"role": "system", "content": system_prompt},
                                *history_msgs,
                                {"role": "user", "content": user_msg},
                            ],
                            temperature=0.1,
                        ):
                            streamed_answer += tok
                            yield f"event: token\ndata: {json.dumps({'token': tok})}\n\n"
                        state["answer"] = streamed_answer.strip()
                        state["abstention_reason"] = None
                    except OllamaUnavailableError as exc:
                        state["answer"] = f"Retrieved {len(state.get('citations', []))} relevant evidence passage(s), but Ollama could not generate a synthesis yet: {exc}"
                        state["abstention_reason"] = "llm_unavailable"
            else:
                # REFUSE, OUT_OF_SCOPE, CLARIFY, or abstention
                from app.graphs.nodes.generate import generate_node
                yield f"event: stage\ndata: {json.dumps({'node': 'generate'})}\n\n"
                state = await generate_node(state)

            yield f"event: stage\ndata: {json.dumps({'node': 'verify'})}\n\n"
            state = await verify_answer_node(state)

            latency_ms = (time.perf_counter() - start) * 1000
            resp = _to_chat_response(state, request_id, latency_ms)
            await _persist_trace(db, state, resp, user)
            yield f"event: done\ndata: {resp.model_dump_json()}\n\n"
        except Exception as exc:
            yield f"event: error\ndata: {json.dumps({'detail': str(exc)})}\n\n"

    return StreamingResponse(event_stream(), media_type="text/event-stream")
