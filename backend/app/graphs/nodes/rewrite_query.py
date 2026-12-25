from app.graphs.state import RAGState
from app.providers.llm import OllamaUnavailableError, llm_provider

_REWRITE_PROMPT = """You are a Search Query Optimizer for a hybrid dense + keyword (BM25) document RAG system.
Given the conversation history and the user's current query, produce search queries that make finding the answer in documents, tables, and figure captions as easy as possible:

1. Resolve any pronouns or follow-ups ("it", "that", "they", "you can decide", "the second one") using the previous user question in history. Never replace an independent question with a previous topic.
2. Produce:
   - "standalone_query": a clear, self-contained version of the user's question.
   - "sub_queries": 3 short, distinct search queries covering different ways the answer might appear in a document:
     (a) the clean standalone query,
     (b) synonym / section-heading phrasing (e.g., "tech used" -> "required implementation stack technology tools frameworks", "diagram" -> "architecture diagram figure overview"),
     (c) concrete content/table keywords likely to appear in the answer (e.g., "framework library database model API" or "encoder decoder attention layer").
3. If retry_count > 0, broaden the terms further to maximize recall.

Respond ONLY with JSON:
{"standalone_query": "...", "sub_queries": ["...", "...", "..."]}"""


async def rewrite_query_node(state: RAGState) -> RAGState:
    query = state["query_original"]
    retry_count = state.get("retry_count", 0)
    history = state.get("history") or []
    history_snippet = "\n".join(f"{m['role']}: {m['content'][:200]}" for m in history[-4:])

    prompt_input = (
        f"Retry count: {retry_count}\n"
        f"Previous rewritten query: {state.get('rewritten_query', '')}\n"
        f"History:\n{history_snippet}\n\n"
        f"Original query: {query}"
    )

    try:
        res = await llm_provider.chat_json(
            [
                {"role": "system", "content": _REWRITE_PROMPT},
                {"role": "user", "content": prompt_input},
            ]
        )
        rewritten = str(res.get("standalone_query") or query).strip()
        raw_subs = res.get("sub_queries") or []
        if not isinstance(raw_subs, list):
            raw_subs = []
        sub_queries = [str(sq).strip() for sq in raw_subs if str(sq).strip()]
        # Always preserve the standalone query for exact BM25 matching
        if rewritten and rewritten.lower() not in {s.lower() for s in sub_queries}:
            sub_queries.insert(0, rewritten)
        sub_queries = sub_queries[:3] or [rewritten]
        return {
            **state,
            "rewritten_query": rewritten,
            "sub_queries": sub_queries,
        }
    except OllamaUnavailableError:
        return {
            **state,
            "rewritten_query": query,
            "sub_queries": [query],
        }
