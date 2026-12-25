import { useState } from "react";
import { X } from "@phosphor-icons/react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

export default function SourceDrawer({ citation, trace, onClose }) {
  const [tab, setTab] = useState("source");
  const isImage = citation?.kind === "image" && (citation?.assetUrl || citation?.fileUrl);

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
                <span className="kv-key">Location</span>
                <span className="kv-val">
                  Page {citation.page} · {citation.chunkType}
                </span>
              </div>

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
