import { memo, useMemo, useState } from "react";
import { Check, Copy, Flag, Info, ThumbsDown, ThumbsUp } from "@phosphor-icons/react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { remarkCitations } from "../lib/remarkCitations";
import MarginNote from "./MarginNote";
import styles from "./TranscriptTurn.module.css";

const MemoMarkdown = memo(function MemoMarkdown({
  content,
  citations,
  hoveredCitId,
  activeCitId,
  onHoverCit,
  onOpenCit,
}) {
  const knownIds = useMemo(() => new Set((citations || []).map((c) => c.id)), [citations]);
  const citById = useMemo(() => new Map((citations || []).map((c) => [c.id, c])), [citations]);

  const plugins = useMemo(() => [remarkGfm, () => remarkCitations(knownIds)], [knownIds]);

  const components = useMemo(
    () => ({
      "citation-tab": ({ "data-cit-id": rawId }) => {
        const id = Number(rawId);
        const cit = citById.get(id);
        if (!cit) return null;
        const loc = cit.page ? `page ${cit.page}` : "source";
        const isHigh = hoveredCitId === id;
        const isAct = activeCitId === id;
        return (
          <button
            type="button"
            className={`${styles.citTab} ${isHigh ? styles.highlighted : ""} ${isAct ? styles.active : ""}`}
            aria-label={`Source ${cit.id}, ${cit.name} at ${loc}`}
            onMouseEnter={() => onHoverCit(id)}
            onMouseLeave={() => onHoverCit(null)}
            onFocus={() => onHoverCit(id)}
            onBlur={() => onHoverCit(null)}
            onClick={() => onOpenCit(cit)}
          >
            {id}
          </button>
        );
      },
    }),
    [citById, hoveredCitId, activeCitId, onHoverCit, onOpenCit]
  );

  return (
    <ReactMarkdown remarkPlugins={plugins} components={components}>
      {content}
    </ReactMarkdown>
  );
});

export default function TranscriptTurn({
  turn,
  activeCitKey,
  onOpenCitation,
  onRetry,
  onAddFiles,
  onSearchAllFiles,
  onFeedback,
  isScoped,
  hideNotes = false,
}) {
  const [hoveredCitId, setHoveredCitId] = useState(null);
  const [copied, setCopied] = useState(false);
  const [showTrace, setShowTrace] = useState(false);

  const isLongQuestion = (turn.question || "").length > 200;
  const citations = turn.citations || [];
  const activeCitId =
    activeCitKey && activeCitKey.startsWith(`${turn.id}:`)
      ? Number(activeCitKey.split(":")[1])
      : null;

  function handleCopy() {
    if (!turn.answer) return;
    navigator.clipboard.writeText(turn.answer);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <article className={styles.turn}>
      <h2 className={`${styles.question} ${isLongQuestion ? styles.long : ""}`}>
        {turn.question}
      </h2>

      <div className={`${styles.row} ${hideNotes || citations.length === 0 ? styles.noNotes : ""}`}>
        <div className={styles.prose}>
          {turn.status === "searching" && (
            <p className={styles.statusText} aria-live="polite">
              {turn.statusText || "Searching files"}
            </p>
          )}

          {turn.status === "error" && (
            <div className={styles.errorBox} role="alert">
              <span>{turn.error || "The answer stopped partway."}</span>
              <button type="button" className={styles.secondaryBtn} onClick={() => onRetry(turn)}>
                Try again
              </button>
            </div>
          )}

          {turn.status === "nothing_found" && (
            <div>
              <p>None of your files answers this.</p>
              <div className={styles.nothingActions}>
                <button type="button" className={styles.secondaryBtn} onClick={onAddFiles}>
                  Add files
                </button>
                {isScoped && (
                  <button
                    type="button"
                    className={styles.secondaryBtn}
                    onClick={() => onSearchAllFiles(turn.question)}
                  >
                    Search all files
                  </button>
                )}
              </div>
            </div>
          )}

          {turn.answer && (
            <>
              <MemoMarkdown
                content={turn.answer}
                citations={citations}
                hoveredCitId={hoveredCitId}
                activeCitId={activeCitId}
                onHoverCit={setHoveredCitId}
                onOpenCit={(cit) => onOpenCitation(turn.id, cit)}
              />

              <div className={styles.turnActions}>
                <button type="button" className={styles.actionBtn} onClick={handleCopy}>
                  {copied ? <Check size={14} /> : <Copy size={14} />}
                  <span>{copied ? "Copied" : "Copy"}</span>
                </button>

                {turn.requestId && onFeedback && (
                  <>
                    <button
                      type="button"
                      className={`${styles.actionBtn} ${turn.feedback === "up" ? styles.active : ""}`}
                      aria-label="Helpful"
                      onClick={() => onFeedback(turn, true, false, "up")}
                    >
                      <ThumbsUp size={14} />
                    </button>
                    <button
                      type="button"
                      className={`${styles.actionBtn} ${turn.feedback === "down" ? styles.active : ""}`}
                      aria-label="Not helpful"
                      onClick={() => onFeedback(turn, false, false, "down")}
                    >
                      <ThumbsDown size={14} />
                    </button>
                    <button
                      type="button"
                      className={`${styles.actionBtn} ${turn.feedback === "flag" ? styles.active : ""}`}
                      aria-label="Flag citation"
                      onClick={() => onFeedback(turn, false, true, "flag")}
                    >
                      <Flag size={14} />
                    </button>
                  </>
                )}

                {turn.trace && (
                  <button
                    type="button"
                    className={`${styles.actionBtn} ${showTrace ? styles.active : ""}`}
                    onClick={() => setShowTrace((v) => !v)}
                  >
                    <Info size={14} />
                    <span>Details</span>
                  </button>
                )}
              </div>

              {showTrace && turn.trace && (
                <div className={styles.traceBox}>
                  <div>Route: {turn.trace.route}</div>
                  <div>Grade: {turn.trace.retrieval_grade || "N/A"}</div>
                  <div>Retries: {turn.trace.retry_count}</div>
                  <div>Latency: {turn.trace.latency_ms} ms</div>
                </div>
              )}
            </>
          )}
        </div>

        {!hideNotes && citations.length > 0 && (
          <div className={styles.notesCol} aria-label="Margin notes">
            {citations.map((cit) => (
              <MarginNote
                key={cit.id}
                citation={cit}
                turnId={turn.id}
                highlighted={hoveredCitId === cit.id}
                active={activeCitId === cit.id}
                onHover={setHoveredCitId}
                onOpen={(c) => onOpenCitation(turn.id, c)}
              />
            ))}
          </div>
        )}
      </div>
    </article>
  );
}
