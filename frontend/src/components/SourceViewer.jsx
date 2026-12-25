export default function SourceViewer({ citation }) {
  if (!citation) {
    return (
      <div style={{ color: "var(--muted)", fontSize: 13 }}>
        Click any citation chip (e.g. [C1]) in an answer to inspect the source page, table, or figure.
      </div>
    );
  }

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
        <span className="kv-key">Page / Type</span>
        <span className="kv-val">
          Page {citation.page_number} · {citation.chunk_type}
        </span>
      </div>
      <div className="kv-row">
        <span className="kv-key">Rerank Score</span>
        <span className="kv-val">{citation.score}</span>
      </div>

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
