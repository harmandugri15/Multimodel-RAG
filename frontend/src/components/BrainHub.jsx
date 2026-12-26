import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowsClockwise,
  Brain,
  Check,
  FileText,
  Image as ImageIcon,
  MusicNote,
  Plus,
  Trash,
  VideoCamera,
  X,
  YoutubeLogo,
} from "@phosphor-icons/react";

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
  onAddYouTube,
  onReindexFile,
  onDeleteFile,
}) {
  const fileRef = useRef(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [ytUrl, setYtUrl] = useState("");

  const busyEntry = files
    .map((f) => ({ file: f, job: jobs[f.id] }))
    .find(
      ({ file, job }) =>
        (job && job.status !== "completed" && job.status !== "failed") ||
        file.status === "queued" ||
        file.status === "processing"
    );

  const isAnyBusy = uploading || Boolean(busyEntry);

  useEffect(() => {
    if (!modalOpen) return;
    const onKey = (e) => {
      if (e.key === "Escape") setModalOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [modalOpen]);

  return (
    <div
      className="brain-hub-wrap"
      onDragOver={(e) => e.preventDefault()}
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

      {/* Big Centered Brain Icon in Sidebar (no scrolling) */}
      <div className="brain-sidebar-center">
        <button
          type="button"
          className={`brain-big-orb ${selectedFileIds.length > 0 ? "active" : ""} ${
            isAnyBusy ? "busy" : ""
          }`}
          onClick={() => setModalOpen(true)}
          title="Click to open Knowledge Brain connectivity popup"
        >
          {isAnyBusy && <span className="brain-spinner-ring" />}
          <Brain size={44} weight="duotone" />
          <span className="brain-big-count">
            {uploading
              ? "..."
              : busyEntry?.job
              ? `${busyEntry.job.progress || 5}%`
              : `${selectedFileIds.length}/${files.length}`}
          </span>
        </button>

        <div className="brain-sidebar-caption">
          <strong>
            {selectedFileIds.length > 0
              ? `${selectedFileIds.length} ${
                  selectedFileIds.length === 1 ? "file" : "files"
                } connected`
              : "No files connected"}
          </strong>
          <span>Click Brain to connect · Drop to upload</span>
        </div>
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

      <input
        ref={fileRef}
        type="file"
        multiple
        hidden
        accept=".pdf,.docx,.pptx,.png,.jpg,.jpeg,.webp,.mp3,.wav,.m4a,.ogg,.flac,.mp4,.webm,.mov,.mkv"
        onChange={(e) => {
          if (e.target.files?.length) onUploadFiles(Array.from(e.target.files));
          e.target.value = "";
        }}
      />

      {/* Huawei Super-Device / Bluetooth Connectivity Popup */}
      {modalOpen &&
        createPortal(
          <div
            className="brain-modal-backdrop"
            onClick={() => setModalOpen(false)}
          >
            <div
              className="brain-modal"
              onClick={(e) => e.stopPropagation()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (!uploading && e.dataTransfer.files?.length) {
                  onUploadFiles(Array.from(e.dataTransfer.files));
                }
              }}
            >
              <div className="brain-modal-header">
                <div className="brain-modal-title-wrap">
                  <span className="brain-modal-badge">
                    <Brain size={18} weight="duotone" />
                  </span>
                  <div>
                    <h3>Knowledge Brain</h3>
                    <p>
                      Click any document card to tether it to this chat, just like Bluetooth
                      device pairing.
                    </p>
                  </div>
                </div>

                <div className="brain-modal-header-actions">
                  {files.length > 0 && (
                    <button
                      type="button"
                      className="brain-modal-btn secondary"
                      onClick={
                        selectedFileIds.length > 0 ? onClearFiles : onSelectAllFiles
                      }
                    >
                      {selectedFileIds.length > 0 ? "Disconnect all" : "Connect all"}
                    </button>
                  )}
                  <button
                    type="button"
                    className="brain-modal-btn primary"
                    onClick={() => !uploading && fileRef.current?.click()}
                    disabled={uploading}
                  >
                    <Plus size={14} weight="bold" />
                    <span>{uploading ? "Uploading..." : "Add files"}</span>
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => setModalOpen(false)}
                    aria-label="Close popup"
                  >
                    <X size={16} />
                  </button>
                </div>
              </div>

              <div className="brain-modal-body">
                {/* Left Huawei Hub Visual */}
                <div className="brain-huawei-hub">
                  <div className="brain-huawei-rings">
                    <span className="huawei-ring r1" />
                    <span className="huawei-ring r2" />
                    <div
                      className={`brain-huawei-core ${
                        selectedFileIds.length > 0 ? "active" : ""
                      }`}
                    >
                      {isAnyBusy && <span className="brain-spinner-ring" />}
                      <Brain size={46} weight="duotone" />
                    </div>
                  </div>
                  <div className="brain-huawei-status">
                    <strong>
                      {selectedFileIds.length} of {files.length} connected
                    </strong>
                    <span>
                      {selectedFileIds.length > 0
                        ? "Tethered to active chat"
                        : "Select a document to search"}
                    </span>
                  </div>
                </div>

                {/* Right Connected Device Cards */}
                <div className="brain-device-grid">
                  {onAddYouTube && (
                    <form
                      className="brain-yt-bar"
                      onSubmit={(e) => {
                        e.preventDefault();
                        const trimmed = ytUrl.trim();
                        if (!trimmed || uploading) return;
                        onAddYouTube(trimmed);
                        setYtUrl("");
                      }}
                    >
                      <YoutubeLogo size={18} weight="duotone" className="brain-yt-icon" />
                      <input
                        type="url"
                        value={ytUrl}
                        onChange={(e) => setYtUrl(e.target.value)}
                        placeholder="Paste YouTube video link (youtube.com/watch?v=... or youtu.be/...)"
                        disabled={uploading}
                      />
                      <button type="submit" disabled={!ytUrl.trim() || uploading}>
                        Add link
                      </button>
                    </form>
                  )}
                  {files.length === 0 ? (
                    <div className="brain-modal-empty">
                      No documents uploaded yet. Click <strong>Add files</strong> or drop
                      PDFs, DOCX, PPTX, or images here.
                    </div>
                  ) : (
                    files.map((file) => {
                      const isConnected = selectedFileIds.includes(file.id);
                      const job = jobs[file.id];
                      const busy =
                        job && job.status !== "completed" && job.status !== "failed";
                      const isImg = file.kind === "image";

                      return (
                        <div
                          key={file.id}
                          className={`huawei-device-card ${
                            isConnected ? "connected" : ""
                          }`}
                          onClick={() => onToggleFile(file.id)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              onToggleFile(file.id);
                            }
                          }}
                        >
                          <div className="huawei-device-tether">
                            <span
                              className={`tether-dot ${isConnected ? "on" : ""}`}
                            />
                            <span
                              className={`tether-line ${isConnected ? "on" : ""}`}
                            />
                          </div>

                          <div className="huawei-device-icon">
                            {file.kind === "youtube" ? (
                              <YoutubeLogo size={20} weight="duotone" />
                            ) : file.kind === "audio" ? (
                              <MusicNote size={20} weight="duotone" />
                            ) : file.kind === "video" ? (
                              <VideoCamera size={20} weight="duotone" />
                            ) : isImg ? (
                              <ImageIcon size={20} weight="duotone" />
                            ) : (
                              <FileText size={20} weight="duotone" />
                            )}
                          </div>

                          <div className="huawei-device-info">
                            <div className="huawei-device-name" title={file.name}>
                              {file.name}
                            </div>
                            <div className="huawei-device-meta">
                              {busy
                                ? `${STAGE_LABELS[job.stage] || job.stage} (${
                                    job.progress || 0
                                  }%)`
                                : file.status === "failed"
                                ? "Failed — click Re-index to retry"
                                : `${(file.kind || "file").toUpperCase()} · ${
                                    file.pageCount || 1
                                  }p · ${file.chunkCount || 0} chunks`}
                            </div>
                          </div>

                          <div className="huawei-device-right">
                            <span
                              className={`huawei-pair-pill ${
                                isConnected ? "connected" : ""
                              }`}
                            >
                              {isConnected ? (
                                <>
                                  <Check size={11} weight="bold" />
                                  <span>Connected</span>
                                </>
                              ) : (
                                <span>Connect</span>
                              )}
                            </span>

                            <div
                              className="brain-detail-actions"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                className="icon-btn"
                                title="Re-index file"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onReindexFile(file);
                                }}
                              >
                                <ArrowsClockwise size={13} />
                              </button>
                              <button
                                type="button"
                                className="icon-btn danger"
                                title="Delete file"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onDeleteFile(file);
                                }}
                              >
                                <Trash size={13} />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
