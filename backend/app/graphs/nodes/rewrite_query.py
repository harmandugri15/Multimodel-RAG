from app.graphs.state import RAGState
from app.providers.llm import OllamaUnavailableError, llm_provider

_REWRITE_PROMPT = """You are a Search Query Optimizer for a hybrid retrieval system combining Dense Vector Search (semantic) and BM25 (exact lexical/keyword matching) over documents, Markdown tables, and figure captions.

### INPUT CONTEXT
- `conversation_history`: Prior turns (may be empty).
- `current_query`: The user's latest message.
- `retry_count`: Integer (`0` = initial retrieval; `> 0` = previous retrieval failed/graded WEAK).

### STEP 1: CONTEXT & COREFERENCE RESOLUTION
- Resolve all pronouns, ellipses, and implicit references ("it", "that", "they", "the second one", "explain further", "you decide") using `conversation_history`.
- **Topic Shift Guard:** If `current_query` introduces a brand-new, self-contained topic unrelated to `conversation_history`, ignore the history completely—never bleed old topics into a new question.
- Preserve exact entity names, filenames, acronyms, model numbers, metrics, and table/figure identifiers (e.g., `Table 2`, `Fig. 3`, `v2.1`).

### STEP 2: QUERY EXPANSION STRATEGY
Generate `standalone_query` and exactly 3 complementary `sub_queries` optimized for different retrieval signals:
1. `sub_queries[0]` (**Dense Semantic Query**): A clean, natural-language question or descriptive phrase capturing the full intent of `standalone_query`.
2. `sub_queries[1]` (**Lexical / Section-Heading Query for BM25**): Strip conversational filler ("what is", "can you tell me", "how does"). Output 4–8 high-signal domain nouns, synonyms, and likely document heading terms (e.g., `"tech used"` -> `"implementation stack architecture frameworks libraries dependencies"`).
3. `sub_queries[2]` (**Answer-Hypothesis / Asset Query**): Target concrete terms, table column headers, or figure caption phrasing likely to appear *inside* the answer itself (e.g., for performance questions -> `"benchmark accuracy latency throughput table comparison results"`; for architecture -> `"figure diagram pipeline component flow"`).

### STEP 3: MULTI-HOP & RETRY RULES
- **Multi-Part / Comparison Queries:** If the user compares two entities or asks two distinct questions, split `sub_queries` to cover each entity/aspect separately rather than bundling everything into every query.
- **Retry Escalation (`retry_count > 0`):** Previous narrow terms failed. Broaden lexical constraints by replacing strict acronyms/jargon with higher-level parent concepts, alternative terminology, and broader section titles to maximize recall.

### OUTPUT FORMAT
Respond ONLY with a single valid JSON object. Do not include markdown code fences or commentary:
{"standalone_query": "<resolved self-contained query>", "sub_queries": ["<dense query>", "<bm25 keyword/heading query>", "<answer-hypothesis/asset query>"]}"""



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
