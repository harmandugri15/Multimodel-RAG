from pathlib import Path
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application configuration loaded from environment variables or .env."""

    model_config = SettingsConfigDict(
        env_file=(".env", "../.env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # Application
    APP_NAME: str = "Advanced Multimodal Agentic RAG"
    APP_ENV: str = "development"
    HOST: str = "0.0.0.0"
    PORT: int = 8000
    CORS_ORIGINS: List[str] = ["http://localhost:5173", "http://127.0.0.1:5173"]

    # Storage Paths
    DATA_DIR: Path = Path("./data")
    UPLOAD_DIR: Path = Path("./data/uploads")
    ASSETS_DIR: Path = Path("./data/assets")
    QDRANT_PATH: Path = Path("./data/qdrant")
    SQLITE_URL: str = "sqlite+aiosqlite:///./data/rag.db"

    # Auth & Limits
    API_KEY_OPTIONAL: bool = True
    DEFAULT_TENANT_ID: str = "default"
    DEFAULT_USER_ID: str = "local-user"
    MAX_UPLOAD_MB: int = 200
    ALLOWED_EXTENSIONS: List[str] = [
        ".pdf",
        ".docx",
        ".pptx",
        ".png",
        ".jpg",
        ".jpeg",
        ".webp",
        ".mp3",
        ".wav",
        ".m4a",
        ".ogg",
        ".flac",
        ".mp4",
        ".webm",
        ".mov",
        ".mkv",
    ]
    WHISPER_MODEL: str = "base"

    # Ollama LLM & Vision
    OLLAMA_BASE_URL: str = "http://localhost:11434"
    OLLAMA_TEXT_MODEL: str = "qwen2.5:3b"
    OLLAMA_VISION_MODEL: str = "qwen2.5vl:3b"
    ENABLE_VLM_CAPTIONING: bool = False
    LLM_TIMEOUT_SECONDS: int = 90

    # Embeddings & Reranker
    EMBEDDING_MODEL: str = "BAAI/bge-m3"
    RERANKER_MODEL: str = "BAAI/bge-reranker-large"
    EMBEDDING_DEVICE: str = "cpu"
    RERANKER_DEVICE: str = "cpu"
    EMBEDDING_BATCH_SIZE: int = 8

    # Chunking & Retrieval Policy
    CHILD_CHUNK_SIZE: int = 450
    CHILD_CHUNK_OVERLAP: int = 80
    PARENT_CHUNK_SIZE: int = 1800
    TOP_K_DENSE: int = 12
    TOP_K_SPARSE: int = 12
    TOP_K_RERANK: int = 6
    TOP_K_RERANK_EXHAUSTIVE: int = 20
    MAX_CONTEXT_TOKENS: int = 6500
    MAX_RETRIEVAL_RETRIES: int = 1
    RETRIEVAL_SCORE_THRESHOLD: float = 0.0001
    INDEX_VERSION: str = "v1"

    def ensure_dirs(self) -> None:
        """Create required local storage directories."""
        for directory in (self.DATA_DIR, self.UPLOAD_DIR, self.ASSETS_DIR, self.QDRANT_PATH):
            directory.mkdir(parents=True, exist_ok=True)


settings = Settings()
settings.ensure_dirs()
