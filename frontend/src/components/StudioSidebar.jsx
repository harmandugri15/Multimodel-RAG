import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowUpRight,
  Plus,
  MagnifyingGlass,
  SidebarSimple,
  Trash,
} from "@phosphor-icons/react";
import BrainHub from "./BrainHub";
import MascotAvatar from "./MascotAvatar";

function truncateMiddle(name = "", max = 22) {
  if (name.length <= max) return name;
  const dot = name.lastIndexOf(".");
  const ext = dot > 0 ? name.slice(dot) : "";
  const base = dot > 0 ? name.slice(0, dot) : name;
  const keep = Math.max(4, max - ext.length - 3);
  return `${base.slice(0, Math.ceil(keep * 0.65))}...${base.slice(-Math.floor(keep * 0.35))}${ext}`;
}

function ProgressCirclet({ progress = 0 }) {
  const r = 10;
  const c = 2 * Math.PI * r;
  const pct = Math.max(5, Math.min(100, progress));
  const offset = c - (pct / 100) * c;
  return (
    <span className="progress-ring" title={`${pct}%`}>
      <svg width="26" height="26" viewBox="0 0 26 26">
        <circle className="progress-ring-track" cx="13" cy="13" r={r} />
        <circle
          className="progress-ring-fill"
          cx="13"
          cy="13"
          r={r}
          strokeDasharray={c}
          strokeDashoffset={offset}
        />
      </svg>
      <span className="progress-ring-text">{pct}</span>
    </span>
  );
}

const STAGE_LABELS = {
  queued: "Queued...",
  parsing: "Parsing layout...",
  captioning_visuals: "Describing visuals...",
  saving_assets: "Saving tables & figures...",
  chunking: "Chunking sections...",
  embedding_and_indexing: "Indexing vectors...",
};

export default function StudioSidebar({
  open,
  onToggle,
  health,
  chats,
  activeChatId,
  onSelectChat,
  onNewChat,
  onDeleteChat,
  files,
  jobs,
  uploading = false,
  selectedFileIds,
  onToggleFile,
  onSelectAllFiles,
  onClearFiles,
  onUploadFiles,
  onAddYouTube,
  onReindexFile,
  onDeleteFile,
}) {
  const [search, setSearch] = useState("");
  const [sidebarWidth, setSidebarWidth] = useState(276);
  const draggingRef = useRef(false);
  const navigate = useNavigate();

  const startResize = (e) => {
    e.preventDefault();
    draggingRef.current = true;
    const onMove = (ev) => {
      if (!draggingRef.current) return;
      const next = Math.max(240, Math.min(440, ev.clientX));
      setSidebarWidth(next);
    };
    const onUp = () => {
      draggingRef.current = false;
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  const q = search.trim().toLowerCase();
  const visibleChats = chats.filter((c) => c.title.toLowerCase().includes(q));
  const visibleFiles = files.filter((f) => f.name.toLowerCase().includes(q));

  return (
    <aside
      className={`sidebar ${open ? "" : "collapsed"}`}
      style={{ "--sidebar-w": `${sidebarWidth}px` }}
    >
      <div className="sidebar-header">
        <button
          type="button"
          className="brand"
          onClick={() => navigate("/")}
          style={{ background: "transparent", border: "none", color: "inherit", cursor: "pointer", padding: 0 }}
          title="Return to landing page"
        >
          <MascotAvatar size={26} mini />
          <span>Multimodal RAG</span>
        </button>
        <button type="button" className="icon-btn" onClick={onToggle} title="Collapse sidebar">
          <SidebarSimple size={16} />
        </button>
      </div>

      <div className="sidebar-top-actions">
        <div className="search-input-wrap">
          <MagnifyingGlass size={14} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search"
          />
        </div>
        <button type="button" className="new-chat-btn" onClick={onNewChat}>
          <span>New Chat</span>
          <Plus size={15} />
        </button>
      </div>

      <div className="section-head">
        <span>Chat History ({chats.length})</span>
      </div>
      <div className="chat-list">
        {visibleChats.map((c) => (
          <div
            key={c.id}
            className={`chat-row ${c.id === activeChatId ? "active" : ""}`}
            onClick={() => onSelectChat(c.id)}
          >
            <ArrowUpRight size={13} />
            <span className="chat-row-title">{c.title}</span>
            <div className="row-actions">
              <button
                type="button"
                className="icon-btn danger"
                title="Delete chat"
                onClick={(e) => {
                  e.stopPropagation();
                  onDeleteChat(c.id);
                }}
              >
                <Trash size={13} />
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className="files-section">
        <BrainHub
          files={visibleFiles}
          jobs={jobs}
          uploading={uploading}
          selectedFileIds={selectedFileIds}
          onToggleFile={onToggleFile}
          onSelectAllFiles={onSelectAllFiles}
          onClearFiles={onClearFiles}
          onUploadFiles={onUploadFiles}
          onAddYouTube={onAddYouTube}
          onReindexFile={onReindexFile}
          onDeleteFile={onDeleteFile}
        />
      </div>

      <div className="sidebar-footer">
        <span className={`status-pill ${health?.qdrant === "ok" ? "ok" : "warn"}`}>
          Qdrant: {health?.qdrant || "..."}
        </span>
        <span className={`status-pill ${health?.ollama === "ok" ? "ok" : "warn"}`}>
          Ollama: {health?.ollama || "..."}
        </span>
      </div>
      <div
        className="sidebar-resizer"
        onMouseDown={startResize}
        title="Drag to resize sidebar"
      />
    </aside>
  );
}
