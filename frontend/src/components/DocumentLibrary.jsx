import { useRef, useState } from "react";
import { FileText, RefreshCw, Trash2, Upload } from "lucide-react";
import { deleteDocument, getIngestionJob, reindexDocument, uploadDocument } from "../api/client";

export default function DocumentLibrary({
  documents,
  selectedDocIds,
  onToggleSelect,
  onRefresh,
}) {
  const fileRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [jobs, setJobs] = useState({});
  const [error, setError] = useState("");

  async function pollJob(jobId) {
    const timer = setInterval(async () => {
      try {
        const job = await getIngestionJob(jobId);
        setJobs((prev) => ({ ...prev, [job.document_id]: job }));
        if (job.status === "completed" || job.status === "failed") {
          clearInterval(timer);
          onRefresh();
        }
      } catch {
        clearInterval(timer);
      }
    }, 2000);
  }

  async function handleFiles(files) {
    if (!files || !files.length) return;
    setError("");
    setUploading(true);
    try {
      for (const file of files) {
        const res = await uploadDocument(file);
        setJobs((prev) => ({
          ...prev,
          [res.document_id]: { status: "queued", progress: 5, stage: "queued" },
        }));
        pollJob(res.job_id);
      }
      await onRefresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function handleReindex(docId) {
    const res = await reindexDocument(docId);
    setJobs((prev) => ({
      ...prev,
      [docId]: { status: "queued", progress: 5, stage: "queued" },
    }));
    pollJob(res.job_id);
    onRefresh();
  }

  async function handleDelete(docId) {
    await deleteDocument(docId);
    onRefresh();
  }

  return (
    <div className="docs-scroll">
      <div
        className="upload-zone"
        onClick={() => fileRef.current?.click()}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          handleFiles(e.dataTransfer.files);
        }}
      >
        <Upload size={16} style={{ marginBottom: 4 }} />
        <div>{uploading ? "Uploading..." : "Drop PDF, DOCX, PPTX, or Image"}</div>
        <input
          ref={fileRef}
          type="file"
          multiple
          hidden
          accept=".pdf,.docx,.pptx,.png,.jpg,.jpeg,.webp"
          onChange={(e) => handleFiles(e.target.files)}
        />
      </div>

      {error && (
        <div style={{ color: "var(--danger)", fontSize: 12, marginBottom: 8 }}>{error}</div>
      )}

      {documents.map((doc) => {
        const isSelected = selectedDocIds.includes(doc.document_id);
        const job = jobs[doc.document_id];
        return (
          <div key={doc.document_id} className={`doc-item ${isSelected ? "selected" : ""}`}>
            <div className="doc-item-row">
              <label
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                  cursor: "pointer",
                  overflow: "hidden",
                  flex: 1,
                }}
              >
                <input
                  type="checkbox"
                  checked={isSelected}
                  onChange={() => onToggleSelect(doc.document_id)}
                />
                <FileText size={13} />
                <span className="doc-name" title={doc.filename}>
                  {doc.filename}
                </span>
              </label>
              <div style={{ display: "flex", gap: 2 }}>
                <button
                  className="icon-btn"
                  title="Re-index"
                  onClick={() => handleReindex(doc.document_id)}
                >
                  <RefreshCw size={12} />
                </button>
                <button
                  className="icon-btn"
                  title="Delete"
                  onClick={() => handleDelete(doc.document_id)}
                >
                  <Trash2 size={12} />
                </button>
              </div>
            </div>
            <div className="doc-meta">
              <strong>{job && job.status !== "completed" ? `${job.stage} (${job.progress}%)` : doc.status}</strong>
              {doc.status === "completed" &&
                ` · ${doc.page_count}p · ${doc.chunk_count} chunks · ${doc.asset_count} assets`}
            </div>
            {job?.error_message && (
              <div style={{ color: "var(--danger)", fontSize: 11, marginTop: 4 }}>
                {job.error_message}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
