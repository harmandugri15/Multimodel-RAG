export default function TracePanel({ trace }) {
  if (!trace) {
    return (
      <div style={{ color: "var(--muted)", fontSize: 13 }}>
        Send a message to inspect routing, query rewriting, retries, and retrieval scores.
      </div>
    );
  }

  return (
    <div style={{ fontSize: 12 }}>
      <div className="kv-row">
        <span className="kv-key">Request ID</span>
        <span className="kv-val">{trace.request_id}</span>
      </div>
      <div className="kv-row">
        <span className="kv-key">Route</span>
        <span className="kv-val">{trace.route}</span>
      </div>
      <div className="kv-row">
        <span className="kv-key">Route Reason</span>
        <span className="kv-val">{trace.route_reason || "—"}</span>
      </div>
      <div className="kv-row">
        <span className="kv-key">Cache Hit</span>
        <span className="kv-val">{trace.cache_hit ? "Yes" : "No"}</span>
      </div>
      <div className="kv-row">
        <span className="kv-key">Rewritten Query</span>
        <span className="kv-val">{trace.rewritten_query || "—"}</span>
      </div>
      <div className="kv-row">
        <span className="kv-key">Sub-Queries</span>
        <span className="kv-val">
          {trace.sub_queries?.length ? trace.sub_queries.join(" | ") : "—"}
        </span>
      </div>
      <div className="kv-row">
        <span className="kv-key">Retrieval Grade</span>
        <span className="kv-val">{trace.retrieval_grade || "—"}</span>
      </div>
      <div className="kv-row">
        <span className="kv-key">Retry Count</span>
        <span className="kv-val">{trace.retry_count}</span>
      </div>
      <div className="kv-row">
        <span className="kv-key">Verification</span>
        <span className="kv-val">{trace.verification_status}</span>
      </div>
      <div className="kv-row">
        <span className="kv-key">Latency</span>
        <span className="kv-val">{trace.latency_ms} ms</span>
      </div>

      {trace.candidate_scores?.length > 0 && (
        <div style={{ marginTop: 12 }}>
          <div style={{ color: "var(--muted)", marginBottom: 6 }}>Top Reranked Candidates</div>
          {trace.candidate_scores.map((c, idx) => (
            <div key={idx} className="kv-row">
              <span className="kv-key">
                {c.filename} (p.{c.page_number})
              </span>
              <span className="kv-val">{c.rerank_score}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
