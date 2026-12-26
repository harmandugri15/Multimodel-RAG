import { useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  Check,
  Copy,
  Flag,
  Info,
  Paperclip,
  ThumbsDown,
  ThumbsUp,
} from "@phosphor-icons/react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import MascotAvatar from "./MascotAvatar";

const STARTERS = [
  "Summarize the uploaded document",
  "Compare key metrics or architectures in a table",
  "Show all figures and diagrams with headings",
  "What is the proposed tech stack?",
];

export default function StudioChat({
  turns,
  isAnswering,
  stage,
  selectedCount,
  answerMode,
  onChangeAnswerMode,
  onSend,
  onStop,
  onAttachFiles,
  onSelectCitation,
  activeCitKey,
  onFeedback,
}) {
  const [input, setInput] = useState("");
  const [copiedId, setCopiedId] = useState(null);
  const [openTraceId, setOpenTraceId] = useState(null);
  const [showJumpLatest, setShowJumpLatest] = useState(false);
  const scrollRef = useRef(null);
  const bottomRef = useRef(null);
  const shouldAutoScrollRef = useRef(true);
  const prevTurnCountRef = useRef(turns.length);
  const textareaRef = useRef(null);
  const fileRef = useRef(null);

  function handleScroll() {
    const el = scrollRef.current;
    if (!el) return;
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 90;
    shouldAutoScrollRef.current = nearBottom;
    setShowJumpLatest(!nearBottom);
  }

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const addedTurn = turns.length > prevTurnCountRef.current;
    prevTurnCountRef.current = turns.length;

    if (addedTurn) {
      shouldAutoScrollRef.current = true;
      setShowJumpLatest(false);
      el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
      return;
    }

    if (shouldAutoScrollRef.current) {
      el.scrollTop = el.scrollHeight;
    }
  }, [turns, isAnswering, stage]);

  function submit(raw) {
    const q = (raw ?? input).trim();
    if (!q || isAnswering) return;
    if (!raw) {
      setInput("");
      if (textareaRef.current) textareaRef.current.style.height = "auto";
    }
    onSend(q);
  }

  function handleKeyDown(e) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      submit();
    }
  }

  const composer = (
    <form
      className="composer-card"
      onSubmit={(e) => {
        e.preventDefault();
        if (isAnswering) onStop();
        else submit();
      }}
    >
      <button
        type="button"
        className="icon-btn"
        title="Attach files"
        onClick={() => fileRef.current?.click()}
      >
        <Paperclip size={16} />
      </button>
      <input
        ref={fileRef}
        type="file"
        multiple
        hidden
        accept=".pdf,.docx,.pptx,.png,.jpg,.jpeg,.webp,.mp3,.wav,.m4a,.ogg,.flac,.mp4,.webm,.mov,.mkv"
        onChange={(e) => {
          if (e.target.files?.length) onAttachFiles(Array.from(e.target.files));
          e.target.value = "";
        }}
      />
      <textarea
        ref={textareaRef}
        rows={1}
        className="composer-input"
        value={input}
        onKeyDown={handleKeyDown}
        onChange={(e) => {
          setInput(e.target.value);
          e.target.style.height = "auto";
          e.target.style.height = `${Math.min(e.target.scrollHeight, 110)}px`;
        }}
        placeholder={
          selectedCount > 0
            ? `Chat here (${selectedCount} file${selectedCount > 1 ? "s" : ""} selected)...`
            : "Chat here..."
        }
      />
      <select
        className="composer-select"
        value={answerMode}
        onChange={(e) => onChangeAnswerMode(e.target.value)}
      >
        <option value="detailed">Detailed</option>
        <option value="concise">Concise</option>
        <option value="comparison">Comparison</option>
        <option value="json">JSON</option>
      </select>

      {isAnswering ? (
        <button type="submit" className="send-circle stop">
          Stop
        </button>
      ) : (
        <button
          type="submit"
          className="send-circle"
          disabled={!input.trim()}
          title="Send"
        >
          <ArrowUp size={16} weight="bold" />
        </button>
      )}
    </form>
  );

  if (turns.length === 0) {
    return (
      <div className="hero-wrap">
        <MascotAvatar size={122} />
        <h1 className="hero-title">How can I help you today?</h1>
        <div style={{ width: "100%", maxWidth: 740 }}>{composer}</div>
        <div className="starter-row">
          {STARTERS.map((s) => (
            <button key={s} type="button" className="starter-chip" onClick={() => submit(s)}>
              {s}
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div style={{ position: "relative", display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}>
      <div className="messages-scroll" ref={scrollRef} onScroll={handleScroll}>
        <div className="messages-inner">
          {turns.map((turn) => {
            const isWarn =
              turn.route === "REFUSE" ||
              turn.route === "OUT_OF_SCOPE" ||
              turn.status === "error" ||
              Boolean(turn.abstentionReason);

            const visuals = (turn.citations || []).filter(
              (c) => c.assetUrl && (c.chunkType === "figure" || c.chunkType === "image")
            );

            return (
              <div key={turn.id} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                <div className="msg-user-row">
                  <div className="msg-user-bubble">{turn.question}</div>
                </div>

                <div className="msg-assistant-row">
                  <div className="assistant-badge">
                    <MascotAvatar size={20} mini />
                  </div>
                  <div className="assistant-content">
                    {turn.status === "searching" ? (
                      <div className="stage-pill">
                        <span className="dot-pulse" />
                        <span>Running {stage || "pipeline"}...</span>
                      </div>
                    ) : (
                      <>
                        {turn.route && (
                          <div className="route-meta-row">
                            <div className={`route-tag ${isWarn ? "warn" : ""}`}>
                              {turn.abstentionReason
                                ? `${turn.route} · INSUFFICIENT EVIDENCE`
                                : turn.route}
                            </div>
                            {turn.confidence != null && (
                              <span
                                className={`confidence-pill ${
                                  turn.confidence >= 75
                                    ? "high"
                                    : turn.confidence >= 45
                                    ? "mid"
                                    : "low"
                                }`}
                                title="Confidence derived from retrieval rerank scores & verification"
                              >
                                {turn.confidence}% confidence
                              </span>
                            )}
                          </div>
                        )}

                        <div className="prose">
                          <ReactMarkdown remarkPlugins={[remarkGfm]}>
                            {turn.answer || turn.error || ""}
                          </ReactMarkdown>
                          {turn.status === "streaming" && <span className="typing-cursor" />}
                        </div>

                        {visuals.length > 0 && !turn.abstentionReason && (
                          <div className="visuals-grid">
                            {visuals.map((vc) => (
                              <div
                                key={vc.id}
                                className="visual-card"
                                onClick={() => onSelectCitation(turn.id, vc)}
                              >
                                <img src={vc.assetUrl} alt={vc.name} />
                                <div className="visual-caption">
                                  [{vc.id}] {vc.name} · p.{vc.page}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}

                        {turn.citations?.length > 0 && (
                          <div className="citations-row">
                            <span className="sources-label">Sources</span>
                            {turn.citations.map((c) => {
                              const active = activeCitKey === `${turn.id}:${c.id}`;
                              return (
                                <button
                                  key={c.id}
                                  type="button"
                                  className={`cit-circle ${active ? "active" : ""}`}
                                  title={`${c.name} · p.${c.page} (${c.chunkType})`}
                                  onClick={() => onSelectCitation(turn.id, c)}
                                >
                                  {c.id}
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {turn.answer && (
                          <div className="msg-actions">
                            <button
                              type="button"
                              className="icon-btn"
                              title="Copy"
                              onClick={() => {
                                navigator.clipboard.writeText(turn.answer);
                                setCopiedId(turn.id);
                                setTimeout(() => setCopiedId(null), 1500);
                              }}
                            >
                              {copiedId === turn.id ? <Check size={14} /> : <Copy size={14} />}
                            </button>

                            {turn.requestId && (
                              <>
                                <button
                                  type="button"
                                  className="icon-btn"
                                  title="Helpful"
                                  onClick={() => onFeedback(turn, true, false)}
                                >
                                  <ThumbsUp size={14} />
                                </button>
                                <button
                                  type="button"
                                  className="icon-btn"
                                  title="Not helpful"
                                  onClick={() => onFeedback(turn, false, false)}
                                >
                                  <ThumbsDown size={14} />
                                </button>
                                <button
                                  type="button"
                                  className="icon-btn"
                                  title="Flag citation"
                                  onClick={() => onFeedback(turn, false, true)}
                                >
                                  <Flag size={14} />
                                </button>
                              </>
                            )}

                            {turn.trace && (
                              <button
                                type="button"
                                className="icon-btn"
                                title="Pipeline details"
                                onClick={() =>
                                  setOpenTraceId((id) => (id === turn.id ? null : turn.id))
                                }
                              >
                                <Info size={14} />
                              </button>
                            )}
                          </div>
                        )}

                        {openTraceId === turn.id && turn.trace && (
                          <div className="trace-mini">
                            <span>Route: {turn.trace.route}</span>
                            <span>Grade: {turn.trace.retrieval_grade || "N/A"}</span>
                            <span>Retries: {turn.trace.retry_count}</span>
                            <span>Latency: {turn.trace.latency_ms} ms</span>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
          <div ref={bottomRef} />
        </div>
      </div>

      <div className="composer-wrap">
        {showJumpLatest && (
          <div style={{ display: "flex", justifyContent: "center", marginBottom: 8 }}>
            <button
              type="button"
              className="jump-latest-btn"
              onClick={() => {
                const el = scrollRef.current;
                if (!el) return;
                shouldAutoScrollRef.current = true;
                setShowJumpLatest(false);
                el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
              }}
            >
              Jump to latest
            </button>
          </div>
        )}
        {composer}
      </div>
    </div>
  );
}
