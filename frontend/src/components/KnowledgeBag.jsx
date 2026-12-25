import { useRef, useState } from "react";
import { Check, FileText, Plus, RefreshCw, ShoppingBag, Trash2 } from "lucide-react";
import { deleteDocument, getIngestionJob, reindexDocument, uploadDocument } from "../api/client";

export default function KnowledgeBag({
  documents,
  selectedDocIds,
  onToggleSelect,
  onRefresh,
  placement = "sidebar", // "sidebar" | "composer"
}) {
  const [open, setOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [jobs, setJobs] = useState({});
  const [error, setError] = useState("");
  const fileRef = useRef(null);
  const closeTimer = useRef(null);

  function handleMouseEnter() {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    setOpen(true);
  }

  function handleMouseLeave() {
    closeTimer.current = setTimeout(() => setOpen(false), 180);
  }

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

  async function handleReindex(e, docId) {
    e.stopPropagation();
    const res = await reindexDocument(docId);
    setJobs((prev) => ({
      ...prev,
      [docId]: { status: "queued", progress: 5, stage: "queued" },
    }));
    pollJob(res.job_id);
    onRefresh();
  }

  async function handleDelete(e, docId) {
    e.stopPropagation();
    await deleteDocument(docId);
    onRefresh();
  }

  return (
    <div
      className={`bag-wrapper ${placement}`}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      {placement === "sidebar" ? (
        <button
          type="button"
          className={`bag-bubble-trigger ${open ? "open" : ""}`}
          onClick={() => setOpen((v) => !v)}
        >
          <span className="bag-trigger-left">
            <span className="bag-plus-orb" title="Add or browse documents">
              <ShoppingBag size={14} className="bag-icon" />
              <Plus size={10} className="bag-plus-badge" strokeWidth={3} />
            </span>
            <span>Knowledge Bag</span>
          </span>
          <span className="bag-count-pill">
            {selectedDocIds.length > 0
              ? `${selectedDocIds.length}/${documents.length}`
              : documents.length}
          </span>
        </button>
      ) : (
        <button
          type="button"
          className={`composer-bag-btn ${selectedDocIds.length > 0 ? "has-selection" : ""}`}
          onClick={() => setOpen((v) => !v)}
          title="Hover to select documents from your Knowledge Bag"
        >
          <ShoppingBag size={15} className="bag-icon" />
          <span>
            {selectedDocIds.length > 0
              ? `${selectedDocIds.length} in bag`
              : `Bag (${documents.length})`}
          </span>
        </button>
      )}

      {open && (
        <div
          className={`bag-popover ${placement}`}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            handleFiles(e.dataTransfer.files);
          }}
        >
          <div className="bag-popover-header">
            <span>Documents in Bag ({documents.length})</span>
            <input
              ref={fileRef}
              type="file"
              multiple
              hidden
              accept=".pdf,.docx,.pptx,.png,.jpg,.jpeg,.webp"
              onChange={(e) => handleFiles(e.target.files)}
            />
          </div>

          {error && <div className="bag-error">{error}</div>}

          <div className="bag-bubbles">
            {documents.map((doc, idx) => {
              const isSelected = selectedDocIds.includes(doc.document_id);
              const job = jobs[doc.document_id];
              const isBusy = job && job.status !== "completed" && job.status !== "failed";
              return (
                <div
                  key={doc.document_id}
                  className={`doc-bubble ${isSelected ? "selected" : ""}`}
                  style={{ animationDelay: `${idx * 45}ms` }}
                  onClick={() => onToggleSelect(doc.document_id)}
                >
                  <span className={`bubble-check ${isSelected ? "checked" : ""}`}>
                    {isSelected ? <Check size={11} strokeWidth={3} /> : <FileText size={11} />}
                  </span>
                  <div className="bubble-info">
                    <span className="bubble-name" title={doc.filename}>
                      {doc.filename}
                    </span>
                    <span className="bubble-meta">
                      {isBusy
                        ? `${job.stage} (${job.progress}%)`
                        : `${doc.page_count}p · ${doc.chunk_count}c · ${doc.asset_count}a`}
                    </span>
                  </div>
                  <div className="bubble-actions">
                    <button
                      type="button"
                      className="bubble-icon-btn"
                      title="Re-index"
                      onClick={(e) => handleReindex(e, doc.document_id)}
                    >
                      <RefreshCw size={12} />
                    </button>
                    <button
                      type="button"
                      className="bubble-icon-btn danger"
                      title="Delete document"
                      onClick={(e) => handleDelete(e, doc.document_id)}
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
              );
            })}

            <button
              type="button"
              className="doc-bubble add-doc-bubble"
              style={{ animationDelay: `${documents.length * 45}ms` }}
              onClick={() => fileRef.current?.click()}
            >
              <span className="bubble-check add-plus">
                <Plus size={12} strokeWidth={3} />
              </span>
              <span className="bubble-name">
                {uploading ? "Uploading..." : "Choose new document..."}
              </span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
