# Advanced Multimodal Agentic RAG Platform

Three-layer Agentic RAG platform (**Query Intelligence → Retrieval Intelligence → Generation Intelligence**) built with **FastAPI**, **LangGraph**, **Docling**, **Qdrant (local disk mode)**, **Full BGE-M3 + BGE-Reranker-Large**, **Local Ollama**, and **React (JavaScript)**.

## Prerequisites

1. **Python 3.12+** and **Node.js 18+**
2. **Ollama** (for local LLM & Vision models):
   ```powershell
   winget install Ollama.Ollama
   ollama pull qwen2.5:3b
   ollama pull qwen2.5vl:3b   # Optional, for chart/image descriptions
   ```

## Setup & Run

### 1. Environment
Copy `.env.example` to `.env` in `d:\multimodel RAG` and adjust settings if needed (by default `BGE-M3` and `BGE-Reranker-Large` run on `cpu` so your 4 GB RTX 3050 VRAM stays free for Ollama).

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
