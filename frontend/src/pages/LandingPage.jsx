import { useState } from "react";
import { Link } from "react-router-dom";
import { Moon, Sun } from "@phosphor-icons/react";
import LightTablePanel from "../components/LightTablePanel";
import TranscriptTurn from "../components/TranscriptTurn";
import styles from "./LandingPage.module.css";

const SAMPLE_TURN = {
  id: "demo-1",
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
        "**Section 2 — Budget Allocation (p. 4)**\n\nThe second draft moves the Q4 budget allocation ahead of the implementation timeline so reviewers see cost limits first.",
    },
    {
      id: 2,
      fileId: "sample-img",
      kind: "image",
      name: "site-plan.png",
      quote: "Updated east-wing layout diagram with appendix removed.",
      page: 1,
      assetUrl:
        "data:image/svg+xml;utf8," +
        encodeURIComponent(
          '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="360" viewBox="0 0 480 360"><rect width="480" height="360" fill="#ffffff"/><rect x="40" y="40" width="400" height="280" fill="none" stroke="#D3D8DE" stroke-width="2"/><rect x="68" y="90" width="268" height="122" fill="#ECEFF1" stroke="#182241" stroke-width="1.5"/><text x="84" y="154" font-family="sans-serif" font-size="16" fill="#182241">East Wing Floor Plan</text></svg>'
        ),
      box: { x: 0.14, y: 0.25, w: 0.56, h: 0.34 },
    },
  ],
};

const WAVE_BARS = [18, 32, 46, 28, 60, 48, 26, 72, 66, 54, 40, 24, 52, 36, 20, 44, 62, 30, 22, 34];

export default function LandingPage({ theme, onToggleTheme }) {
  const [openCit, setOpenCit] = useState(null);

  return (
    <div className={styles.page}>
      <header className={styles.topbar}>
        <Link to="/" className={styles.brand}>
          Light Table
        </Link>
        <div className={styles.navActions}>
          <button
            type="button"
            className={styles.secondaryBtn}
            onClick={onToggleTheme}
            aria-label="Toggle color theme"
          >
            {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
          </button>
          <Link to="/app" className={styles.primaryBtn}>
            Open workspace
          </Link>
        </div>
      </header>

      <section className={styles.hero}>
        <h1 className={styles.headline}>Every answer shows you where it came from.</h1>

        <div className={styles.ctaRow}>
          <Link to="/app?sample=1" className={styles.primaryBtn}>
            Try it with sample files
          </Link>
          <Link to="/app" className={styles.secondaryBtn}>
            Use your own files
          </Link>
        </div>

        <div className={styles.demoBox}>
          <div className={styles.demoTranscript}>
            <TranscriptTurn
              turn={SAMPLE_TURN}
              activeCitKey={openCit ? `${SAMPLE_TURN.id}:${openCit.id}` : null}
              onOpenCitation={(_tid, cit) => setOpenCit(cit)}
              onRetry={() => {}}
              onAddFiles={() => {}}
              onSearchAllFiles={() => {}}
              isScoped={false}
            />
          </div>
          {openCit && (
            <LightTablePanel
              citation={openCit}
              turnId={SAMPLE_TURN.id}
              hasPrev={openCit.id > 1}
              hasNext={openCit.id < SAMPLE_TURN.citations.length}
              onPrev={() => setOpenCit(SAMPLE_TURN.citations[0])}
              onNext={() => setOpenCit(SAMPLE_TURN.citations[1])}
              onClose={() => setOpenCit(null)}
              onAskAbout={() => {}}
            />
          )}
        </div>
      </section>

      <section className={styles.sections}>
        <div className={styles.modalityRow}>
          <div className={styles.modalityCopy}>
            <h2 className={styles.modalityTitle}>PDF pages</h2>
            <p className={styles.modalityText}>
              The quoted passage is highlighted directly on the real page, matched across text
              items rather than guessing a single line.
            </p>
          </div>
          <div className={styles.shapePage} aria-hidden="true">
            <div style={{ height: 10, width: "65%", background: "var(--color-rule)" }} />
            <div style={{ height: 8, width: "90%", background: "var(--color-rule)" }} />
            <div className="marker-sweep" style={{ height: 14, width: "84%" }} />
            <div style={{ height: 8, width: "78%", background: "var(--color-rule)" }} />
          </div>
        </div>

        <div className={`${styles.modalityRow} ${styles.reverse}`}>
          <div className={styles.modalityCopy}>
            <h2 className={styles.modalityTitle}>Photos and diagrams</h2>
            <p className={styles.modalityText}>
              Four yellow crop-mark corners with an ink edge frame the cited region on any chart,
              scan, or diagram.
            </p>
          </div>
          <div className={styles.shapePhoto} aria-hidden="true">
            <div
              style={{
                position: "absolute",
                left: "18%",
                top: "24%",
                width: "48%",
                height: "46%",
                border: "2px solid var(--color-marker)",
                outline: "1px solid var(--color-primary)",
              }}
            />
          </div>
        </div>

        <div className={styles.modalityRow}>
          <div className={styles.modalityCopy}>
            <h2 className={styles.modalityTitle}>Audio recordings</h2>
            <p className={styles.modalityText}>
              The cited span of the waveform fills yellow alongside its transcript lines so you can
              jump straight to the moment.
            </p>
          </div>
          <div className={styles.shapeWave} aria-hidden="true">
            {WAVE_BARS.map((h, i) => (
              <span
                key={i}
                className={`${styles.bar} ${i >= 7 && i <= 11 ? styles.marked : ""}`}
                style={{ height: `${h}%` }}
              />
            ))}
          </div>
        </div>

        <div className={`${styles.modalityRow} ${styles.reverse}`}>
          <div className={styles.modalityCopy}>
            <h2 className={styles.modalityTitle}>Video</h2>
            <p className={styles.modalityText}>
              The player seeks to the cited timestamp and marks the span on the timeline beneath
              the frame.
            </p>
          </div>
          <div className={styles.shapeVideo} aria-hidden="true">
            <div className={styles.timeline}>
              <div className={styles.timelineSpan} />
            </div>
          </div>
        </div>
      </section>

      <footer className={styles.footer}>
        <span>Light Table · Alpha</span>
        <a href="https://github.com" target="_blank" rel="noreferrer">
          GitHub
        </a>
      </footer>
    </div>
  );
}
