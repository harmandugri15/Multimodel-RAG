import { useEffect, useRef, useState } from "react";
import { X } from "@phosphor-icons/react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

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

export default function SourceDrawer({ citation, trace, onClose }) {
  const [tab, setTab] = useState("source");
  const mediaRef = useRef(null);
  const isImage = citation?.kind === "image" && (citation?.assetUrl || citation?.fileUrl);
  const startSec = citation?.startSeconds ?? citation?.start_seconds ?? null;
  const endSec = citation?.endSeconds ?? citation?.end_seconds ?? null;
  const ytId = citation?.kind === "youtube" ? extractYtId(citation?.sourceUrl || citation?.source_url) : null;
  const tsLabel =
    startSec != null ? `${fmtSec(startSec)}${endSec != null ? ` – ${fmtSec(endSec)}` : ""}` : null;

  useEffect(() => {
    if (mediaRef.current && startSec != null) {
      try {
        mediaRef.current.currentTime = Number(startSec);
      } catch {
        // ignore until metadata loads
      }
    }
  }, [citation?.id, citation?.fileId, startSec]);

  return (
    <aside className="drawer">
      <div className="drawer-tabs">
        <div className="tab-group">
          <button
            type="button"
            className={`tab-btn ${tab === "source" ? "active" : ""}`}
            onClick={() => setTab("source")}
          >
            Source Preview
          </button>
          <button
            type="button"
            className={`tab-btn ${tab === "trace" ? "active" : ""}`}
            onClick={() => setTab("trace")}
          >
            Trace
          </button>
        </div>
        <button type="button" className="icon-btn" onClick={onClose} title="Close">
          <X size={16} />
        </button>
      </div>

      <div className="drawer-body">
        {tab === "source" ? (
          !citation ? (
            <div style={{ color: "var(--muted)", fontSize: 13 }}>
              Click any numbered citation circle in an answer to inspect the matched excerpt, table, or figure.
            </div>
          ) : (
            <div>
              <div className="kv-row">
                <span className="kv-key">Citation</span>
                <span className="kv-val">[{citation.id}]</span>
              </div>
              <div className="kv-row">
                <span className="kv-key">File</span>
                <span className="kv-val">{citation.name}</span>
              </div>
              <div className="kv-row">
                <span className="kv-key">{tsLabel ? "Timestamp" : "Location"}</span>
                <span className="kv-val">
                  {tsLabel ? `${tsLabel} · ${citation.chunkType}` : `Page ${citation.page} · ${citation.chunkType}`}
                </span>
              </div>

              {citation.kind === "youtube" && ytId && (
                <div style={{ marginTop: 12 }}>
                  <iframe
                    title={citation.name}
                    src={`https://www.youtube.com/embed/${ytId}?start=${Math.max(0, Math.floor(startSec || 0))}`}
                    style={{ width: "100%", aspectRatio: "16 / 9", borderRadius: 8, border: "1px solid var(--border)" }}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                </div>
              )}

              {citation.kind === "audio" && citation.fileUrl && (
                <div style={{ marginTop: 12 }}>
                  <audio
                    ref={mediaRef}
                    controls
                    src={citation.fileUrl}
                    onLoadedMetadata={() => {
                      if (mediaRef.current && startSec != null) mediaRef.current.currentTime = Number(startSec);
                    }}
                    style={{ width: "100%" }}
                  />
                </div>
              )}

              {citation.kind === "video" && citation.fileUrl && (
                <div style={{ marginTop: 12 }}>
                  <video
                    ref={mediaRef}
                    controls
                    src={citation.fileUrl}
                    onLoadedMetadata={() => {
                      if (mediaRef.current && startSec != null) mediaRef.current.currentTime = Number(startSec);
                    }}
                    style={{ width: "100%", borderRadius: 8 }}
                  />
                </div>
              )}

              {isImage && (
                <div style={{ marginTop: 12 }}>
                  <img
                    src={citation.assetUrl || citation.fileUrl}
                    alt={citation.name}
                    style={{ width: "100%", borderRadius: 8, background: "#fff" }}
                  />
                </div>
              )}

              {citation.structuredContent && (
                <div style={{ marginTop: 12 }} className="prose">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>
                    {citation.structuredContent}
                  </ReactMarkdown>
                </div>
              )}

              <div style={{ marginTop: 12 }}>
                <div style={{ fontSize: 11, color: "var(--muted)", marginBottom: 4 }}>
                  Matched Excerpt
                </div>
                <pre className="code-block">{citation.quote}</pre>
              </div>
            </div>
          )
        ) : !trace ? (
          <div style={{ color: "var(--muted)", fontSize: 13 }}>
            Send a message to inspect routing, rewritten query, retries, and scores.
          </div>
        ) : (
          <div>
            <div className="kv-row">
              <span className="kv-key">Request ID</span>
              <span className="kv-val">{trace.request_id}</span>
            </div>
            <div className="kv-row">
              <span className="kv-key">Route</span>
              <span className="kv-val">{trace.route}</span>
            </div>
            <div className="kv-row">
              <span className="kv-key">Reason</span>
              <span className="kv-val">{trace.route_reason || "—"}</span>
            </div>
            <div className="kv-row">
              <span className="kv-key">Rewritten Query</span>
              <span className="kv-val">{trace.rewritten_query || "—"}</span>
            </div>
            <div className="kv-row">
              <span className="kv-key">Retrieval Grade</span>
              <span className="kv-val">{trace.retrieval_grade || "—"}</span>
            </div>
            <div className="kv-row">
              <span className="kv-key">Retries</span>
              <span className="kv-val">{trace.retry_count}</span>
            </div>
            <div className="kv-row">
              <span className="kv-key">Latency</span>
              <span className="kv-val">{trace.latency_ms} ms</span>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
