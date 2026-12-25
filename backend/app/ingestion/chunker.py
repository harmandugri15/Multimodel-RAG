from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional
import uuid

from app.core.config import settings
from app.ingestion.parser import ParsedBlock, ParsedDocument


@dataclass
class ParentSection:
    parent_id: str
    document_id: str
    tenant_id: str
    heading: Optional[str]
    page_number: int
    text: str
    chunk_type: str  # text, table, figure
    asset_id: Optional[str] = None
    metadata: Dict[str, Any] = field(default_factory=dict)


@dataclass
class ChildChunk:
    chunk_id: str
    parent_id: str
    document_id: str
    tenant_id: str
    filename: str
    heading: Optional[str]
    page_number: int
    text: str
    chunk_type: str
    asset_id: Optional[str] = None
    permissions: List[str] = field(default_factory=lambda: ["reader"])


def _split_with_overlap(text: str, max_chars: int, overlap: int) -> List[str]:
    if len(text) <= max_chars:
        return [text]
    chunks: List[str] = []
    start = 0
    while start < len(text):
        end = min(start + max_chars, len(text))
        if end < len(text):
            # Prefer breaking at whitespace
            ws = text.rfind(" ", start + max_chars // 2, end)
            if ws > start:
                end = ws
        piece = text[start:end].strip()
        if piece:
            chunks.append(piece)
        if end >= len(text):
            break
        start = max(end - overlap, start + 1)
    return chunks


def build_parent_child_chunks(
    parsed: ParsedDocument,
    document_id: str,
    tenant_id: str,
    filename: str,
    asset_map: Dict[int, str],
) -> tuple[List[ParentSection], List[ChildChunk]]:
    """Group text blocks into structure-aware parents; keep tables/figures intact."""
    parents: List[ParentSection] = []
    children: List[ChildChunk] = []

    buf_texts: List[str] = []
    buf_heading: Optional[str] = None
    buf_page: int = 1

    def flush_text_buffer() -> None:
        nonlocal buf_texts, buf_heading, buf_page
        if not buf_texts:
            return
        combined = "\n\n".join(buf_texts).strip()
        if not combined:
            buf_texts = []
            return

        parent_id = str(uuid.uuid4())
        parents.append(
            ParentSection(
                parent_id=parent_id,
                document_id=document_id,
                tenant_id=tenant_id,
                heading=buf_heading,
                page_number=buf_page,
                text=combined,
                chunk_type="text",
            )
        )
        for piece in _split_with_overlap(
            combined, settings.CHILD_CHUNK_SIZE, settings.CHILD_CHUNK_OVERLAP
        ):
            children.append(
                ChildChunk(
                    chunk_id=str(uuid.uuid4()),
                    parent_id=parent_id,
                    document_id=document_id,
                    tenant_id=tenant_id,
                    filename=filename,
                    heading=buf_heading,
                    page_number=buf_page,
                    text=piece,
                    chunk_type="text",
                )
            )
        buf_texts = []

    for idx, block in enumerate(parsed.blocks):
        if block.block_type == "text":
            # Start a new parent if heading changes or buffer exceeds target size,
            # but never flush a tiny standalone heading before its body text arrives.
            current_len = sum(len(t) for t in buf_texts)
            if buf_texts and current_len >= 120 and (
                (block.heading and block.heading != buf_heading)
                or current_len + len(block.text) > settings.PARENT_CHUNK_SIZE
            ):
                flush_text_buffer()

            if not buf_texts:
                buf_heading = block.heading
                buf_page = block.page_number
            buf_texts.append(block.text)
        else:
            # Flush prose before creating dedicated table/figure parent
            flush_text_buffer()
            parent_id = str(uuid.uuid4())
            asset_id = asset_map.get(idx)
            section_prefix = f"Section: {block.heading}\n" if block.heading else ""
            enriched_block_text = f"{section_prefix}{block.text}".strip()
            parents.append(
                ParentSection(
                    parent_id=parent_id,
                    document_id=document_id,
                    tenant_id=tenant_id,
                    heading=block.heading or block.caption,
                    page_number=block.page_number,
                    text=enriched_block_text,
                    chunk_type=block.block_type,
                    asset_id=asset_id,
                    metadata={"caption": block.caption},
                )
            )
            for piece in _split_with_overlap(
                enriched_block_text, settings.CHILD_CHUNK_SIZE * 2, settings.CHILD_CHUNK_OVERLAP
            ):
                children.append(
                    ChildChunk(
                        chunk_id=str(uuid.uuid4()),
                        parent_id=parent_id,
                        document_id=document_id,
                        tenant_id=tenant_id,
                        filename=filename,
                        heading=block.heading or block.caption,
                        page_number=block.page_number,
                        text=piece,
                        chunk_type=block.block_type,
                        asset_id=asset_id,
                    )
                )

    flush_text_buffer()
    return parents, children
