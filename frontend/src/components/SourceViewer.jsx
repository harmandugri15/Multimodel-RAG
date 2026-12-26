import { useEffect, useRef } from "react";
import { inferFileKind } from "../lib/api";

function extractYtId(url = "") {
  const m = String(url).match(/(?:v=|youtu\.be\/|shorts\/|embed\/)([A-Za-z0-9_-]{11})/);
  return m ? m[1] : null;
}

function fmtSec(sec) {
  if (sec == null || Number.isNaN(Number(sec))) return null;
  const total = Math.max(0, Math.floor(Number(sec)));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export default function SourceViewer({ citation }) {
  const mediaRef = useRef(null);
  const startSec = citation?.start_seconds ?? citation?.startSeconds ?? null;
  const endSec = citation?.end_seconds ?? citation?.endSeconds ?? null;
  const sourceUrl = citation?.source_url ?? citation?.sourceUrl ?? null;

  useEffect(() => {
    if (mediaRef.current && startSec != null) {
      try {
        mediaRef.current.currentTime = Number(startSec);
      } catch {
        // ignore until metadata loads
      }
    }
  }, [citation?.chunk_id, citation?.id, startSec]);

  if (!citation) {
    return (
      <div style={{ color: "var(--muted)", fontSize: 13 }}>
        Click any citation chip (e.g. [C1]) in an answer to inspect the source page, table, or figure.
      </div>
    );
  }

  const kind = inferFileKind(citation.filename);
  const mediaUrl = citation.document_id ? `/api/v1/documents/${citation.document_id}/file` : null;
  const ytId = kind === "youtube" ? extractYtId(sourceUrl) : null;
  const tsLabel =
    startSec != null ? `${fmtSec(startSec)}${endSec != null ? ` – ${fmtSec(endSec)}` : ""}` : null;

  return (
    <div style={{ fontSize: 13 }}>
      <div className="kv-row">
        <span className="kv-key">Citation</span>
        <span className="kv-val">[{citation.citation_id}]</span>
      </div>
      <div className="kv-row">
        <span className="kv-key">Document</span>
        <span className="kv-val">{citation.filename}</span>
      </div>
      <div className="kv-row">
        <span className="kv-key">{tsLabel ? "Timestamp" : "Page / Type"}</span>
        <span className="kv-val">
          {tsLabel ? `${tsLabel} · ${citation.chunk_type}` : `Page ${citation.page_number} · ${citation.chunk_type}`}
        </span>
      </div>
      <div className="kv-row">
        <span className="kv-key">Rerank Score</span>
        <span className="kv-val">{citation.score}</span>
      </div>

      {kind === "youtube" && ytId && (
        <div style={{ marginTop: 12 }}>
          <iframe
            title={citation.filename}
            src={`https://www.youtube.com/embed/${ytId}?start=${Math.max(0, Math.floor(startSec || 0))}`}
            style={{ width: "100%", aspectRatio: "16 / 9", borderRadius: 8, border: "1px solid var(--border)" }}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
        </div>
      )}

      {kind === "audio" && mediaUrl && (
        <div style={{ marginTop: 12 }}>
          <audio
            ref={mediaRef}
            controls
            src={mediaUrl}
            onLoadedMetadata={() => {
              if (mediaRef.current && startSec != null) mediaRef.current.currentTime = Number(startSec);
            }}
            style={{ width: "100%" }}
          />
        </div>
      )}

      {kind === "video" && mediaUrl && (
        <div style={{ marginTop: 12 }}>
          <video
            ref={mediaRef}
            controls
            src={mediaUrl}
            onLoadedMetadata={() => {
              if (mediaRef.current && startSec != null) mediaRef.current.currentTime = Number(startSec);
            }}
            style={{ width: "100%", borderRadius: 8 }}
          />
        </div>
      )}

      {citation.asset_url && (
        <div style={{ marginTop: 12 }}>
          <div style={{ fontSize: 11, color: "var(--muted)", marginBottom: 6 }}>Extracted Visual Asset</div>
          <img
            src={citation.asset_url}
            alt={citation.filename}
            style={{ width: "100%", borderRadius: 6, border: "1px solid var(--border)" }}
          />
        </div>
      )}

      {citation.structured_content && (
        <div style={{ marginTop: 12 }}>
          <div style={{ fontSize: 11, color: "var(--muted)", marginBottom: 4 }}>Structured Table</div>
          <pre className="code-block">{citation.structured_content}</pre>
        </div>
      )}

      <div style={{ marginTop: 12 }}>
        <div style={{ fontSize: 11, color: "var(--muted)", marginBottom: 4 }}>Matched Excerpt</div>
        <pre className="code-block">{citation.excerpt}</pre>
      </div>
    </div>
  );
}
