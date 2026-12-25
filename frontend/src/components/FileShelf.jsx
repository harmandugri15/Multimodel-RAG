import { useRef, useState } from "react";
import {
  ArrowsClockwise,
  FileText,
  FilmStrip,
  Image as ImageIcon,
  Plus,
  Trash,
  Waveform,
} from "@phosphor-icons/react";
import styles from "./FileShelf.module.css";

function truncateMiddle(name = "", max = 20) {
  if (name.length <= max) return name;
  const dot = name.lastIndexOf(".");
  const ext = dot > 0 ? name.slice(dot) : "";
  const base = dot > 0 ? name.slice(0, dot) : name;
  const keep = Math.max(4, max - ext.length - 3);
  const head = Math.ceil(keep * 0.65);
  const tail = keep - head;
  return `${base.slice(0, head)}...${tail > 0 ? base.slice(-tail) : ""}${ext}`;
}

function statusLabel(file, job) {
  if (job && job.status !== "completed" && job.status !== "failed") {
    return "Reading pages";
  }
  if (file.status === "failed" || job?.status === "failed") return "Failed";
  if (file.status === "completed") {
    return file.pageCount ? `${file.pageCount} p` : "Ready";
  }
  return "Reading pages";
}

function KindIcon({ kind }) {
  if (kind === "image") return <ImageIcon size={14} />;
  if (kind === "audio") return <Waveform size={14} />;
  if (kind === "video") return <FilmStrip size={14} />;
  return <FileText size={14} />;
}

export default function FileShelf({
  files,
  jobs,
  selectedFileIds,
  onToggleFile,
  onSelectAllFiles,
  onClearFileSelection,
  onAddFiles,
  onReindexFile,
  onRemoveFile,
  chats,
  activeChatId,
  onSelectChat,
  onNewChat,
  onDeleteChat,
  compact = false,
}) {
  const inputRef = useRef(null);
  const [filter, setFilter] = useState("");
  const q = filter.trim().toLowerCase();
  const visibleFiles = files.filter((f) => f.name.toLowerCase().includes(q));
  const visibleChats = chats.filter((c) => c.title.toLowerCase().includes(q));

  return (
    <aside className={`${styles.shelf} ${compact ? styles.compact : ""}`} aria-label="Files and chats">
      {!compact && (
        <div className={styles.searchBox}>
          <input
            type="search"
            className={styles.searchInput}
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter files and chats"
            aria-label="Filter files and chats"
          />
        </div>
      )}

      <div className={styles.sectionHeader}>
        <span>Files ({files.length})</span>
        {!compact && files.length > 0 && (
          <div className={styles.headerActions}>
            {selectedFileIds.length > 0 ? (
              <button type="button" className={styles.textLinkBtn} onClick={onClearFileSelection}>
                Clear
              </button>
            ) : (
              <button type="button" className={styles.textLinkBtn} onClick={onSelectAllFiles}>
                Select all
              </button>
            )}
          </div>
        )}
      </div>

      <div className={styles.filesList}>
        {visibleFiles.map((file) => {
          const isSelected = selectedFileIds.includes(file.id);
          const job = jobs[file.id];
          const label = statusLabel(file, job);
          return (
            <div
              key={file.id}
              role="button"
              tabIndex={0}
              className={`${styles.fileRow} ${isSelected ? styles.selected : ""}`}
              onClick={() => onToggleFile(file.id)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onToggleFile(file.id);
                }
              }}
              aria-pressed={isSelected}
              title={file.name}
            >
              <span className={`${styles.thumb} ${styles[file.kind] || ""}`}>
                <KindIcon kind={file.kind} />
              </span>
              <span className={styles.fileInfo}>
                <span className={styles.fileName}>{truncateMiddle(file.name)}</span>
                <span className={`${styles.fileStatus} ${label === "Failed" ? styles.failed : ""}`}>
                  {label}
                </span>
              </span>
              {!compact && (
                <span className={styles.rowActions}>
                  <button
                    type="button"
                    className={styles.rowActionBtn}
                    aria-label={`Re-index ${file.name}`}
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
                    className={`${styles.rowActionBtn} ${styles.danger}`}
                    aria-label={`Remove file ${file.name}`}
                    title="Remove file"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRemoveFile(file);
                    }}
                  >
                    <Trash size={13} />
                  </button>
                </span>
              )}
            </div>
          );
        })}
      </div>

      <div className={styles.addFilesWrap}>
        <button
          type="button"
          className={styles.addFilesBtn}
          onClick={() => inputRef.current?.click()}
        >
          <Plus size={15} />
          <span>Add files</span>
        </button>
        <input
          ref={inputRef}
          type="file"
          multiple
          hidden
          accept=".pdf,.docx,.pptx,.png,.jpg,.jpeg,.webp"
          onChange={(e) => {
            if (e.target.files?.length) onAddFiles(Array.from(e.target.files));
            e.target.value = "";
          }}
        />
      </div>

      <div className={styles.sectionHeader}>
        <span>Chats ({chats.length})</span>
        <button
          type="button"
          className={styles.newChatBtn}
          onClick={onNewChat}
          aria-label="New chat"
          title="New chat"
        >
          <Plus size={15} />
        </button>
      </div>

      <div className={styles.chatsList}>
        {visibleChats.map((chat) => (
          <div
            key={chat.id}
            role="button"
            tabIndex={0}
            className={`${styles.chatRow} ${chat.id === activeChatId ? styles.active : ""}`}
            onClick={() => onSelectChat(chat.id)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onSelectChat(chat.id);
              }
            }}
          >
            <span className={styles.chatTitle}>{chat.title}</span>
            <button
              type="button"
              className={styles.removeBtn}
              aria-label={`Delete chat ${chat.title}`}
              title="Delete chat"
              onClick={(e) => {
                e.stopPropagation();
                onDeleteChat(chat.id);
              }}
            >
              <Trash size={13} />
            </button>
          </div>
        ))}
      </div>
    </aside>
  );
}
