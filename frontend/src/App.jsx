import { useEffect, useRef, useState } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Columns, IconContext, SidebarSimple, Trash } from "@phosphor-icons/react";
import SourceDrawer from "./components/SourceDrawer";
import StudioChat from "./components/StudioChat";
import StudioSidebar from "./components/StudioSidebar";
import StudioLanding from "./pages/StudioLanding";
import {
  deleteFile,
  fetchHealth,
  getIngestionJob,
  listFiles,
  reindexFile,
  streamAnswer,
  submitFeedback,
  uploadFile,
  uploadYouTube,
} from "./lib/api";

const STORAGE_KEY = "studio_chats_v1";

function createChat() {
  return {
    id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
    title: "New chat",
    turns: [],
  };
}

function loadChats() {
  const fresh = createChat();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const nonEmpty = parsed.filter((c) => Array.isArray(c.turns) && c.turns.length > 0);
        return [fresh, ...nonEmpty];
      }
    }
  } catch {
    // ignore
  }
  return [fresh];
}

function ChatWorkspace() {
  const [health, setHealth] = useState(null);
  const [files, setFiles] = useState([]);
  const [jobs, setJobs] = useState({});
  const [selectedFileIds, setSelectedFileIds] = useState([]);
  const [initialChats] = useState(loadChats);
  const [chats, setChats] = useState(initialChats);
  const [activeChatId, setActiveChatId] = useState(initialChats[0].id);
  const [pendingDeleteChat, setPendingDeleteChat] = useState(null);

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeCitation, setActiveCitation] = useState(null);
  const [activeCitKey, setActiveCitKey] = useState(null);
  const [activeTrace, setActiveTrace] = useState(null);

  const [answerMode, setAnswerMode] = useState("detailed");
  const [isAnswering, setIsAnswering] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [stage, setStage] = useState("");

  const abortRef = useRef(null);
  const pollTimers = useRef(new Set());

  const activeChat = chats.find((c) => c.id === activeChatId) || chats[0];

  useEffect(() => {
    try {
      const toSave = chats.filter((c) => c.turns && c.turns.length > 0);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(toSave));
    } catch {
      // ignore
    }
  }, [chats]);

  useEffect(() => {
    refreshAll();
    return () => {
      pollTimers.current.forEach((id) => clearInterval(id));
      pollTimers.current.clear();
      if (abortRef.current) abortRef.current.abort();
    };
  }, []);

  async function refreshAll() {
    try {
      const [h, f] = await Promise.all([fetchHealth(), listFiles()]);
      setHealth(h);
      setFiles(f);
    } catch {
      // backend offline
    }
  }

  function pollJob(jobId) {
    const timer = setInterval(async () => {
      try {
        const job = await getIngestionJob(jobId);
        setJobs((prev) => ({ ...prev, [job.document_id]: job }));
        if (job.status === "completed" || job.status === "failed") {
          clearInterval(timer);
          pollTimers.current.delete(timer);
          refreshAll();
        }
      } catch {
        clearInterval(timer);
        pollTimers.current.delete(timer);
      }
    }, 2000);
    pollTimers.current.add(timer);
  }

  async function handleUploadFiles(fileList) {
    setUploading(true);
    try {
      const existingNames = new Set(files.map((existing) => existing.name.toLowerCase()));
      for (const f of fileList) {
        if (existingNames.has(f.name.toLowerCase())) {
          alert(`"${f.name}" is already in your library. Remove it first or rename the file.`);
          continue;
        }
        try {
          const res = await uploadFile(f);
          existingNames.add(f.name.toLowerCase());
          setJobs((prev) => ({
            ...prev,
            [res.document_id]: { status: "queued", progress: 5, stage: "queued" },
          }));
          pollJob(res.job_id);
        } catch (err) {
          alert(err.message);
        }
      }
      await refreshAll();
    } finally {
      setUploading(false);
    }
  }

  async function handleAddYouTube(url) {
    setUploading(true);
    try {
      const res = await uploadYouTube(url);
      setJobs((prev) => ({
        ...prev,
        [res.document_id]: { status: "queued", progress: 5, stage: "queued" },
      }));
      pollJob(res.job_id);
      await refreshAll();
    } catch (err) {
      alert(err.message);
    } finally {
      setUploading(false);
    }
  }

  async function handleReindexFile(file) {
    const res = await reindexFile(file.id);
    setJobs((prev) => ({
      ...prev,
      [file.id]: { status: "queued", progress: 5, stage: "queued" },
    }));
    pollJob(res.job_id);
    refreshAll();
  }

  async function handleDeleteFile(file) {
    try {
      await deleteFile(file.id);
      setFiles((prev) => prev.filter((f) => f.id !== file.id));
      setSelectedFileIds((prev) => prev.filter((id) => id !== file.id));
      setJobs((prev) => {
        const next = { ...prev };
        delete next[file.id];
        return next;
      });
      await refreshAll();
    } catch (err) {
      alert(err.message || "Failed to delete file.");
    }
  }

  function updateTurns(updater) {
    setChats((prev) =>
      prev.map((c) => {
        if (c.id !== activeChat.id) return c;
        const nextTurns = updater(c.turns);
        const firstQ = nextTurns[0]?.question;
        return {
          ...c,
          title: c.title === "New chat" && firstQ ? firstQ.slice(0, 38) : c.title,
          turns: nextTurns,
        };
      })
    );
  }

  async function handleSend(question) {
    if (isAnswering) return;
    const turnId = crypto.randomUUID ? crypto.randomUUID() : String(Date.now());
    const history = activeChat.turns.flatMap((t) =>
      t.answer
        ? [
            { role: "user", content: t.question },
            { role: "assistant", content: t.answer },
          ]
        : []
    );

    updateTurns((turns) => [
      ...turns,
      { id: turnId, question, status: "searching", answer: "", citations: [] },
    ]);

    setIsAnswering(true);
    setStage("input_guard");
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const resp = await streamAnswer(
        {
          query: question,
          history,
          document_ids: selectedFileIds,
          answer_mode: answerMode,
        },
        {
          onStage: (node) => setStage(node),
          onToken: (tok) => {
            updateTurns((turns) =>
              turns.map((t) =>
                t.id === turnId
                  ? { ...t, status: "streaming", answer: (t.answer || "") + tok }
                  : t
              )
            );
          },
        },
        controller.signal
      );

      updateTurns((turns) =>
        turns.map((t) =>
          t.id === turnId
            ? {
                ...t,
                status: "done",
                answer: resp.answer,
                citations: resp.citations,
                route: resp.route,
                abstentionReason: resp.abstentionReason,
                confidence: resp.confidence,
                requestId: resp.requestId,
                trace: resp.trace,
              }
            : t
        )
      );
      setActiveTrace(resp.trace);
      if (resp.citations?.length) {
        setActiveCitation(resp.citations[0]);
        setActiveCitKey(`${turnId}:${resp.citations[0].id}`);
      }
    } catch (err) {
      updateTurns((turns) =>
        turns.map((t) =>
          t.id === turnId ? { ...t, status: "error", error: err.message } : t
        )
      );
    } finally {
      setIsAnswering(false);
      setStage("");
      abortRef.current = null;
    }
  }

  return (
      <div className="studio">
        <StudioSidebar
          open={sidebarOpen}
          onToggle={() => setSidebarOpen(false)}
          health={health}
          chats={chats}
          activeChatId={activeChat.id}
          onSelectChat={(id) => {
            setActiveChatId(id);
            setActiveCitation(null);
            setActiveCitKey(null);
          }}
          onNewChat={() => {
            const existingBlank = chats.find((c) => c.messages.length === 0);
            if (existingBlank) {
              setActiveChatId(existingBlank.id);
              setActiveCitation(null);
              setActiveCitKey(null);
              return;
            }
            const c = createChat();
            setChats((prev) => [c, ...prev]);
            setActiveChatId(c.id);
            setActiveCitation(null);
            setActiveCitKey(null);
          }}
          onDeleteChat={(id) => {
            const target = chats.find((c) => c.id === id);
            if (target) setPendingDeleteChat(target);
          }}
          files={files}
          jobs={jobs}
          uploading={uploading}
          selectedFileIds={selectedFileIds}
          onToggleFile={(id) =>
            setSelectedFileIds((prev) =>
              prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
            )
          }
          onSelectAllFiles={() => setSelectedFileIds(files.map((f) => f.id))}
          onClearFiles={() => setSelectedFileIds([])}
          onUploadFiles={handleUploadFiles}
          onAddYouTube={handleAddYouTube}
          onReindexFile={handleReindexFile}
          onDeleteFile={handleDeleteFile}
        />

        <main className="main-pane">
          <header className="topbar">
            <div className="topbar-left">
              {!sidebarOpen && (
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => setSidebarOpen(true)}
                  title="Open sidebar"
                >
                  <SidebarSimple size={16} />
                </button>
              )}
              <span style={{ fontWeight: 600, fontSize: 13.5 }}>{activeChat.title}</span>
              <span className="scope-badge">
                {selectedFileIds.length > 0
                  ? `${selectedFileIds.length} file${selectedFileIds.length > 1 ? "s" : ""} connected`
                  : "No files connected"}
              </span>
            </div>

            <div className="topbar-right">
              {activeChat.turns.length > 0 && (
                <button
                  type="button"
                  className="toolbar-btn"
                  onClick={() => updateTurns(() => [])}
                >
                  <Trash size={13} />
                  <span>Clear chat</span>
                </button>
              )}
              <button
                type="button"
                className={`toolbar-btn ${drawerOpen ? "active" : ""}`}
                onClick={() => setDrawerOpen((v) => !v)}
              >
                <Columns size={14} />
                <span>Preview</span>
              </button>
            </div>
          </header>

          <StudioChat
            turns={activeChat.turns}
            isAnswering={isAnswering}
            stage={stage}
            selectedCount={selectedFileIds.length}
            answerMode={answerMode}
            onChangeAnswerMode={setAnswerMode}
            onSend={handleSend}
            onStop={() => abortRef.current?.abort()}
            onAttachFiles={handleUploadFiles}
            activeCitKey={activeCitKey}
            onSelectCitation={(turnId, cit) => {
              setActiveCitation(cit);
              setActiveCitKey(`${turnId}:${cit.id}`);
              setDrawerOpen(true);
            }}
            onFeedback={async (turn, useful, citIssue) => {
              await submitFeedback(turn.requestId, useful, citIssue);
            }}
          />
        </main>

        {drawerOpen && (
          <SourceDrawer
            citation={activeCitation}
            trace={activeTrace}
            onClose={() => setDrawerOpen(false)}
          />
        )}

        {pendingDeleteChat && (
          <div
            className="modal-backdrop"
            onClick={() => setPendingDeleteChat(null)}
          >
            <div className="modal-card" onClick={(e) => e.stopPropagation()}>
              <h3 className="modal-title">Delete chat?</h3>
              <p className="modal-desc">
                Are you sure you want to delete <strong>"{pendingDeleteChat.title}"</strong>? This
                action cannot be undone.
              </p>
              <div className="modal-actions">
                <button
                  type="button"
                  className="toolbar-btn"
                  onClick={() => setPendingDeleteChat(null)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="modal-delete-btn"
                  onClick={() => {
                    const id = pendingDeleteChat.id;
                    setPendingDeleteChat(null);
                    setChats((prev) => {
                      const rest = prev.filter((c) => c.id !== id);
                      if (rest.length === 0) {
                        const c = createChat();
                        setActiveChatId(c.id);
                        return [c];
                      }
                      if (id === activeChatId) setActiveChatId(rest[0].id);
                      return rest;
                    });
                  }}
                >
                  Delete
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
  );
}

export default function App() {
  return (
    <IconContext.Provider value={{ weight: "regular" }}>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<StudioLanding />} />
          <Route path="/app" element={<ChatWorkspace />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </IconContext.Provider>
  );
}
