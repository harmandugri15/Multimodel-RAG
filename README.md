# Multimodal Agentic RAG

A local-first **3-Layer Agentic Multimodal RAG** platform (**Query Intelligence → Retrieval Intelligence → Generation Intelligence**) supporting **PDF, DOCX, PPTX, Images, Audio, Video, and YouTube links** with verifiable inline citations and timestamp deep-linking.

## Architecture

```mermaid
flowchart LR
    U["User Query + Scoped Brain Files"] --> G["Layer 1: Input Guard & Query Router (LangGraph)"]
    G -->|Greeting / Chat Meta / Reformat| D["Direct Stream (Ollama)"]
    G -->|Empty Brain + File Query| C["Clarify (Connect Files)"]
    G -->|Knowledge Query| RW["3-Angle Query Rewriter"]
    RW --> RET["Hybrid Search: BGE-M3 Dense + Sparse (Qdrant RRF)"]
    RET --> RR["Cross-Encoder Reranker (BGE-Reranker-Large)"]
    RR --> GR["Retrieval Grader + Bounded Retry"]
    GR -->|Weak after retry| AB["Grounded Abstention"]
    GR -->|Sufficient| GEN["Streaming Synthesis (Ollama) + Verifier"]
    GEN --> UI["React UI: Inline Citations, Tables & Timestamp Deep-Linking"]
```

## Key Capabilities

- **Multimodal Document Parsing (`Docling`):** Layout-aware extraction for PDF, DOCX, PPTX, and images, including **multi-page Markdown table merging** and figure image extraction.
- **Audio, Video & YouTube Ingestion (`PyAV` + `faster-whisper` + `youtube-transcript-api` + `yt-dlp`):**
  - Local audio/video (`.mp3`, `.wav`, `.m4a`, `.ogg`, `.flac`, `.mp4`, `.webm`, `.mov`, `.mkv`) decoded via PyAV (`16kHz` mono PCM) and transcribed locally on CPU (`int8`).
  - YouTube URLs fetch regional/translatable captions first, falling back to `yt-dlp` + `faster-whisper` when captions are unavailable.
- **Timestamp & Page Deep-Linking:** Clicking any `[1]` citation opens the Source Preview — seeking `<audio>` / `<video>` players or embedding the YouTube player directly at the cited `start_seconds`.
- **Hybrid Retrieval & Dynamic Sources:** `BAAI/bge-m3` dense + sparse RRF in local disk Qdrant, `BAAI/bge-reranker-large` reranking, exhaustive chronological retrieval (`TOP_K_RERANK_EXHAUSTIVE=20`) for `"all"` / `"summarize"` queries, and dynamic citation pruning so only actually used sources appear.
- **Scoped Knowledge Brain & Dual Theme:** Huawei Super-Device-style connectivity modal for per-chat file isolation, React Bits landing page (`DotGrid`, `BlurText`, `LogoLoop`, `MagicBento`, `CardSwap`), and Dark (default) / Light mode toggle.

## Tech Stack

| Layer | Technology |
|---|---|
| **Backend & Orchestration** | FastAPI, LangGraph, SQLite (`aiosqlite`), Uvicorn |
| **Parsing & Media** | Docling, PyAV (`av`), `faster-whisper`, `youtube-transcript-api`, `yt-dlp` |
| **Retrieval & Reranking** | Qdrant (local disk), `BAAI/bge-m3` (dense + sparse), `BAAI/bge-reranker-large` |
| **LLM Inference** | Local Ollama (`qwen2.5:3b` / `qwen2.5:7b` + optional `qwen2.5vl:3b`) |
| **Frontend** | React 18, JavaScript, Vite, Tailwind CSS v4, React Bits, Motion |

## Prerequisites

1. **Python 3.12+** and **Node.js 18+**
2. **Ollama** (local LLM runtime):
   ```powershell
   winget install Ollama.Ollama
   ollama pull qwen2.5:3b
   # Recommended upgrade for stronger synthesis on 6GB+ VRAM:
   # ollama pull qwen2.5:7b
   ```

## Local Setup & Run

### 1. Environment
Copy `.env.example` to `.env` in the repo root (by default `BGE-M3` and `BGE-Reranker-Large` run on `cpu` so GPU VRAM stays free for Ollama).

### 2. Backend
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

### 3. Frontend
```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173` in your browser.

## Evaluation Benchmark

Run the retrieval, reranking, routing, and abstention benchmark against your locally indexed corpus:

```powershell
cd backend
.\.venv\Scripts\python.exe eval/run_eval.py
```

Latest verified routing & grading checks:
- **Routing Accuracy:** `4/4` (greeting → `DIRECT`, empty Brain → `CLARIFY`, reformat follow-up → `DIRECT`, video content query → `RETRIEVE`)
- **Summary & Abstention Grading:** Passed (`SUFFICIENT` on broad summaries, `WEAK` on out-of-corpus factual queries)
