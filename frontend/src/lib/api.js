export function inferFileKind(filename = "", mimeType = "") {
  const lower = filename.toLowerCase();
  if (mimeType === "video/youtube" || lower.endsWith("[youtube]")) return "youtube";
  if (lower.endsWith(".pdf") || mimeType.includes("pdf")) return "pdf";
  if (/\.(png|jpe?g|webp|gif)$/.test(lower) || mimeType.startsWith("image/")) return "image";
  if (/\.(mp3|wav|m4a|ogg|flac)$/.test(lower) || mimeType.startsWith("audio/")) return "audio";
  if (/\.(mp4|webm|mov|mkv)$/.test(lower) || mimeType.startsWith("video/")) return "video";
  return "pdf";
}

export function normalizeAnswerMarkers(text = "") {
  // Convert backend [C1], [C2] markers to [1], [2] for Light Table
  return text.replace(/\[C(\d+)\]/g, "[$1]");
}

export function adaptCitation(raw, index) {
  const numMatch = String(raw.citation_id || "").match(/(\d+)/);
  const id = numMatch ? Number(numMatch[1]) : index + 1;
  const kind =
    raw.chunk_type === "image" || (raw.chunk_type === "figure" && raw.asset_url)
      ? "image"
      : inferFileKind(raw.filename);

  return {
    id,
    fileId: raw.document_id,
    kind,
    name: raw.filename || "document",
    quote: raw.excerpt || "",
    page: raw.page_number || 1,
    box: raw.box || null,
    fileUrl: raw.document_id ? `/api/v1/documents/${raw.document_id}/file` : null,
    assetUrl: raw.asset_url || null,
    structuredContent: raw.structured_content || null,
    chunkType: raw.chunk_type || "text",
    startSeconds: raw.start_seconds ?? null,
    endSeconds: raw.end_seconds ?? null,
    sourceUrl: raw.source_url || null,
  };
}

export async function fetchHealth() {
  const res = await fetch("/health");
  if (!res.ok) throw new Error("Server offline");
  return res.json();
}

export async function listFiles() {
  const res = await fetch("/api/v1/documents");
  if (!res.ok) throw new Error("Could not load files.");
  const docs = await res.json();
  return docs.map((d) => ({
    id: d.document_id,
    name: d.filename,
    kind: inferFileKind(d.filename, d.mime_type),
    status: d.status,
    pageCount: d.page_count,
    chunkCount: d.chunk_count,
    assetCount: d.asset_count,
    fileUrl: `/api/v1/documents/${d.document_id}/file`,
  }));
}

export async function uploadFile(file) {
  const form = new FormData();
  form.append("file", file);
  const res = await fetch("/api/v1/documents", {
    method: "POST",
    body: form,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || `Couldn't read ${file.name}. Check the file format and try again.`);
  }
  return res.json();
}

export async function uploadYouTube(url) {
  const res = await fetch("/api/v1/documents/youtube", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Could not add YouTube video.");
  }
  return res.json();
}

export async function getIngestionJob(jobId) {
  const res = await fetch(`/api/v1/ingestion/${jobId}`);
  if (!res.ok) throw new Error("Failed to check file status");
  return res.json();
}

export async function deleteFile(fileId) {
  const res = await fetch(`/api/v1/documents/${fileId}`, { method: "DELETE" });
  if (!res.ok) throw new Error("Could not remove file");
  return res.json();
}

export async function reindexFile(fileId) {
  const res = await fetch(`/api/v1/documents/${fileId}/reindex`, { method: "POST" });
  if (!res.ok) throw new Error("Could not re-index file");
  return res.json();
}

export async function submitFeedback(requestId, useful, citationIssue = false) {
  const res = await fetch("/api/v1/feedback", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      request_id: requestId,
      useful,
      citation_issue: citationIssue,
    }),
  });
  return res.json();
}

export async function streamAnswer(payload, callbacks = {}, signal) {
  const onStage = typeof callbacks === "function" ? callbacks : callbacks.onStage;
  const onToken = typeof callbacks === "function" ? undefined : callbacks.onToken;

  const res = await fetch("/api/v1/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...payload, stream: true }),
    signal,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "The answer stopped partway.");
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let finalData = null;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const events = buffer.split("\n\n");
    buffer = events.pop() || "";

    for (const evt of events) {
      const lines = evt.split("\n");
      let eventType = "message";
      let dataStr = "";
      for (const line of lines) {
        if (line.startsWith("event:")) eventType = line.slice(6).trim();
        if (line.startsWith("data:")) dataStr += line.slice(5).trim();
      }
      if (!dataStr) continue;
      const parsed = JSON.parse(dataStr);
      if (eventType === "stage" && onStage) {
        onStage(parsed.node);
      } else if (eventType === "token" && onToken) {
        onToken(parsed.token || "");
      } else if (eventType === "error") {
        throw new Error(parsed.detail || "The answer stopped partway.");
      } else if (eventType === "done") {
        finalData = parsed;
      }
    }
  }

  if (!finalData) {
    throw new Error("The answer stopped partway.");
  }

  const citations = (finalData.citations || []).map(adaptCitation);
  return {
    requestId: finalData.request_id,
    answer: normalizeAnswerMarkers(finalData.answer || ""),
    citations,
    route: finalData.route,
    abstentionReason: finalData.abstention_reason,
    confidence: finalData.confidence ?? finalData.trace?.confidence ?? null,
    trace: finalData.trace,
  };
}
