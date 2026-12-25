import { useRef, useState } from "react";
import { ArrowsClockwise, Trash } from "@phosphor-icons/react";

function firstLetter(name = "") {
  const ch = name.trim().charAt(0);
  return ch ? ch.toUpperCase() : "F";
}

const STAGE_LABELS = {
  queued: "Queued...",
  parsing: "Parsing layout...",
  captioning_visuals: "Describing visuals...",
  saving_assets: "Extracting tables & figures...",
  chunking: "Chunking sections...",
  embedding_and_indexing: "Indexing vectors...",
};

export default function BrainHub({
  files,
  jobs,
  uploading,
  selectedFileIds,
  onToggleFile,
  onSelectAllFiles,
  onClearFiles,
  onUploadFiles,
  onReindexFile,
  onDeleteFile,
}) {
  const fileRef = useRef(null);
  const [scattered, setScattered] = useState(false);
  const [hoveredFile, setHoveredFile] = useState(null);

  const cx = 124;
  const cy = 104;
  const radius = 76;

  const visibleFiles = files.slice(0, 8);
  const positioned = visibleFiles.map((f, idx) => {
    const angle = (-Math.PI / 2) + (idx * 2 * Math.PI) / Math.max(visibleFiles.length, 1);
    const isSelected = selectedFileIds.includes(f.id);
    const r = isSelected ? radius - 10 : radius;
    return {
      file: f,
      isSelected,
      x: cx + r * Math.cos(angle),
      y: cy + r * Math.sin(angle),
    };
  });

  // Detect any currently processing file so loading animation is always visible
  const busyEntry = files
    .map((f) => ({ file: f, job: jobs[f.id] }))
    .find(
      ({ file, job }) =>
        (job && job.status !== "completed" && job.status !== "failed") ||
        file.status === "queued" ||
        file.status === "processing"
    );

  const isAnyBusy = uploading || Boolean(busyEntry);

  const activeDetail =
    hoveredFile ||
    busyEntry?.file ||
    files.find((f) => selectedFileIds.includes(f.id)) ||
    null;
  const activeJob = activeDetail ? jobs[activeDetail.id] : null;
  const isActiveBusy =
    activeJob && activeJob.status !== "completed" && activeJob.status !== "failed";

  return (
    <div
      className="brain-hub-wrap"
      onMouseEnter={() => setScattered(true)}
      onMouseLeave={() => {
        setScattered(false);
        setHoveredFile(null);
      }}
      onDragOver={(e) => {
        e.preventDefault();
        setScattered(true);
      }}
      onDrop={(e) => {
        e.preventDefault();
        if (!uploading && e.dataTransfer.files?.length) {
          onUploadFiles(Array.from(e.dataTransfer.files));
        }
      }}
    >
      <div className="section-head">
        <span>Knowledge Brain ({files.length})</span>
        {files.length > 0 && (
          <button
            type="button"
            className="section-link"
            onClick={selectedFileIds.length > 0 ? onClearFiles : onSelectAllFiles}
          >
            {selectedFileIds.length > 0 ? "Disconnect all" : "Connect all"}
          </button>
        )}
      </div>

      <div className="brain-scatter-stage">
        <svg className="brain-scatter-svg" viewBox="0 0 248 208">
          {scattered &&
            positioned.map((node) => (
              <line
                key={node.file.id}
                x1={cx}
                y1={cy}
                x2={node.x}
                y2={node.y}
                className={node.isSelected ? "brain-link connected" : "brain-link"}
              />
            ))}
        </svg>

        {/* Central Brain Core with spinning loader ring when uploading/chunking/indexing */}
        <button
          type="button"
          className={`brain-core ${selectedFileIds.length > 0 ? "active" : ""} ${
            isAnyBusy ? "busy" : ""
          }`}
          style={{ left: `${cx}px`, top: `${cy}px` }}
          onClick={() => !uploading && fileRef.current?.click()}
          title="Hover to scatter files · Click or drop to upload"
        >
          {isAnyBusy && <span className="brain-spinner-ring" />}
          <svg
            width="28"
            height="28"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M9.5 2A2.5 2.5 0 0 1 12 4.5v15a2.5 2.5 0 0 1-4.96.44 2.5 2.5 0 0 1-2.96-3.08 3 3 0 0 1-.34-5.58 2.5 2.5 0 0 1 1.32-4.24 2.5 2.5 0 0 1 4.44-1.54" />
            <path d="M14.5 2A2.5 2.5 0 0 0 12 4.5v15a2.5 2.5 0 0 0 4.96.44 2.5 2.5 0 0 0 2.96-3.08 3 3 0 0 0 .34-5.58 2.5 2.5 0 0 0-1.32-4.24 2.5 2.5 0 0 0-4.44-1.54" />
          </svg>
          <span className="brain-core-count">
            {uploading
              ? "..."
              : busyEntry?.job
              ? `${busyEntry.job.progress || 5}%`
              : `${selectedFileIds.length || files.length}`}
          </span>
        </button>

        {/* Clean Monogram First-Letter Bubbles */}
        {positioned.map((node, idx) => {
          const f = node.file;
          const job = jobs[f.id];
          const busy = job && job.status !== "completed" && job.status !== "failed";
          return (
            <button
              key={f.id}
              type="button"
              className={`orbit-node scatter-node ${scattered ? "open" : ""} ${
                node.isSelected ? "connected" : ""
              } ${busy ? "busy" : ""} ${f.kind}`}
              style={{
                left: `${scattered ? node.x : cx}px`,
                top: `${scattered ? node.y : cy}px`,
                transitionDelay: scattered ? `${idx * 26}ms` : "0ms",
              }}
              onClick={() => onToggleFile(f.id)}
              onMouseEnter={() => setHoveredFile(f)}
              title={`${f.name} — click to ${node.isSelected ? "disconnect" : "connect"}`}
            >
              {busy ? (
                <span className="orbit-pct">{job.progress || 5}%</span>
              ) : (
                <span className="orbit-monogram">{firstLetter(f.name)}</span>
              )}
            </button>
          );
        })}

        <input
          ref={fileRef}
          type="file"
          multiple
          hidden
          accept=".pdf,.docx,.pptx,.png,.jpg,.jpeg,.webp"
          onChange={(e) => {
            if (e.target.files?.length) onUploadFiles(Array.from(e.target.files));
            e.target.value = "";
          }}
        />
      </div>

      {/* Live Loading Bar when uploading/chunking/indexing */}
      {isAnyBusy && (
        <div className="brain-loader-bar">
          <div className="brain-loader-top">
            <span className="brain-loader-dot" />
            <span>
              {uploading
                ? "Uploading file..."
                : `${STAGE_LABELS[busyEntry?.job?.stage] || "Processing..."} (${
                    busyEntry?.job?.progress || 5
                  }%)`}
            </span>
          </div>
          <div className="brain-loader-track">
            <div
              className="brain-loader-fill"
              style={{ width: `${uploading ? 18 : busyEntry?.job?.progress || 12}%` }}
            />
          </div>
        </div>
      )}

      {/* Full Filename & Actions Bar */}
      {activeDetail && (
        <div className="brain-detail-bar">
          <div className="brain-detail-info">
            <div className="brain-detail-name" title={activeDetail.name}>
              {activeDetail.name}
            </div>
            <div className="brain-detail-meta">
              {isActiveBusy
                ? `${STAGE_LABELS[activeJob.stage] || activeJob.stage} (${activeJob.progress || 0}%)`
                : `${activeDetail.pageCount || 1}p · ${activeDetail.chunkCount || 0} chunks`}
            </div>
          </div>
          <div className="brain-detail-actions">
            <button
              type="button"
              className="icon-btn"
              title="Re-index file"
              onClick={() => onReindexFile(activeDetail)}
            >
              <ArrowsClockwise size={13} />
            </button>
            <button
              type="button"
              className="icon-btn danger"
              title="Delete file"
              onClick={() => {
                if (hoveredFile?.id === activeDetail.id) setHoveredFile(null);
                onDeleteFile(activeDetail);
              }}
            >
              <Trash size={13} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
