export async function fetchHealth() {
  const res = await fetch("/health");
  return res.json();
}

export async function listDocuments() {
  const res = await fetch("/api/v1/documents");
  if (!res.ok) throw new Error("Failed to load documents");
  return res.json();
}

export async function uploadDocument(file) {
  const form = new FormData();
  form.append("file", file);
  const res = await fetch("/api/v1/documents", {
    method: "POST",
    body: form,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Upload failed");
  }
  return res.json();
}

export async function getIngestionJob(jobId) {
  const res = await fetch(`/api/v1/ingestion/${jobId}`);
  if (!res.ok) throw new Error("Failed to check job");
  return res.json();
}

export async function deleteDocument(documentId) {
  const res = await fetch(`/api/v1/documents/${documentId}`, { method: "DELETE" });
  if (!res.ok) throw new Error("Delete failed");
  return res.json();
}

export async function reindexDocument(documentId) {
  const res = await fetch(`/api/v1/documents/${documentId}/reindex`, { method: "POST" });
  if (!res.ok) throw new Error("Reindex failed");
  return res.json();
}

export async function streamChat(payload, onStage) {
  const res = await fetch("/api/v1/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...payload, stream: true }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Chat request failed");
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
      } else if (eventType === "done") {
        finalData = parsed;
      }
    }
  }
  return finalData;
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
