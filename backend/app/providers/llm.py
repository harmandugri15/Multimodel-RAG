import base64
import json
from pathlib import Path
from typing import Any, AsyncGenerator, Dict, List, Optional

import httpx

from app.core.config import settings


class OllamaUnavailableError(RuntimeError):
    """Raised when the local Ollama server cannot be reached or model is missing."""


class OllamaProvider:
    """Provider-agnostic async LLM/VLM adapter backed by local Ollama."""

    def __init__(self, base_url: str = settings.OLLAMA_BASE_URL):
        self.base_url = base_url.rstrip("/")

    async def list_models(self) -> List[str]:
        try:
            async with httpx.AsyncClient(timeout=5.0) as client:
                resp = await client.get(f"{self.base_url}/api/tags")
                resp.raise_for_status()
                data = resp.json()
                return [m["name"] for m in data.get("models", []) if "name" in m]
        except Exception:
            return []

    async def chat(
        self,
        messages: List[Dict[str, Any]],
        model: Optional[str] = None,
        temperature: float = 0.1,
        json_mode: bool = False,
    ) -> str:
        target_model = model or settings.OLLAMA_TEXT_MODEL
        payload: Dict[str, Any] = {
            "model": target_model,
            "messages": messages,
            "stream": False,
            "options": {"temperature": temperature},
        }
        if json_mode:
            payload["format"] = "json"

        try:
            async with httpx.AsyncClient(timeout=settings.LLM_TIMEOUT_SECONDS) as client:
                resp = await client.post(f"{self.base_url}/api/chat", json=payload)
                if resp.status_code == 404:
                    raise OllamaUnavailableError(
                        f"Ollama model '{target_model}' not found. Run: ollama pull {target_model}"
                    )
                resp.raise_for_status()
                data = resp.json()
                return data.get("message", {}).get("content", "").strip()
        except OllamaUnavailableError:
            raise
        except httpx.ConnectError as exc:
            raise OllamaUnavailableError(
                f"Cannot connect to Ollama at {self.base_url}. Ensure Ollama is installed and running."
            ) from exc
        except Exception as exc:
            raise OllamaUnavailableError(f"Ollama request failed: {exc}") from exc

    async def stream_chat(
        self,
        messages: List[Dict[str, Any]],
        model: Optional[str] = None,
        temperature: float = 0.1,
    ) -> AsyncGenerator[str, None]:
        """Yield tokens directly from Ollama /api/chat stream."""
        target_model = model or settings.OLLAMA_TEXT_MODEL
        payload: Dict[str, Any] = {
            "model": target_model,
            "messages": messages,
            "stream": True,
            "options": {"temperature": temperature},
        }
        try:
            async with httpx.AsyncClient(timeout=settings.LLM_TIMEOUT_SECONDS) as client:
                async with client.stream("POST", f"{self.base_url}/api/chat", json=payload) as resp:
                    if resp.status_code == 404:
                        raise OllamaUnavailableError(
                            f"Ollama model '{target_model}' not found. Run: ollama pull {target_model}"
                        )
                    resp.raise_for_status()
                    async for line in resp.aiter_lines():
                        if not line:
                            continue
                        data = json.loads(line)
                        token = data.get("message", {}).get("content", "")
                        if token:
                            yield token
                        if data.get("done"):
                            break
        except OllamaUnavailableError:
            raise
        except httpx.ConnectError as exc:
            raise OllamaUnavailableError(
                f"Cannot connect to Ollama at {self.base_url}. Ensure Ollama is installed and running."
            ) from exc
        except Exception as exc:
            raise OllamaUnavailableError(f"Ollama stream failed: {exc}") from exc

    async def chat_json(
        self,
        messages: List[Dict[str, Any]],
        model: Optional[str] = None,
        temperature: float = 0.0,
    ) -> Dict[str, Any]:
        raw = await self.chat(messages, model=model, temperature=temperature, json_mode=True)
        try:
            return json.loads(raw)
        except json.JSONDecodeError:
            # Best-effort extraction if model wrapped JSON in markdown fences
            start = raw.find("{")
            end = raw.rfind("}")
            if start != -1 and end != -1 and end > start:
                return json.loads(raw[start : end + 1])
            return {}

    async def describe_image(self, image_path: Path, prompt: Optional[str] = None) -> str:
        if not image_path.exists():
            return ""
        b64 = base64.b64encode(image_path.read_bytes()).decode("utf-8")
        default_prompt = (
            "Describe this figure, chart, diagram, or image concisely for document search. "
            "Include axis labels, key values, trends, and visible text."
        )
        messages = [
            {
                "role": "user",
                "content": prompt or default_prompt,
                "images": [b64],
            }
        ]
        return await self.chat(messages, model=settings.OLLAMA_VISION_MODEL, temperature=0.1)


llm_provider = OllamaProvider()
