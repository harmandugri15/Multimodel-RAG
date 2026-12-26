r"""
Automated Retrieval, Reranking & Routing Benchmark for Multimodal RAG.

Measures real performance on the locally indexed Qdrant + SQLite corpus:
1. Retrieval ablation: Dense-only (BGE-M3) vs. Hybrid RRF (Dense + Sparse) vs. Hybrid + BGE-Reranker-Large
2. Routing & Guardrail accuracy: greetings, reformat follow-ups, disconnected Brain, and exhaustive queries
3. P50 / P95 retrieval latency

Usage:
    cd backend
    .\.venv\Scripts\python.exe eval/run_eval.py
"""

import asyncio
import json
import statistics
import sys
import time
from pathlib import Path
from typing import Dict, List

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from qdrant_client import models

from app.core.config import settings
from app.graphs.nodes.classify_query import classify_query_node
from app.graphs.nodes.grade_retrieval import grade_retrieval_node
from app.providers.embeddings import embedder
from app.providers.reranker import reranker
from app.retrieval.qdrant_store import COLLECTION_NAME, qdrant_store


EVAL_CASES = [
    {
        "query": "What is the proposed tech stack?",
        "expected_terms": ["langgraph", "qdrant", "docling"],
        "document_ids": None,
    },
    {
        "query": "How does multi-head attention work in Transformers?",
        "expected_terms": ["attention", "query", "key", "value"],
        "document_ids": None,
    },
    {
        "query": "What is Spring Boot and Spring Cloud used for?",
        "expected_terms": ["spring", "boot", "microservices"],
        "document_ids": None,
    },
    {
        "query": "What is Retrieval-Augmented Generation (RAG)?",
        "expected_terms": ["retrieval", "rag", "generation"],
        "document_ids": None,
    },
    {
        "query": "What does throw in the towel mean?",
        "expected_terms": ["towel", "give up"],
        "document_ids": None,
    },
]

ROUTING_CASES = [
    {"query": "hello", "history": [], "document_ids": ["d1"], "expected_route": "DIRECT"},
    {"query": "give me all the tables", "history": [], "document_ids": [], "expected_route": "CLARIFY"},
    {
        "query": "can you answer in bulletins as it is hard to read",
        "history": [{"role": "user", "content": "x"}, {"role": "assistant", "content": "y"}],
        "document_ids": ["d1"],
        "expected_route": "DIRECT",
    },
    {
        "query": "can you answer in bulletins of all the clips present in this video",
        "history": [{"role": "user", "content": "x"}, {"role": "assistant", "content": "y"}],
        "document_ids": ["d1"],
        "expected_route": "RETRIEVE",
    },
]


def _is_hit(text: str, expected_terms: List[str]) -> bool:
    lower = (text or "").lower()
    return any(t.lower() in lower for t in expected_terms)


def _mrr(texts: List[str], expected_terms: List[str]) -> float:
    for rank, txt in enumerate(texts, start=1):
        if _is_hit(txt, expected_terms):
            return 1.0 / rank
    return 0.0


def dense_only_search(query: str, limit: int = 12) -> List[Dict]:
    emb = embedder.embed_query(query)
    res = qdrant_store.client.query_points(
        collection_name=COLLECTION_NAME,
        query=emb.dense,
        using="dense",
        query_filter=models.Filter(
            must=[models.FieldCondition(key="tenant_id", match=models.MatchValue(value=settings.DEFAULT_TENANT_ID))]
        ),
        limit=limit,
        with_payload=True,
    )
    return [{"text": p.payload.get("text", ""), "score": p.score} for p in res.points]


async def run_benchmark() -> Dict:
    dense_hits_3, hybrid_hits_3, rerank_hits_3 = [], [], []
    dense_mrrs, hybrid_mrrs, rerank_mrrs = [], [], []
    latencies_ms = []

    for case in EVAL_CASES:
        q = case["query"]
        terms = case["expected_terms"]

        t0 = time.perf_counter()
        d_res = dense_only_search(q, limit=12)
        h_res = qdrant_store.hybrid_search(q, settings.DEFAULT_TENANT_ID, case["document_ids"], limit=12)
        h_texts = [c.text for c in h_res]
        r_scores = reranker.score(q, h_texts) if h_texts else []
        reranked = sorted(zip(h_texts, r_scores), key=lambda x: x[1], reverse=True)
        r_texts = [t for t, _ in reranked]
        latencies_ms.append((time.perf_counter() - t0) * 1000)

        d_texts = [x["text"] for x in d_res]
        dense_hits_3.append(int(any(_is_hit(t, terms) for t in d_texts[:3])))
        hybrid_hits_3.append(int(any(_is_hit(t, terms) for t in h_texts[:3])))
        rerank_hits_3.append(int(any(_is_hit(t, terms) for t in r_texts[:3])))

        dense_mrrs.append(_mrr(d_texts[:5], terms))
        hybrid_mrrs.append(_mrr(h_texts[:5], terms))
        rerank_mrrs.append(_mrr(r_texts[:5], terms))

    route_correct = 0
    for rc in ROUTING_CASES:
        out = await classify_query_node(
            {
                "query_original": rc["query"],
                "history": rc["history"],
                "document_ids": rc["document_ids"],
                "is_safe": True,
            }
        )
        if out.get("route") == rc["expected_route"]:
            route_correct += 1

    # Summary grading & abstention checks
    sum_grade = await grade_retrieval_node(
        {
            "query_original": "Summarize the uploaded document",
            "rewritten_query": "Summarize the uploaded document",
            "reranked": [{"chunk_id": "c1", "rerank_score": 0.0001}],
            "retry_count": 0,
        }
    )
    abstain_grade = await grade_retrieval_node(
        {
            "query_original": "What is the exact revenue in Q4 2029?",
            "rewritten_query": "What is the exact revenue in Q4 2029?",
            "reranked": [{"chunk_id": "c1", "rerank_score": 0.00001}],
            "retry_count": 0,
        }
    )

    n = len(EVAL_CASES)
    sorted_lat = sorted(latencies_ms)
    p50 = statistics.median(sorted_lat)
    p95 = sorted_lat[min(len(sorted_lat) - 1, max(0, int(0.95 * len(sorted_lat)) - 1))]

    report = {
        "eval_queries": n,
        "dense_hit_at_3": round(sum(dense_hits_3) / n, 3),
        "hybrid_hit_at_3": round(sum(hybrid_hits_3) / n, 3),
        "rerank_hit_at_3": round(sum(rerank_hits_3) / n, 3),
        "dense_mrr_at_5": round(statistics.mean(dense_mrrs), 3),
        "hybrid_mrr_at_5": round(statistics.mean(hybrid_mrrs), 3),
        "rerank_mrr_at_5": round(statistics.mean(rerank_mrrs), 3),
        "routing_accuracy": f"{route_correct}/{len(ROUTING_CASES)}",
        "summary_grading_ok": sum_grade["retrieval_grade"] == "SUFFICIENT",
        "abstention_grading_ok": abstain_grade["retrieval_grade"] == "WEAK",
        "p50_latency_ms": round(p50, 1),
        "p95_latency_ms": round(p95, 1),
    }

    print("\n=== Multimodal RAG Evaluation Report ===")
    print(f"| Pipeline Stage | Hit@3 | MRR@5 |")
    print(f"|---|---|---|")
    print(f"| Dense Only (BGE-M3) | {report['dense_hit_at_3']:.2f} | {report['dense_mrr_at_5']:.3f} |")
    print(f"| Hybrid RRF (Dense + Sparse) | {report['hybrid_hit_at_3']:.2f} | {report['hybrid_mrr_at_5']:.3f} |")
    print(f"| Hybrid + BGE-Reranker-Large | {report['rerank_hit_at_3']:.2f} | {report['rerank_mrr_at_5']:.3f} |")
    print(f"\nRouting Accuracy: {report['routing_accuracy']} | Summary OK: {report['summary_grading_ok']} | Abstention OK: {report['abstention_grading_ok']}")
    print(f"Retrieval+Rerank Latency: P50={report['p50_latency_ms']}ms, P95={report['p95_latency_ms']}ms")

    out_path = Path(__file__).parent / "latest_report.json"
    out_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
    return report


if __name__ == "__main__":
    asyncio.run(run_benchmark())
