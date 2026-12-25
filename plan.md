# Implementation Plan — Advanced Multimodal Agentic RAG Platform

**Source PRD:** `Advanced_Multimodal_Agentic_RAG_PRD.docx`  
**Target Environment:** Windows (Local, No Docker) — Python 3.12, Node.js v22, RTX 3050 Laptop GPU (4 GB VRAM), 16 GB RAM

---

## 1. Finalized Technology Stack

| Component | Choice | Notes |
| :--- | :--- | :--- |
| **Orchestration** | **LangGraph** | Stateful 3-layer workflow with branching, bounded retry loops (max 2), and node-level trace metadata. |
| **Backend API** | **FastAPI** (Python 3.12, Pydantic v2) | Async REST API + SSE streaming for chat responses. |
| **Background Jobs** | **FastAPI `BackgroundTasks` + `asyncio` queue** | Runs document parsing/indexing asynchronously without blocking HTTP requests (no Redis/Celery/Docker required). |
| **Metadata & Cache DB** | **SQLite** (via SQLAlchemy / `aiosqlite`) | Stores `Document`, `Asset`, `Chunk` (parent sections), `IngestionJob`, `RetrievalTrace`, `Answer`, `Feedback`, and `CacheEntry`. |
| **Document Parsing** | **Docling** | Layout-aware extraction of PDF, DOCX, PPTX, and images: headings, page numbers, bounding boxes, structured tables, and figure/page images. |
| **Vector Database** | **Qdrant (Local Disk Mode)** | Persistent local storage (`./data/qdrant`) with native dense + sparse vectors, payload metadata/ACL filtering, and RRF fusion. |
| **Embeddings** | **Full `BAAI/bge-m3`** | Dense + sparse/lexical representations. Device configurable via `.env` (default `cpu` to preserve 4 GB VRAM for Ollama). |
| **Reranker** | **Full `BAAI/bge-reranker-large`** | Cross-encoder reranking of fused candidates. Device configurable via `.env` (default `cpu`). |
| **LLM & Vision** | **Local Ollama** (`http://localhost:11434`) via provider-agnostic adapter | `qwen2.5:3b` for routing, rewriting, grading, and grounded synthesis; `qwen2.5vl:3b` (toggleable in `.env`) for chart/figure/image descriptions. |
| **Frontend** | **React + JavaScript (Vite)** | `.jsx` components (no TypeScript): streaming chat, clickable file/page citations, document library with ingestion status, PDF/table/image source viewer, and diagnostic trace panel. |

> **Scope exclusions:** No Docker Compose, no TypeScript, and no external eval/observability frameworks (`RAGAS`, `pytest`, `LangSmith`). Lightweight request trace metadata is stored in SQLite and returned to the UI diagnostic panel. Audio and video ingestion remain out of scope for v1.

---

## 2. Three-Layer Architecture

### Layer 1 — Query Intelligence
1. **Input Guard (`input_guard`)**: Deterministic regex/rule checks + lightweight LLM classifier to detect prompt injection, secret extraction, and unsafe requests while allowing legitimate quoted/analyzed adversarial text.
2. **Query Classifier & Router (`classify_query`)**: Outputs a structured route decision (`DIRECT`, `RETRIEVE`, `CLARIFY`, `REFUSE`, `OUT_OF_SCOPE`) with reason and confidence.
3. **Cache Lookup (`cache_lookup`)**: Exact normalized-query cache + semantic cache in SQLite/Qdrant, scoped by `tenant_id`, user permissions, and `index_version`.
4. **Query Preparation (`rewrite_query`)**:
   - Conversational follow-up → standalone query rewriting
   - Multi-query expansion (optional/low-recall)
   - Multi-hop decomposition into atomic sub-questions

### Layer 2 — Retrieval Intelligence
1. **Docling Ingestion & Parent-Child Chunking**:
   - Extract text, headings, page numbers, bounding boxes, structured tables (headers + rows + Markdown/text representation), and figure/chart image assets.
   - Index small **child chunks** in Qdrant (dense + sparse `bge-m3` vectors + metadata/ACL payload) linked to larger **parent sections** in SQLite.
   - Optionally caption charts/diagrams/standalone images using `qwen2.5vl:3b` and index their descriptions + metadata.
2. **Hybrid Search & RRF (`retrieve`)**:
   - Query Qdrant with both dense and sparse `bge-m3` vectors + mandatory metadata/ACL filters.
   - Fuse results using Reciprocal Rank Fusion (RRF).
3. **Reranking & Parent Expansion (`rerank`)**:
   - Rerank top candidates with `BAAI/bge-reranker-large`.
   - Expand selected child chunks to their parent sections while deduplicating and respecting token budgets.
4. **Retrieval Grading & Bounded Retry (`grade_retrieval`)**:
   - Evaluate relevance, coverage, and sub-question completeness.
   - If weak, trigger corrective rewrite/expansion/decomposition and retry (**maximum 2 retries** after the initial attempt). If still insufficient, route to abstention.

### Layer 3 — Generation Intelligence
1. **Context Assembly & Grounded Generation (`generate`)**:
   - Delimit retrieved evidence clearly from system instructions (treat document text as untrusted data).
   - Generate answer grounded strictly in retrieved evidence with `[doc_id:page]` citation markers, or return an explicit **insufficient-evidence** response.
   - Support answer modes: concise, detailed, comparison, structured JSON.
2. **Verification (`verify_answer`)**:
   - Verify all citation IDs resolve to retrieved chunks/pages and check claim support.
   - Regenerate once or abstain if unsupported claims are detected.

---

## 3. Repository Structure

```text
d:\multimodel RAG\
├── plan.md
├── .env.example
├── backend/
│   ├── pyproject.toml
│   ├── requirements.txt
│   └── app/
│       ├── main.py                  # FastAPI app entrypoint
│       ├── core/
│       │   ├── config.py            # Settings (.env), model/device/threshold configs
│       │   ├── database.py          # SQLite async engine & ORM models
│       │   └── security.py          # Auth/tenant context, upload validation
│       ├── api/
│       │   ├── routes/
│       │   │   ├── documents.py     # Upload, list, get/delete documents
│       │   │   ├── ingestion.py     # Job status polling
│       │   │   ├── chat.py          # Chat + SSE streaming
│       │   │   ├── search.py        # Debug retrieval-only endpoint
│       │   │   ├── feedback.py      # Answer & citation feedback
│       │   │   └── health.py        # Liveness/readiness + Ollama/Qdrant check
│       │   └── schemas.py           # Pydantic v2 request/response models
│       ├── providers/
│       │   ├── llm.py               # Provider-agnostic LLM/VLM adapter (Ollama)
│       │   ├── embeddings.py        # BGE-M3 dense + sparse provider
│       │   └── reranker.py          # BGE-Reranker-Large provider
│       ├── ingestion/
│       │   ├── pipeline.py          # Background job runner & status updates
│       │   ├── parser.py            # Docling wrapper (PDF/DOCX/PPTX/images)
│       │   └── chunker.py           # Structure-aware parent-child chunker
│       ├── retrieval/
│       │   ├── qdrant_store.py      # Local Qdrant collection, hybrid RRF, filters
│       │   └── context_builder.py   # Parent expansion & token-budget assembly
│       ├── cache/
│       │   └── store.py             # ACL & index-version aware exact/semantic cache
│       └── graphs/
│           ├── state.py             # LangGraph TypedDict state
│           ├── rag_graph.py         # Compiled 3-layer graph
│           └── nodes/
│               ├── input_guard.py
│               ├── classify_query.py
│               ├── cache_lookup.py
│               ├── rewrite_query.py
│               ├── retrieve.py
│               ├── rerank.py
│           │   ├── grade_retrieval.py
│               ├── generate.py
│               └── verify_answer.py
└── frontend/
    ├── package.json
    ├── vite.config.js
    ├── index.html
    └── src/
        ├── App.jsx
        ├── api/client.js            # REST + SSE client
        └── components/
            ├── ChatPanel.jsx        # Streaming chat, route/abstention states, citations
            ├── DocumentLibrary.jsx  # Upload, ingestion progress, re-index/delete
            ├── SourceViewer.jsx     # Cited page/table/image preview
            └── TracePanel.jsx       # Diagnostic panel (route, rewritten query, retries, scores)
```

---

## 4. Core API Endpoints

- `POST /api/v1/documents` — Upload PDF/DOCX/PPTX/image and queue background ingestion
- `GET /api/v1/documents` — List documents visible to the current user/tenant
- `GET /api/v1/documents/{document_id}` / `DELETE /api/v1/documents/{document_id}` — Inspect metadata or delete document + Qdrant vectors + assets
- `GET /api/v1/ingestion/{job_id}` — Poll ingestion progress & errors
- `POST /api/v1/chat` — Run the 3-layer LangGraph pipeline (supports streaming) and return `answer`, `citations[]`, `request_id`, `route`, `retrieval_performed`, `abstention_reason`, and safe trace metadata
- `POST /api/v1/search` — Retrieval-only debug endpoint
- `POST /api/v1/feedback` — Submit helpfulness & citation accuracy feedback
- `GET /health` — Backend, SQLite, Qdrant, and Ollama readiness check

---

## 5. Phased Implementation Plan

### Phase 0 — Foundation
- Initialize `backend/` (FastAPI, Pydantic v2, `.env.example`, SQLite models) and `frontend/` (Vite + React JS).
- Set up local Qdrant client (`./data/qdrant`), Ollama provider adapter (`qwen2.5:3b` / `qwen2.5vl:3b`), `BGE-M3` embedder, and `BGE-Reranker-Large`.
- Implement `/health` endpoint and verify services boot cleanly.

### Phase 1 — Document Ingestion & Indexing
- Implement file upload validation (type, size, checksum deduplication).
- Build `Docling` parser to extract text, headings, page numbers, structured tables, and figure/page image assets (saved to `./data/assets`).
- Build structure-aware **parent-child chunker** (child chunks → Qdrant dense+sparse; parent sections → SQLite).
- Wire FastAPI `BackgroundTasks` ingestion worker + `/api/v1/documents` and `/api/v1/ingestion/{job_id}` endpoints.
- Add optional `qwen2.5vl:3b` image/chart captioning toggle.

### Phase 2 — Layer 1: Query Intelligence
- Implement `input_guard` (deterministic prompt-injection rules + classifier).
- Implement `classify_query` router (`DIRECT`, `RETRIEVE`, `CLARIFY`, `REFUSE`, `OUT_OF_SCOPE`).
- Implement `cache_lookup` (exact + semantic cache with ACL & `index_version` validation).
- Implement `rewrite_query` (conversational resolution, multi-query expansion, multi-hop decomposition).

### Phase 3 — Layer 2: Retrieval Intelligence
- Implement Qdrant hybrid search (dense + sparse `bge-m3` + RRF fusion + metadata/ACL filters).
- Implement `BGE-Reranker-Large` reranking + child-to-parent context expansion.
- Implement `grade_retrieval` and bounded corrective retry loop (max 2 retries).
- Wire `/api/v1/search` debug endpoint.

### Phase 4 — Layer 3: Generation Intelligence & LangGraph Wiring
- Assemble full `rag_graph.py` connecting Layers 1 → 2 → 3.
- Implement `generate` (strict grounding, inline citations, explicit insufficient-evidence abstention, answer format modes).
- Implement `verify_answer` (citation ID resolution + claim support check with 1 regeneration/abstention fallback).
- Wire `/api/v1/chat` (with streaming) and `/api/v1/feedback`, persisting `RetrievalTrace` and `Answer` records in SQLite.

### Phase 5 — React JS Frontend
- Build `DocumentLibrary.jsx` (drag-and-drop upload, live ingestion polling, delete/re-index).
- Build `ChatPanel.jsx` (streaming answers, clickable citations, clear badges for `DIRECT`, `RETRIEVE`, `CLARIFY`, `REFUSE`, and insufficient evidence, plus feedback buttons).
- Build `SourceViewer.jsx` (opens cited document page, extracted table, or figure image).
- Build `TracePanel.jsx` (displays `request_id`, route decision, rewritten query, retry count, and retrieved chunk scores).
