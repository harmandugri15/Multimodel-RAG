from pathlib import Path
import re
from typing import Dict, List, Optional
from urllib.parse import parse_qs, urlparse

import httpx2
import numpy as np

from app.core.config import settings
from app.ingestion.parser import ParsedBlock, ParsedDocument

AUDIO_EXTENSIONS = {".mp3", ".wav", ".m4a", ".ogg", ".flac"}
VIDEO_EXTENSIONS = {".mp4", ".webm", ".mov", ".mkv"}

_YT_ID_RE = re.compile(r"^[A-Za-z0-9_-]{11}$")
_whisper_model = None


def _get_whisper_model():
    global _whisper_model
    if _whisper_model is None:
        from faster_whisper import WhisperModel

        _whisper_model = WhisperModel(settings.WHISPER_MODEL, device="cpu", compute_type="int8")
    return _whisper_model


def format_timestamp(seconds: float) -> str:
    total = max(0, int(seconds))
    h, rem = divmod(total, 3600)
    m, s = divmod(rem, 60)
    return f"{h:02d}:{m:02d}:{s:02d}" if h > 0 else f"{m:02d}:{s:02d}"


def extract_youtube_id(url: str) -> Optional[str]:
    """Extract the 11-char YouTube video ID from standard, short, or embed URLs."""
    try:
        parsed = urlparse(url.strip())
    except Exception:
        return None
    host = (parsed.hostname or "").lower()
    if host in {"youtu.be", "www.youtu.be"}:
        vid = parsed.path.strip("/").split("/")[0]
        return vid if _YT_ID_RE.match(vid) else None
    if host in {"youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com"}:
        if parsed.path == "/watch":
            vid = (parse_qs(parsed.query).get("v") or [""])[0]
            return vid if _YT_ID_RE.match(vid) else None
        for prefix in ("/shorts/", "/embed/", "/live/"):
            if parsed.path.startswith(prefix):
                vid = parsed.path[len(prefix) :].split("/")[0]
                return vid if _YT_ID_RE.match(vid) else None
    return None


def fetch_youtube_title(url: str, video_id: str) -> str:
    """Fetch video title via YouTube oEmbed (no API key required)."""
    try:
        resp = httpx2.get(
            "https://www.youtube.com/oembed",
            params={"url": url, "format": "json"},
            timeout=8.0,
        )
        if resp.status_code == 200:
            title = (resp.json().get("title") or "").strip()
            if title:
                return title
    except Exception:
        pass
    return f"YouTube Video ({video_id})"


def _group_segments_to_blocks(segments: List[Dict], window_seconds: float = 45.0) -> ParsedDocument:
    """Group timestamped speech/caption segments into ~45s ParsedBlocks."""
    blocks: List[ParsedBlock] = []
    buf_texts: List[str] = []
    win_start: Optional[float] = None
    win_end: float = 0.0

    for seg in segments:
        txt = (seg.get("text") or "").strip()
        if not txt:
            continue
        start = float(seg.get("start", 0.0))
        end = float(seg.get("end", start))
        if win_start is None:
            win_start = start
        buf_texts.append(txt)
        win_end = max(win_end, end)

        if (win_end - win_start) >= window_seconds or len(" ".join(buf_texts)) >= 500:
            s_lbl = format_timestamp(win_start)
            e_lbl = format_timestamp(win_end)
            blocks.append(
                ParsedBlock(
                    block_type="text",
                    text=f"[{s_lbl} - {e_lbl}] {' '.join(buf_texts)}",
                    page_number=max(1, int(win_start // 60) + 1),
                    heading=f"Transcript {s_lbl} - {e_lbl}",
                    bounding_box={"start": round(win_start, 2), "end": round(win_end, 2)},
                )
            )
            buf_texts = []
            win_start = None
            win_end = 0.0

    if buf_texts and win_start is not None:
        s_lbl = format_timestamp(win_start)
        e_lbl = format_timestamp(win_end)
        blocks.append(
            ParsedBlock(
                block_type="text",
                text=f"[{s_lbl} - {e_lbl}] {' '.join(buf_texts)}",
                page_number=max(1, int(win_start // 60) + 1),
                heading=f"Transcript {s_lbl} - {e_lbl}",
                bounding_box={"start": round(win_start, 2), "end": round(win_end, 2)},
            )
        )

    page_count = max((b.page_number for b in blocks), default=1)
    return ParsedDocument(page_count=page_count, blocks=blocks)


def _decode_audio_16k(file_path: Path) -> np.ndarray:
    """Decode audio or video file to 16kHz mono float32 PCM using PyAV (av>=14 compatible)."""
    import av

    resampler = av.AudioResampler(format="s16", layout="mono", rate=16000)
    chunks: List[np.ndarray] = []
    with av.open(str(file_path)) as container:
        audio_stream = next((s for s in container.streams if s.type == "audio"), None)
        if audio_stream is None:
            return np.zeros(0, dtype=np.float32)
        for frame in container.decode(audio_stream):
            for resampled in resampler.resample(frame):
                arr = resampled.to_ndarray().reshape(-1)
                chunks.append(arr)
        for resampled in resampler.resample(None):
            arr = resampled.to_ndarray().reshape(-1)
            chunks.append(arr)
    if not chunks:
        return np.zeros(0, dtype=np.float32)
    pcm = np.concatenate(chunks).astype(np.float32) / 32768.0
    return pcm


def transcribe_media_sync(file_path: Path, doc_id: str) -> ParsedDocument:
    """Transcribe local audio or video file using PyAV + faster-whisper."""
    audio = _decode_audio_16k(file_path)
    if audio.size == 0:
        return ParsedDocument(
            page_count=1,
            blocks=[ParsedBlock(block_type="text", text=f"No audio track found in {file_path.name}.", page_number=1)],
        )
    model = _get_whisper_model()
    seg_iter, _info = model.transcribe(audio, vad_filter=True)
    segments = [
        {"start": float(s.start), "end": float(s.end), "text": s.text}
        for s in seg_iter
    ]
    if not segments:
        return ParsedDocument(
            page_count=1,
            blocks=[ParsedBlock(block_type="text", text=f"No speech detected in {file_path.name}.", page_number=1)],
        )
    return _group_segments_to_blocks(segments)


def parse_youtube_sync(url: str, doc_id: str) -> ParsedDocument:
    """Fetch YouTube captions via youtube-transcript-api, or fallback to yt-dlp + faster-whisper."""
    video_id = extract_youtube_id(url)
    if not video_id:
        raise ValueError(f"Invalid YouTube URL: {url}")

    # 1. Try YouTube captions first (check English variants, then any available/translatable transcript)
    try:
        from youtube_transcript_api import YouTubeTranscriptApi

        ytt = YouTubeTranscriptApi()
        fetched = None
        try:
            fetched = ytt.fetch(video_id, languages=["en", "en-US", "en-GB", "en-IN", "en-AU", "hi"])
        except Exception:
            transcript_list = ytt.list(video_id)
            for t in transcript_list:
                try:
                    fetched = t.translate("en").fetch() if t.is_translatable else t.fetch()
                    break
                except Exception:
                    try:
                        fetched = t.fetch()
                        break
                    except Exception:
                        continue

        if fetched is not None:
            segments = []
            for item in fetched:
                text = getattr(item, "text", None) if not isinstance(item, dict) else item.get("text")
                start = getattr(item, "start", 0.0) if not isinstance(item, dict) else item.get("start", 0.0)
                dur = getattr(item, "duration", 0.0) if not isinstance(item, dict) else item.get("duration", 0.0)
                if text:
                    segments.append({"start": float(start), "end": float(start) + float(dur), "text": text})
            if segments:
                return _group_segments_to_blocks(segments)
    except Exception:
        pass

    # 2. Fallback: download audio with yt-dlp and transcribe with faster-whisper
    import yt_dlp

    out_dir = settings.UPLOAD_DIR / doc_id
    out_dir.mkdir(parents=True, exist_ok=True)
    out_tmpl = str(out_dir / f"{video_id}.%(ext)s")
    ydl_opts = {
        "format": "bestaudio/best",
        "outtmpl": out_tmpl,
        "quiet": True,
        "no_warnings": True,
        "noplaylist": True,
    }
    with yt_dlp.YoutubeDL(ydl_opts) as ydl:
        info = ydl.extract_info(url, download=True)
        downloaded_path = Path(ydl.prepare_filename(info))

    if not downloaded_path.exists():
        matches = list(out_dir.glob(f"{video_id}.*"))
        if not matches:
            raise RuntimeError("Failed to download audio from YouTube.")
        downloaded_path = matches[0]

    return transcribe_media_sync(downloaded_path, doc_id)
