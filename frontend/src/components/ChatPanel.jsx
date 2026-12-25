import { useEffect, useRef, useState } from "react";
import { ArrowUp, Check, Copy, FileSpreadsheet, Flag, Image, Layers, Sparkles, ThumbsDown, ThumbsUp } from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { streamChat, submitFeedback } from "../api/client";
import KnowledgeBag from "./KnowledgeBag";
import MascotAvatar from "./MascotAvatar";

const STARTER_PROMPTS = [
  { label: "Summarize document", prompt: "Summarize the uploaded document", icon: Sparkles },
  { label: "Compare in a table", prompt: "Compare key metrics or architectures in a table", icon: FileSpreadsheet },
  { label: "Explain figures & charts", prompt: "What figures or diagrams are in this document?", icon: Image },
  { label: "Proposed tech stack", prompt: "What is the proposed tech stack?", icon: Layers },
];

export default function ChatPanel({
  messages,
  onUpdateMessages,
  documents,
  selectedDocIds,
  onToggleDoc,
  onRefreshDocs,
  onSelectCitation,
  onUpdateTrace,
}) {
  const [input, setInput] = useState("");
  const [answerMode, setAnswerMode] = useState("detailed");
  const [loading, setLoading] = useState(false);
  const [stage, setStage] = useState("");
  const [copiedIdx, setCopiedIdx] = useState(null);
  const bottomRef = useRef(null);
  const textareaRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading, stage]);

  async function sendQuery(rawText) {
    const query = (rawText ?? input).trim();
    if (!query || loading) return;

    const history = messages.map((m) => ({ role: m.role, content: m.content }));
    const nextWithUser = [...messages, { role: "user", content: query }];
    onUpdateMessages(nextWithUser, query);
    setInput("");
    if (textareaRef.current) textareaRef.current.style.height = "auto";
    setLoading(true);
    setStage("input_guard");

    try {
      const resp = await streamChat(
        {
          query,
          history,
          document_ids: selectedDocIds.length ? selectedDocIds : null,
          answer_mode: answerMode,
        },
        (nodeName) => setStage(nodeName)
      );

      if (resp) {
        onUpdateMessages([
          ...nextWithUser,
          {
            role: "assistant",
            content: resp.answer,
            route: resp.route,
            abstention_reason: resp.abstention_reason,
            citations: resp.citations || [],
            request_id: resp.request_id,
            trace: resp.trace,
            feedbackSent: false,
          },
        ]);
        onUpdateTrace(resp.trace);
        if (resp.citations?.length) {
          onSelectCitation(resp.citations[0], false);
        }
      }
    } catch (err) {
      onUpdateMessages([
        ...nextWithUser,
        {
          role: "assistant",
          content: `Error: ${err.message}`,
          route: "ERROR",
          citations: [],
        },
      ]);
    } finally {
      setLoading(false);
      setStage("");
    }
  }

  async function handleFeedback(idx, useful, citationIssue = false) {
    const msg = messages[idx];
    if (!msg?.request_id) return;
    await submitFeedback(msg.request_id, useful, citationIssue);
    onUpdateMessages(
      messages.map((m, i) => (i === idx ? { ...m, feedbackSent: true } : m))
    );
  }

  function handleCopy(idx, text) {
    navigator.clipboard.writeText(text);
    setCopiedIdx(idx);
    setTimeout(() => setCopiedIdx(null), 1500);
  }

  function handleKeyDown(e) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendQuery();
    }
  }

  const composerBar = (
    <form
      className="composer-pill"
      onSubmit={(e) => {
        e.preventDefault();
        sendQuery();
      }}
    >
      <KnowledgeBag
        documents={documents}
        selectedDocIds={selectedDocIds}
        onToggleSelect={onToggleDoc}
        onRefresh={onRefreshDocs}
        placement="composer"
      />
      <textarea
        ref={textareaRef}
        rows={1}
        className="composer-textarea"
        value={input}
        onKeyDown={handleKeyDown}
        onChange={(e) => {
          setInput(e.target.value);
          e.target.style.height = "auto";
          e.target.style.height = `${Math.min(e.target.scrollHeight, 110)}px`;
        }}
        placeholder={
          selectedDocIds.length
            ? `Chat here (${selectedDocIds.length} doc${selectedDocIds.length > 1 ? "s" : ""} selected)...`
            : "Chat here..."
        }
      />
      <select
        className="mode-select"
        value={answerMode}
        onChange={(e) => setAnswerMode(e.target.value)}
      >
        <option value="detailed">Detailed</option>
        <option value="concise">Concise</option>
        <option value="comparison">Comparison</option>
        <option value="json">JSON</option>
      </select>
      <button
        className="send-btn"
        type="submit"
        disabled={loading || !input.trim()}
        title="Send message"
      >
        <ArrowUp size={17} />
      </button>
    </form>
  );

  if (messages.length === 0) {
    return (
      <div className="welcome-stage">
        <MascotAvatar size={126} />
        <h1 className="welcome-title">How can I help you today?</h1>
        {composerBar}
        <div className="starter-chips-row">
          {STARTER_PROMPTS.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.label}
                type="button"
                className="starter-pill"
                onClick={() => sendQuery(item.prompt)}
              >
                <Icon size={13} color="#4f46e5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}>
      <div className="messages-scroll">
        <div className="messages-inner">
          {messages.map((m, idx) => {
            if (m.role === "user") {
              return (
                <div key={idx} className="msg-row user">
                  <div className="user-bubble">{m.content}</div>
                </div>
              );
            }

            const isWarning =
              m.route === "REFUSE" ||
              m.route === "OUT_OF_SCOPE" ||
              m.route === "ERROR" ||
              Boolean(m.abstention_reason);

            const visualCitations = (m.citations || []).filter(
              (c) => c.asset_url && (c.chunk_type === "figure" || c.chunk_type === "image")
            );

            return (
              <div key={idx} className="msg-row">
                <div className="msg-avatar">
                  <MascotAvatar size={22} mini />
                </div>
                <div className="assistant-card">
                  {m.route && (
                    <div className={`route-badge ${isWarning ? "warn" : ""}`}>
                      {m.abstention_reason ? `${m.route} · INSUFFICIENT EVIDENCE` : m.route}
                    </div>
                  )}

                  <div className="assistant-text">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{m.content || ""}</ReactMarkdown>
                  </div>

                  {visualCitations.length > 0 && !m.abstention_reason && (
                    <div className="inline-visuals">
                      {visualCitations.map((vc) => (
                        <div
                          key={vc.citation_id}
                          className="visual-card"
                          onClick={() => onSelectCitation(vc, true)}
                          title="Click to inspect in Source Preview"
                        >
                          <img src={vc.asset_url} alt={vc.excerpt || vc.filename} />
                          <div className="visual-card-caption">
                            <strong>[{vc.citation_id}]</strong> {vc.filename} · p.{vc.page_number}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {m.citations && m.citations.length > 0 && (
                    <div className="citations-bar">
                      {m.citations.map((c) => (
                        <button
                          key={c.citation_id}
                          type="button"
                          className="cit-chip"
                          onClick={() => onSelectCitation(c, true)}
                        >
                          [{c.citation_id}] {c.filename} · p.{c.page_number} ({c.chunk_type})
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="msg-actions">
                    <button
                      type="button"
                      className="icon-btn"
                      title="Copy answer"
                      onClick={() => handleCopy(idx, m.content)}
                    >
                      {copiedIdx === idx ? <Check size={13} /> : <Copy size={13} />}
                    </button>

                    {m.request_id &&
                      (m.feedbackSent ? (
                        <span style={{ marginLeft: 4 }}>Thanks for the feedback</span>
                      ) : (
                        <>
                          <button
                            type="button"
                            className="icon-btn"
                            title="Helpful"
                            onClick={() => handleFeedback(idx, true, false)}
                          >
                            <ThumbsUp size={13} />
                          </button>
                          <button
                            type="button"
                            className="icon-btn"
                            title="Not helpful"
                            onClick={() => handleFeedback(idx, false, false)}
                          >
                            <ThumbsDown size={13} />
                          </button>
                          <button
                            type="button"
                            className="icon-btn"
                            title="Flag citation issue"
                            onClick={() => handleFeedback(idx, false, true)}
                          >
                            <Flag size={13} />
                          </button>
                        </>
                      ))}
                  </div>
                </div>
              </div>
            );
          })}

          {loading && (
            <div className="msg-row">
              <div className="msg-avatar">
                <MascotAvatar size={22} mini />
              </div>
              <div className="stage-indicator">
                <span className="pulse-dot" />
                <span>
                  Running <strong>{stage}</strong>...
                </span>
              </div>
            </div>
          )}

          <div ref={bottomRef} />
        </div>
      </div>

      <div className="composer-wrap">{composerBar}</div>
    </div>
  );
}
