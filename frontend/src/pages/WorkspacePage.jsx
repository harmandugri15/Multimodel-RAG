import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Moon, Plus, SidebarSimple, Sun, Trash } from "@phosphor-icons/react";
import Composer from "../components/Composer";
import FileShelf from "../components/FileShelf";
import LightTablePanel from "../components/LightTablePanel";
import TranscriptTurn from "../components/TranscriptTurn";
import {
  deleteFile,
  fetchHealth,
  getIngestionJob,
  listFiles,
  reindexFile,
  streamAnswer,
  submitFeedback,
  uploadFile,
} from "../lib/api";
import styles from "./WorkspacePage.module.css";

const STORAGE_KEY = "light_table_chats_v1";

function newChat(initialTurns = []) {
  return {
    id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
    title: initialTurns.length ? initialTurns[0].question.slice(0, 36) : "New chat",
    turns: initialTurns,
  };
}

const SAMPLE_TURNS = [
  {
    id: "sample-t1",
    question: "What changed between the drafts?",
    status: "done",
    answer:
      "The second draft moves the budget section up [1]. On the review call, the client asked for a shorter appendix and updated the site diagram [2].",
    citations: [
      {
        id: 1,
        fileId: "sample-pdf",
        kind: "pdf",
        name: "proposal.pdf",
        quote: "Section 2 moves the Q4 budget allocation ahead of the timeline.",
        page: 4,
        structuredContent:
          "**Section 2 — Budget Allocation (p. 4)**\n\nThe second draft moves the Q4 budget allocation ahead of the implementation timeline.",
      },
      {
        id: 2,
        fileId: "sample-img",
        kind: "image",
        name: "site-plan.png",
        quote: "Updated east-wing layout diagram.",
        page: 1,
        box: { x: 0.14, y: 0.25, w: 0.56, h: 0.34 },
      },
    ],
  },
];

export default function WorkspacePage({ theme, onToggleTheme }) {
  const [searchParams] = useSearchParams();
  const [files, setFiles] = useState([]);
  const [jobs, setJobs] = useState({});
  const [selectedFileIds, setSelectedFileIds] = useState([]);
  const [offline, setOffline] = useState(false);

  const [chats, setChats] = useState(() => {
    if (searchParams.get("sample") === "1") {
      return [newChat(SAMPLE_TURNS)];
    }
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore
    }
    return [newChat()];
  });
  const [activeChatId, setActiveChatId] = useState(() => chats[0].id);

  const [composerText, setComposerText] = useState("");
  const [answerMode, setAnswerMode] = useState("detailed");
  const [isAnswering, setIsAnswering] = useState(false);
  const [shelfOpen, setShelfOpen] = useState(true);
  const [openSource, setOpenSource] = useState(null); // { turnId, citation }
  const [draggingOver, setDraggingOver] = useState(false);
  const [removedToast, setRemovedToast] = useState(null);
  const [showJump, setShowJump] = useState(false);

  const abortRef = useRef(null);
  const composerRef = useRef(null);
  const scrollRef = useRef(null);
  const pendingDeleteTimer = useRef(null);
  const pollTimers = useRef(new Set());

  useEffect(() => {
    return () => {
      pollTimers.current.forEach((id) => clearInterval(id));
      pollTimers.current.clear();
      if (pendingDeleteTimer.current) clearTimeout(pendingDeleteTimer.current);
      if (abortRef.current) abortRef.current.abort();
    };
  }, []);

  const activeChat = chats.find((c) => c.id === activeChatId) || chats[0];
  const isCompactShelf = Boolean(openSource) || (typeof window !== "undefined" && window.innerWidth < 1280 && window.innerWidth >= 768);

  async function refreshFiles() {
    try {
      await fetchHealth();
      setOffline(false);
      const list = await listFiles();
      setFiles(list);
    } catch {
      setOffline(true);
    }
  }

  useEffect(() => {
    refreshFiles();
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(chats));
    } catch {
      // ignore
    }
  }, [chats]);

  // Global keyboard shortcuts: / focuses composer, [ and ] step through sources, Esc closes light table
  useEffect(() => {
    function onKey(e) {
      const tag = document.activeElement?.tagName;
      const inInput = tag === "INPUT" || tag === "TEXTAREA";
      if (e.key === "Escape" && openSource) {
        setOpenSource(null);
        composerRef.current?.focus();
        return;
      }
      if (inInput) return;
      if (e.key === "/") {
        e.preventDefault();
        composerRef.current?.focus();
      } else if (e.key === "[" && openSource) {
        stepSource(-1);
      } else if (e.key === "]" && openSource) {
        stepSource(1);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  function stepSource(delta) {
    if (!openSource) return;
    const turn = activeChat.turns.find((t) => t.id === openSource.turnId);
    if (!turn?.citations?.length) return;
    const idx = turn.citations.findIndex((c) => c.id === openSource.citation.id);
    const next = turn.citations[idx + delta];
    if (next) setOpenSource({ turnId: turn.id, citation: next });
  }

  function pollJob(jobId) {
    const timer = setInterval(async () => {
      try {
        const job = await getIngestionJob(jobId);
        setJobs((prev) => ({ ...prev, [job.document_id]: job }));
        if (job.status === "completed" || job.status === "failed") {
          clearInterval(timer);
          pollTimers.current.delete(timer);
          refreshFiles();
        }
      } catch {
        clearInterval(timer);
        pollTimers.current.delete(timer);
      }
    }, 2000);
    pollTimers.current.add(timer);
  }

  async function handleAddFiles(fileList) {
    for (const f of fileList) {
      try {
        const res = await uploadFile(f);
        setJobs((prev) => ({
          ...prev,
          [res.document_id]: { status: "queued", progress: 5, stage: "Reading pages" },
        }));
        pollJob(res.job_id);
      } catch (err) {
        alert(err.message);
      }
    }
    refreshFiles();
  }

  async function handleReindexFile(file) {
    try {
      const res = await reindexFile(file.id);
      setJobs((prev) => ({
        ...prev,
        [file.id]: { status: "queued", progress: 5, stage: "Reading pages" },
      }));
      pollJob(res.job_id);
      refreshFiles();
    } catch (err) {
      alert(err.message);
    }
  }

  function handleRemoveFile(file) {
    setFiles((prev) => prev.filter((f) => f.id !== file.id));
    setSelectedFileIds((prev) => prev.filter((id) => id !== file.id));
    if (pendingDeleteTimer.current) clearTimeout(pendingDeleteTimer.current);

    pendingDeleteTimer.current = setTimeout(async () => {
      try {
        await deleteFile(file.id);
      } finally {
        setRemovedToast(null);
        refreshFiles();
      }
    }, 4500);

    setRemovedToast({
      file,
      undo: () => {
        clearTimeout(pendingDeleteTimer.current);
        setRemovedToast(null);
        refreshFiles();
      },
    });
  }

  function updateTurns(updater) {
    setChats((prev) =>
      prev.map((c) => {
        if (c.id !== activeChat.id) return c;
        const nextTurns = updater(c.turns);
        const firstQ = nextTurns[0]?.question;
        return {
          ...c,
          title: c.title === "New chat" && firstQ ? firstQ.slice(0, 36) : c.title,
          turns: nextTurns,
        };
      })
    );
  }

  async function runQuestion(rawQuestion, overrideAllFiles = false) {
    const q = (rawQuestion ?? composerText).trim();
    if (!q || isAnswering) return;

    const turnId = crypto.randomUUID ? crypto.randomUUID() : String(Date.now());
    const history = activeChat.turns.flatMap((t) =>
      t.answer
        ? [
            { role: "user", content: t.question },
            { role: "assistant", content: t.answer },
          ]
        : []
    );

    const scopeIds = overrideAllFiles
      ? null
      : selectedFileIds.length > 0
      ? selectedFileIds
      : null;
    const scopeCount = scopeIds ? scopeIds.length : files.length;

    updateTurns((turns) => [
      ...turns,
      {
        id: turnId,
        question: q,
        status: "searching",
        statusText: scopeCount > 0 ? `Searching ${scopeCount} files` : "Searching",
        answer: "",
        citations: [],
      },
    ]);

    if (!rawQuestion) setComposerText("");
    setIsAnswering(true);
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const resp = await streamAnswer(
        { query: q, history, document_ids: scopeIds, answer_mode: answerMode },
        () => {},
        controller.signal
      );

      const isNothingFound = Boolean(resp.abstentionReason) && resp.route === "RETRIEVE";
      updateTurns((turns) =>
        turns.map((t) =>
          t.id === turnId
            ? {
                ...t,
                status: isNothingFound ? "nothing_found" : "done",
                answer: isNothingFound ? "" : resp.answer,
                citations: resp.citations,
                requestId: resp.requestId,
                trace: resp.trace,
              }
            : t
        )
      );
    } catch (err) {
      if (err.name === "AbortError") {
        updateTurns((turns) =>
          turns.map((t) =>
            t.id === turnId ? { ...t, status: "error", error: "The answer stopped partway." } : t
          )
        );
      } else {
        updateTurns((turns) =>
          turns.map((t) =>
            t.id === turnId ? { ...t, status: "error", error: err.message } : t
          )
        );
      }
    } finally {
      setIsAnswering(false);
      abortRef.current = null;
    }
  }

  function handleScroll() {
    const el = scrollRef.current;
    if (!el) return;
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    setShowJump(!nearBottom);
  }

  const activeTurn = openSource
    ? activeChat.turns.find((t) => t.id === openSource.turnId)
    : null;
  const activeCitIdx =
    activeTurn && openSource
      ? activeTurn.citations.findIndex((c) => c.id === openSource.citation.id)
      : -1;

  return (
    <div
      className={styles.shell}
      onDragOver={(e) => {
        e.preventDefault();
        setDraggingOver(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDraggingOver(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDraggingOver(false);
        if (e.dataTransfer.files?.length) {
          handleAddFiles(Array.from(e.dataTransfer.files));
        }
      }}
    >
      {draggingOver && <div className={styles.dropOverlay}>Drop to add</div>}

      <header className={styles.header}>
        <div className={styles.headerLeft}>
          <button
            type="button"
            className={styles.iconBtn}
            onClick={() => setShelfOpen((v) => !v)}
            aria-label="Toggle files shelf"
          >
            <SidebarSimple size={16} />
          </button>
          <Link to="/" className={styles.brandLink}>
            Light Table
          </Link>
        </div>
        <div className={styles.headerLeft}>
          <button
            type="button"
            className={styles.iconBtn}
            onClick={() => {
              const c = newChat();
              setChats((prev) => [c, ...prev]);
              setActiveChatId(c.id);
              setOpenSource(null);
            }}
          >
            <Plus size={15} />
            <span>New chat</span>
          </button>
          {activeChat.turns.length > 0 && (
            <button
              type="button"
              className={styles.iconBtn}
              onClick={() => {
                updateTurns(() => []);
                setOpenSource(null);
              }}
              title="Clear current chat"
            >
              <Trash size={15} />
              <span>Clear chat</span>
            </button>
          )}
          <button
            type="button"
            className={styles.iconBtn}
            onClick={onToggleTheme}
            aria-label="Toggle color theme"
          >
            {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
          </button>
        </div>
      </header>

      {offline && (
        <div className={styles.offlineBanner} role="status">
          Server offline. Check that the backend is running on port 8000.
        </div>
      )}

      <div className={styles.body}>
        {shelfOpen && (
          <FileShelf
            files={files}
            jobs={jobs}
            selectedFileIds={selectedFileIds}
            onToggleFile={(id) =>
              setSelectedFileIds((prev) =>
                prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
              )
            }
            onSelectAllFiles={() => setSelectedFileIds(files.map((f) => f.id))}
            onClearFileSelection={() => setSelectedFileIds([])}
            onAddFiles={handleAddFiles}
            onReindexFile={handleReindexFile}
            onRemoveFile={handleRemoveFile}
            chats={chats}
            activeChatId={activeChat.id}
            onSelectChat={(id) => {
              setActiveChatId(id);
              setOpenSource(null);
            }}
            onNewChat={() => {
              const c = newChat();
              setChats((prev) => [c, ...prev]);
              setActiveChatId(c.id);
              setOpenSource(null);
            }}
            onDeleteChat={(id) => {
              setChats((prev) => {
                const rest = prev.filter((c) => c.id !== id);
                if (rest.length === 0) {
                  const c = newChat();
                  setActiveChatId(c.id);
                  return [c];
                }
                if (id === activeChatId) setActiveChatId(rest[0].id);
                return rest;
              });
            }}
            compact={isCompactShelf}
          />
        )}

        <main className={styles.main}>
          <div ref={scrollRef} className={styles.transcriptScroll} onScroll={handleScroll}>
            {activeChat.turns.length === 0 ? (
              <div className={styles.emptyState}>
                <h1 className={styles.emptyHeading}>Light Table</h1>
                <p className={styles.emptySub}>
                  Add PDFs, photos, recordings or video. Then ask about them.
                </p>
              </div>
            ) : (
              activeChat.turns.map((turn) => (
                <TranscriptTurn
                  key={turn.id}
                  turn={turn}
                  activeCitKey={
                    openSource ? `${openSource.turnId}:${openSource.citation.id}` : null
                  }
                  onOpenCitation={(tid, cit) => setOpenSource({ turnId: tid, citation: cit })}
                  onRetry={(t) => runQuestion(t.question)}
                  onAddFiles={() => {
                    setShelfOpen(true);
                  }}
                  onSearchAllFiles={(q) => {
                    setSelectedFileIds([]);
                    runQuestion(q, true);
                  }}
                  onFeedback={async (t, useful, citIssue, tag) => {
                    await submitFeedback(t.requestId, useful, citIssue);
                    updateTurns((turns) =>
                      turns.map((x) => (x.id === t.id ? { ...x, feedback: tag } : x))
                    );
                  }}
                  isScoped={selectedFileIds.length > 0}
                  hideNotes={Boolean(openSource)}
                />
              ))
            )}
          </div>

          {showJump && (
            <button
              type="button"
              className={styles.jumpBtn}
              onClick={() =>
                scrollRef.current?.scrollTo({
                  top: scrollRef.current.scrollHeight,
                  behavior: "smooth",
                })
              }
            >
              Jump to latest
            </button>
          )}

          <Composer
            value={composerText}
            onChange={setComposerText}
            onSubmit={() => runQuestion()}
            onStop={() => abortRef.current?.abort()}
            onAttachFiles={handleAddFiles}
            answerMode={answerMode}
            onChangeAnswerMode={setAnswerMode}
            isAnswering={isAnswering}
            selectedCount={selectedFileIds.length}
            onClearSelection={() => setSelectedFileIds([])}
            inputRef={composerRef}
          />
        </main>

        {openSource && (
          <LightTablePanel
            citation={openSource.citation}
            turnId={openSource.turnId}
            hasPrev={activeCitIdx > 0}
            hasNext={activeTurn ? activeCitIdx < activeTurn.citations.length - 1 : false}
            onPrev={() => stepSource(-1)}
            onNext={() => stepSource(1)}
            onClose={() => {
              setOpenSource(null);
              composerRef.current?.focus();
            }}
            onAskAbout={(text) => {
              setComposerText(`About "${text.slice(0, 140)}": `);
              composerRef.current?.focus();
            }}
          />
        )}
      </div>

      {removedToast && (
        <div className={styles.toast} role="status">
          <span>File removed</span>
          <button type="button" className={styles.undoBtn} onClick={removedToast.undo}>
            Undo
          </button>
        </div>
      )}
    </div>
  );
}
