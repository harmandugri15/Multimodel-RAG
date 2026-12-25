import { useEffect, useRef, useState } from "react";
import { CaretLeft, CaretRight, MagnifyingGlassMinus, MagnifyingGlassPlus, X } from "@phosphor-icons/react";
import { motion } from "motion/react";
import { Document, Page, pdfjs } from "react-pdf";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import "react-pdf/dist/Page/TextLayer.css";
import "react-pdf/dist/Page/AnnotationLayer.css";
import styles from "./LightTablePanel.module.css";

pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  "pdfjs-dist/build/pdf.worker.min.mjs",
  import.meta.url
).toString();

function highlightQuoteAcrossSpans(container, quote) {
  if (!container || !quote) return false;
  const spans = Array.from(container.querySelectorAll(".react-pdf__Page__textContent span"));
  if (!spans.length) return false;

  // Clear previous marks
  spans.forEach((s) => s.classList.remove("marker-sweep"));

  const clean = (t) => t.replace(/\s+/g, " ").trim().toLowerCase();
  const targetWords = clean(quote).split(" ").filter((w) => w.length > 2).slice(0, 8);
  if (!targetWords.length) return false;

  // Build cumulative text index across spans to match multi-span phrases
  let full = "";
  const ranges = [];
  for (const sp of spans) {
    const start = full.length;
    const txt = clean(sp.textContent || "");
    full += (txt ? txt + " " : "");
    ranges.push({ sp, start, end: full.length });
  }

  const probe = targetWords.slice(0, 5).join(" ");
  let matchIdx = full.indexOf(probe);
  if (matchIdx === -1 && targetWords.length >= 3) {
    matchIdx = full.indexOf(targetWords.slice(0, 3).join(" "));
  }
  if (matchIdx === -1) return false;

  const matchEnd = matchIdx + Math.max(probe.length, 40);
  let matchedAny = false;
  for (const r of ranges) {
    if (r.end > matchIdx && r.start < matchEnd) {
      r.sp.classList.add("marker-sweep");
      matchedAny = true;
    }
  }
  return matchedAny;
}

export default function LightTablePanel({
  citation,
  turnId,
  hasPrev,
  hasNext,
  onPrev,
  onNext,
  onClose,
  onAskAbout,
}) {
  const [zoom, setZoom] = useState(1);
  const [matchFound, setMatchFound] = useState(true);
  const [selectedText, setSelectedText] = useState("");
  const pdfWrapRef = useRef(null);

  useEffect(() => {
    setZoom(1);
    setMatchFound(true);
    setSelectedText("");
  }, [citation?.id, citation?.fileId, citation?.page]);

  function handleSelection() {
    const sel = window.getSelection()?.toString().trim() || "";
    setSelectedText(sel);
  }

  if (!citation) return null;

  const isPdfFile = citation.name.toLowerCase().endsWith(".pdf") && citation.fileUrl;
  const isImage = citation.kind === "image" && (citation.assetUrl || citation.fileUrl);
  const locationLabel = citation.page ? `Page ${citation.page}` : "Whole file";

  return (
    <motion.aside
      className={styles.panel}
      aria-label="Source light table"
      initial={{ opacity: 0, x: 24 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 16 }}
      transition={{ duration: 0.28, ease: [0.2, 0.8, 0.2, 1] }}
    >
      <header className={styles.header}>
        <div className={styles.titleGroup}>
          <span className={styles.fileName} title={citation.name}>
            {citation.name}
          </span>
          <span className={styles.location}>{locationLabel}</span>
        </div>
        <div className={styles.controls}>
          <button
            type="button"
            className={styles.ctrlBtn}
            onClick={onPrev}
            disabled={!hasPrev}
            aria-label="Previous source"
          >
            <CaretLeft size={14} />
            <span>Previous</span>
          </button>
          <button
            type="button"
            className={styles.ctrlBtn}
            onClick={onNext}
            disabled={!hasNext}
            aria-label="Next source"
          >
            <span>Next</span>
            <CaretRight size={14} />
          </button>
          <button
            type="button"
            className={styles.ctrlBtn}
            onClick={onClose}
            aria-label="Close source"
          >
            <X size={15} />
          </button>
        </div>
      </header>

      {!matchFound && isPdfFile && (
        <div className={styles.notice}>
          Exact passage couldn’t be highlighted on this page. Showing the full page.
        </div>
      )}

      {isImage && !citation.box && (
        <div className={styles.notice}>
          Exact region coordinates aren’t available. Showing the full image.
        </div>
      )}

      <div className={styles.body} onMouseUp={handleSelection}>
        {isImage ? (
          <>
            <div className={styles.zoomBar}>
              <button
                type="button"
                className={styles.ctrlBtn}
                onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))}
                aria-label="Zoom out"
              >
                <MagnifyingGlassMinus size={14} />
              </button>
              <button
                type="button"
                className={styles.ctrlBtn}
                onClick={() => setZoom(1)}
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                type="button"
                className={styles.ctrlBtn}
                onClick={() => setZoom((z) => Math.min(2.5, z + 0.25))}
                aria-label="Zoom in"
              >
                <MagnifyingGlassPlus size={14} />
              </button>
            </div>
            <motion.div
              layoutId={`source-${turnId}-${citation.id}`}
              className={styles.imageWrap}
            >
              <img
                src={citation.assetUrl || citation.fileUrl}
                alt={citation.name}
                style={{ transform: `scale(${zoom})` }}
              />
              {citation.box && (
                <div
                  className={styles.cropBox}
                  style={{
                    left: `${citation.box.x * 100}%`,
                    top: `${citation.box.y * 100}%`,
                    width: `${citation.box.w * 100}%`,
                    height: `${citation.box.h * 100}%`,
                  }}
                >
                  <span className={`${styles.corner} ${styles.tl}`} />
                  <span className={`${styles.corner} ${styles.tr}`} />
                  <span className={`${styles.corner} ${styles.bl}`} />
                  <span className={`${styles.corner} ${styles.br}`} />
                </div>
              )}
            </motion.div>
          </>
        ) : isPdfFile ? (
          <motion.div
            ref={pdfWrapRef}
            layoutId={`source-${turnId}-${citation.id}`}
            className={styles.paperSheet}
          >
            <Document
              file={citation.fileUrl}
              loading={<p>Loading page...</p>}
              error={<p className={styles.notice}>Couldn’t render this PDF page.</p>}
            >
              <Page
                pageNumber={citation.page || 1}
                width={540}
                renderAnnotationLayer={false}
                onRenderTextLayerSuccess={() => {
                  const ok = highlightQuoteAcrossSpans(pdfWrapRef.current, citation.quote);
                  setMatchFound(ok);
                }}
              />
            </Document>
          </motion.div>
        ) : (
          <motion.div
            layoutId={`source-${turnId}-${citation.id}`}
            className={styles.paperSheet}
          >
            <div className={styles.quoteBlock}>
              {citation.structuredContent ? (
                <ReactMarkdown remarkPlugins={[remarkGfm]}>
                  {citation.structuredContent}
                </ReactMarkdown>
              ) : (
                <mark className="marker-sweep">{citation.quote}</mark>
              )}
            </div>
          </motion.div>
        )}

        {selectedText && (
          <button
            type="button"
            className={styles.askSelectionBtn}
            onClick={() => {
              onAskAbout(selectedText);
              setSelectedText("");
            }}
          >
            Ask about this
          </button>
        )}
      </div>
    </motion.aside>
  );
}
