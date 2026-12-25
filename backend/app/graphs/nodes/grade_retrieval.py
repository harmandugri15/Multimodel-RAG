import re

from app.core.config import settings
from app.graphs.state import RAGState
from app.providers.llm import OllamaUnavailableError, llm_provider

_METADATA_QUERY_RE = re.compile(
    r"\b(name of (the )?document|which document|what document|what file|knowledge\s*base|how many (pages|tables|figures|images|chunks)|what\s+(other\s+)?(tables?|images?|figures?)|other\s+tables?|all\s+(the\s+)?tables?|list\s+(the\s+)?tables?)\b",
    re.IGNORECASE,
)

_COMPARISON_QUERY_RE = re.compile(
    r"\b(in common|similar|similarities|different|differences|differ|compare|comparison|contrast|both documents|these \d+ documents|two documents)\b",
    re.IGNORECASE,
)

_ANALYTICAL_QUERY_RE = re.compile(
    r"\b(viva|quiz|questions?\s+(can\s+be|to\s+be|framed|from)|interview|mcq|flashcards?|key\s+points|takeaways|explain|how\s+does)\b",
    re.IGNORECASE,
)

_GRADER_PROMPT = """You are a Retrieval Relevance Grader.
Given the user query and retrieved document excerpts, decide if the evidence is SUFFICIENT or WEAK to answer the query.
Rules:
- Treat synonyms and related terminology as matching (e.g. "tech used" matches "implementation stack", "technology stack", "tools", "frameworks", "models", "architecture").
- For generative/analytical queries based on the document (e.g. "viva questions", "quiz", "key takeaways", "explain"), any topical excerpts from the document are SUFFICIENT.
- If `[Document Metadata & Asset Inventory]` at the top of the excerpts answers a question about document names, filenames, page counts, or table/figure counts, mark it SUFFICIENT.
- For cross-document comparison queries (e.g. "common", "different", "compare"), excerpts from the documents are SUFFICIENT even if neither document mentions the other.
- For broad/summary queries (e.g. "summarize", "overview", "describe"), excerpts from the document are SUFFICIENT.
- If the user asks about a figure, diagram, or table and a matching figure/table reference or nearby section is present, mark it SUFFICIENT.
Respond ONLY with JSON:
{"grade": "SUFFICIENT|WEAK", "reason": "brief explanation"}"""


async def grade_retrieval_node(state: RAGState) -> RAGState:
    """Layer 2: Assess evidence sufficiency and control bounded retries."""
    reranked = state.get("reranked") or []
    retry_count = state.get("retry_count", 0)

    if not reranked:
        return {
            **state,
            "retrieval_grade": "EMPTY",
            "grade_reason": "No matching chunks found in indexed documents.",
            "retry_count": retry_count + 1,
        }

    top_score = float(reranked[0].get("rerank_score", 0.0))
    if top_score < settings.RETRIEVAL_SCORE_THRESHOLD:
        return {
            **state,
            "retrieval_grade": "WEAK",
            "grade_reason": f"Top rerank score ({top_score:.4f}) below threshold ({settings.RETRIEVAL_SCORE_THRESHOLD}).",
            "retry_count": retry_count + 1,
        }

    # Fast path: strong cross-encoder score skips an extra LLM grader call
    if top_score >= 0.01:
        return {
            **state,
            "retrieval_grade": "SUFFICIENT",
            "grade_reason": f"Top rerank score ({top_score:.4f}) passed fast-path threshold.",
            "retry_count": retry_count,
        }

    query = state.get("rewritten_query") or state["query_original"]
    context_text = state.get("context_text") or ""
    if _METADATA_QUERY_RE.search(query) and "[Document Metadata & Asset Inventory]" in context_text:
        return {
            **state,
            "retrieval_grade": "SUFFICIENT",
            "grade_reason": "Document metadata inventory is present in context.",
            "retry_count": retry_count,
        }

    distinct_docs = {c.get("document_id") for c in (state.get("citations") or []) if c.get("document_id")}
    if _COMPARISON_QUERY_RE.search(query) and len(distinct_docs) >= 2:
        return {
            **state,
            "retrieval_grade": "SUFFICIENT",
            "grade_reason": "Retrieved evidence from multiple documents for comparison.",
            "retry_count": retry_count,
        }

    if _ANALYTICAL_QUERY_RE.search(query) and context_text.strip():
        return {
            **state,
            "retrieval_grade": "SUFFICIENT",
            "grade_reason": "Retrieved document content is sufficient for analytical/question-generation query.",
            "retry_count": retry_count,
        }

    # Use expanded context_text if available so grader sees full parent sections
    preview = context_text[:3000]
    if not preview:
        preview = "\n\n".join(
            f"[{c['citation_id']}] ({c['filename']} p.{c['page_number']}): {c['excerpt']}"
            for c in (state.get("citations") or [])[:4]
        )

    try:
        res = await llm_provider.chat_json(
            [
                {"role": "system", "content": _GRADER_PROMPT},
                {"role": "user", "content": f"Query: {query}\n\nExcerpts:\n{preview}"},
            ]
        )
        grade = str(res.get("grade", "SUFFICIENT")).upper()
        if grade not in {"SUFFICIENT", "WEAK"}:
            grade = "SUFFICIENT"
        reason = str(res.get("reason", "Graded by relevance evaluator."))
    except OllamaUnavailableError:
        grade = "SUFFICIENT"
        reason = f"Top score {top_score:.2f} passed threshold."

    next_retry = retry_count + 1 if grade in {"WEAK", "EMPTY"} else retry_count
    return {
        **state,
        "retrieval_grade": grade,
        "grade_reason": reason,
        "retry_count": next_retry,
    }
