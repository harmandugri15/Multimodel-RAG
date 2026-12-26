from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Dict, List, Optional
import uuid

from app.core.config import settings


@dataclass
class ParsedBlock:
    block_type: str  # text, table, figure, image
    text: str
    page_number: int = 1
    heading: Optional[str] = None
    caption: Optional[str] = None
    structured_content: Optional[str] = None
    asset_path: Optional[str] = None
    bounding_box: Optional[Dict[str, Any]] = None


@dataclass
class ParsedDocument:
    page_count: int = 1
    blocks: List[ParsedBlock] = field(default_factory=list)


def _save_pil_image(pil_img, doc_id: str, prefix: str) -> Optional[str]:
    if pil_img is None:
        return None
    asset_dir = settings.ASSETS_DIR / doc_id
    asset_dir.mkdir(parents=True, exist_ok=True)
    filename = f"{prefix}_{uuid.uuid4().hex[:8]}.png"
    out_path = asset_dir / filename
    pil_img.save(out_path, format="PNG")
    return str(out_path)


def _merge_markdown_tables(prev_md: str, next_md: str) -> str:
    """Merge a split multi-page Markdown table, stripping repeated header/separator rows."""
    prev_lines = [ln for ln in prev_md.splitlines() if ln.strip()]
    next_lines = [ln for ln in next_md.splitlines() if ln.strip()]
    if not prev_lines:
        return next_md
    if len(next_lines) >= 2 and "---" in next_lines[1]:
        # Skip repeated header if it matches the previous table header
        if next_lines[0].strip() == prev_lines[0].strip():
            next_lines = next_lines[2:]
        else:
            next_lines = next_lines[2:] if len(prev_lines) >= 2 and next_lines[0].count("|") == prev_lines[0].count("|") else next_lines
    return "\n".join(prev_lines + next_lines)


def parse_document_sync(file_path: Path, doc_id: str) -> ParsedDocument:
    """Parse PDF, DOCX, PPTX, image, audio, or video."""
    suffix = file_path.suffix.lower()

    # Handle audio and video files via faster-whisper
    from app.ingestion.media import AUDIO_EXTENSIONS, VIDEO_EXTENSIONS, transcribe_media_sync

    if suffix in AUDIO_EXTENSIONS or suffix in VIDEO_EXTENSIONS:
        return transcribe_media_sync(file_path, doc_id)

    # Handle standalone image files directly
    if suffix in {".png", ".jpg", ".jpeg", ".webp"}:
        from PIL import Image

        asset_dir = settings.ASSETS_DIR / doc_id
        asset_dir.mkdir(parents=True, exist_ok=True)
        dest = asset_dir / f"image_{uuid.uuid4().hex[:8]}.png"
        with Image.open(file_path) as img:
            img.convert("RGB").save(dest, format="PNG")
        return ParsedDocument(
            page_count=1,
            blocks=[
                ParsedBlock(
                    block_type="image",
                    text=f"Standalone image: {file_path.name}",
                    page_number=1,
                    heading=file_path.name,
                    caption=file_path.name,
                    asset_path=str(dest),
                )
            ],
        )

    from docling.document_converter import DocumentConverter, PdfFormatOption
    from docling.datamodel.base_models import InputFormat
    from docling.datamodel.pipeline_options import PdfPipelineOptions

    pdf_opts = PdfPipelineOptions()
    pdf_opts.do_ocr = False
    pdf_opts.generate_picture_images = True
    pdf_opts.generate_page_images = False

    converter = DocumentConverter(
        format_options={
            InputFormat.PDF: PdfFormatOption(pipeline_options=pdf_opts),
        }
    )
    result = converter.convert(str(file_path))
    doc = result.document

    blocks: List[ParsedBlock] = []
    current_heading: Optional[str] = None
    max_page = 1
    table_idx = 0
    pic_idx = 0

    def _prov_info(item_obj):
        nonlocal max_page
        page_no = 1
        bbox = None
        prov = getattr(item_obj, "prov", None) or []
        if prov:
            page_no = getattr(prov[0], "page_no", 1) or 1
            max_page = max(max_page, page_no)
            if getattr(prov[0], "bbox", None) is not None:
                b = prov[0].bbox
                bbox = {"l": b.l, "t": b.t, "r": b.r, "b": b.b}
        return page_no, bbox

    for item, _level in doc.iterate_items():
        cls_name = type(item).__name__
        parent_ref = str(getattr(getattr(item, "parent", None), "cref", "") or "")
        # Skip duplicate text items emitted from inside table cells
        if "/tables/" in parent_ref and cls_name != "TableItem":
            continue

        if cls_name == "TableItem":
            table_idx += 1
            page_no, bbox = _prov_info(item)
            try:
                md_table = item.export_to_markdown(doc=doc)
            except Exception:
                md_table = str(item)
            caption = ""
            if hasattr(item, "caption_text"):
                try:
                    caption = item.caption_text(doc=doc) or ""
                except Exception:
                    caption = ""
            if (
                blocks
                and blocks[-1].block_type == "table"
                and blocks[-1].heading == current_heading
                and page_no <= blocks[-1].page_number + 1
            ):
                merged_md = _merge_markdown_tables(blocks[-1].structured_content or "", md_table)
                blocks[-1].structured_content = merged_md
                blocks[-1].text = f"{blocks[-1].caption or ''}\n{merged_md}".strip()
                continue

            blocks.append(
                ParsedBlock(
                    block_type="table",
                    text=f"{caption}\n{md_table}".strip(),
                    page_number=page_no,
                    heading=current_heading,
                    caption=caption or (f"{current_heading} (Table {table_idx})" if current_heading else f"Table {table_idx}"),
                    structured_content=md_table,
                    bounding_box=bbox,
                )
            )
            continue

        if cls_name == "PictureItem":
            pic_idx += 1
            page_no, bbox = _prov_info(item)
            caption = ""
            if hasattr(item, "caption_text"):
                try:
                    caption = item.caption_text(doc=doc) or ""
                except Exception:
                    caption = ""
            pil_img = None
            try:
                pil_img = item.get_image(doc)
            except Exception:
                pil_img = None
            saved_path = _save_pil_image(pil_img, doc_id, f"fig_{pic_idx}")
            fig_text = caption
            if not fig_text:
                for b in blocks:
                    if b.page_number == page_no and b.block_type == "text":
                        t_low = b.text.lower().lstrip()
                        if t_low.startswith(f"figure {pic_idx}") or t_low.startswith("figure "):
                            fig_text = b.text
                            break
            blocks.append(
                ParsedBlock(
                    block_type="figure",
                    text=fig_text or f"Figure {pic_idx} on page {page_no}",
                    page_number=page_no,
                    heading=current_heading,
                    caption=fig_text or f"Figure {pic_idx}",
                    asset_path=saved_path,
                    bounding_box=bbox,
                )
            )
            continue

        # Text, SectionHeader, ListItem, Title, etc.
        text_val = (getattr(item, "text", "") or "").strip()
        if not text_val:
            continue
        label = str(getattr(item, "label", "")).lower()
        page_no, bbox = _prov_info(item)
        if "header" in label or "title" in label or "section" in label or cls_name in {"SectionHeaderItem", "TitleItem"}:
            current_heading = text_val
        blocks.append(
            ParsedBlock(
                block_type="text",
                text=text_val,
                page_number=page_no,
                heading=current_heading,
                bounding_box=bbox,
            )
        )

    # Fallback if Docling produced no structured blocks
    if not blocks:
        md_full = doc.export_to_markdown()
        if md_full.strip():
            blocks.append(ParsedBlock(block_type="text", text=md_full.strip(), page_number=1))

    if hasattr(doc, "pages") and doc.pages:
        max_page = max(max_page, len(doc.pages))

    return ParsedDocument(page_count=max_page, blocks=blocks)
