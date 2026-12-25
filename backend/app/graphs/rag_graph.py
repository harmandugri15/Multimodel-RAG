from langgraph.graph import END, StateGraph

from app.core.config import settings
from app.graphs.nodes.cache_lookup import cache_lookup_node
from app.graphs.nodes.classify_query import classify_query_node
from app.graphs.nodes.generate import generate_node
from app.graphs.nodes.grade_retrieval import grade_retrieval_node
from app.graphs.nodes.input_guard import input_guard_node
from app.graphs.nodes.rerank import rerank_node
from app.graphs.nodes.retrieve import retrieve_node
from app.graphs.nodes.rewrite_query import rewrite_query_node
from app.graphs.nodes.verify_answer import verify_answer_node
from app.graphs.state import RAGState


def _after_guard(state: RAGState) -> str:
    return "classify" if state.get("is_safe", True) else "generate"


def _after_cache(state: RAGState) -> str:
    if state.get("cache_hit"):
        return "end"
    if state.get("route") == "RETRIEVE":
        return "rewrite"
    return "generate"


def _after_grade(state: RAGState) -> str:
    grade = state.get("retrieval_grade", "EMPTY")
    retry_count = state.get("retry_count", 0)
    if grade in {"WEAK", "EMPTY"} and retry_count <= settings.MAX_RETRIEVAL_RETRIES:
        return "retry_rewrite"
    return "generate"


def _after_verify(state: RAGState) -> str:
    if state.get("verification_status") == "regenerated" and state.get("regen_count", 0) <= 1:
        return "regenerate"
    return "end"


def build_rag_graph():
    graph = StateGraph(RAGState)

    graph.add_node("input_guard", input_guard_node)
    graph.add_node("classify", classify_query_node)
    graph.add_node("cache_lookup", cache_lookup_node)
    graph.add_node("rewrite", rewrite_query_node)
    graph.add_node("retrieve", retrieve_node)
    graph.add_node("rerank", rerank_node)
    graph.add_node("grade", grade_retrieval_node)
    graph.add_node("generate", generate_node)
    graph.add_node("verify", verify_answer_node)

    graph.set_entry_point("input_guard")
    graph.add_conditional_edges(
        "input_guard",
        _after_guard,
        {"classify": "classify", "generate": "generate"},
    )
    graph.add_edge("classify", "cache_lookup")
    graph.add_conditional_edges(
        "cache_lookup",
        _after_cache,
        {"end": END, "rewrite": "rewrite", "generate": "generate"},
    )
    graph.add_edge("rewrite", "retrieve")
    graph.add_edge("retrieve", "rerank")
    graph.add_edge("rerank", "grade")
    graph.add_conditional_edges(
        "grade",
        _after_grade,
        {"retry_rewrite": "rewrite", "generate": "generate"},
    )
    graph.add_edge("generate", "verify")
    graph.add_conditional_edges(
        "verify",
        _after_verify,
        {"regenerate": "generate", "end": END},
    )

    return graph.compile()


rag_graph = build_rag_graph()
