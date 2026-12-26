import { useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  ShieldCheck,
  YoutubeLogo,
  MusicNote,
  Table as TableIcon,
  Sun,
  Moon,
} from "@phosphor-icons/react";
import MascotAvatar from "../components/MascotAvatar";
import DotGrid from "../components/DotGrid";
import BlurText from "../components/BlurText";
import { LogoLoop } from "../components/LogoLoop";
import MagicBento from "../components/MagicBento";
import CardSwap, { Card } from "../components/CardSwap";
import { useTheme } from "../lib/theme";
import "../styles/landing.css";

const STACK_LOGOS = [
  { node: <span className="stack-pill">FastAPI</span>, title: "FastAPI" },
  { node: <span className="stack-pill">LangGraph</span>, title: "LangGraph" },
  { node: <span className="stack-pill">Docling</span>, title: "Docling" },
  { node: <span className="stack-pill">Qdrant</span>, title: "Qdrant" },
  { node: <span className="stack-pill">BGE-M3</span>, title: "BGE-M3" },
  { node: <span className="stack-pill">BGE-Reranker-Large</span>, title: "BGE-Reranker-Large" },
  { node: <span className="stack-pill">Ollama</span>, title: "Ollama" },
  { node: <span className="stack-pill">faster-whisper</span>, title: "faster-whisper" },
  { node: <span className="stack-pill">YouTube</span>, title: "YouTube" },
  { node: <span className="stack-pill">SQLite</span>, title: "SQLite" },
];

const BENTO_FEATURES = [
  {
    label: "Retrieval",
    title: "Hybrid RRF + Rerank",
    description: "BGE-M3 dense + sparse fusion scored by BGE-Reranker-Large.",
    visual: "analytics",
  },
  {
    label: "Docling",
    title: "Docs & Multi-Page Tables",
    description: "Extracts full Markdown tables and figure images with page provenance.",
    visual: "dashboard",
  },
  {
    label: "Layer 1 · Query Intelligence",
    title: "3-Layer Query Routing",
    description: "Skips vector search on greetings; rewrites knowledge queries from 3 angles.",
    visual: "automation",
    colSpan: 2,
    rowSpan: 2,
  },
  {
    label: "Layer 2 · Knowledge Brain",
    title: "Scoped Source Tethering",
    description: "Pair only the files, recordings, and YouTube videos you want questioned.",
    visual: "collaboration",
    colSpan: 2,
    rowSpan: 2,
  },
  {
    label: "Whisper + YouTube",
    title: "Audio, Video & YouTube",
    description: "Local faster-whisper & caption transcripts with [MM:SS] timestamps.",
    visual: "integration",
  },
  {
    label: "Layer 3 · Grounded Check",
    title: "Local & Verifiable",
    description: "100% local Ollama + Qdrant; abstains when evidence is missing.",
    visual: "security",
  },
];

const FORMAT_TABS = [
  {
    id: "docs",
    label: "Documents & Tables",
    icon: TableIcon,
    formats: "PDF, DOCX, PPTX, PNG, JPG, WEBP",
    pipeline: "Docling Layout + Multi-page Table Merger",
    sampleQ: "“Give me the full proposed tech stack table.”",
    sampleOut:
      "Streams exact Markdown tables with headers, rows, and clickable [1] page citations.",
  },
  {
    id: "media",
    label: "Audio & Video",
    icon: MusicNote,
    formats: "MP3, WAV, M4A, OGG, FLAC, MP4, WEBM, MOV, MKV",
    pipeline: "PyAV 16kHz PCM + faster-whisper (CPU int8)",
    sampleQ: "“Summarize the architecture decisions from this recording.”",
    sampleOut:
      "Groups speech into [MM:SS - MM:SS] timestamped blocks with inline audio/video playback.",
  },
  {
    id: "youtube",
    label: "YouTube Videos",
    icon: YoutubeLogo,
    formats: "youtube.com/watch?v=..., youtu.be/..., Shorts",
    pipeline: "YouTube Captions API + yt-dlp & Whisper Fallback",
    sampleQ: "“Compare what both connected YouTube videos teach about RAG.”",
    sampleOut:
      "Fetches regional or translatable captions instantly, falling back to local Whisper transcription.",
  },
  {
    id: "verify",
    label: "Grounded Verification",
    icon: ShieldCheck,
    formats: "All indexed sources in Knowledge Brain",
    pipeline: "BGE-M3 Hybrid Search + BGE-Reranker-Large + Abstention",
    sampleQ: "“What is the SLA mentioned in the contract?”",
    sampleOut:
      "Verifies evidence against retrieved chunks and abstains cleanly when the answer isn’t there.",
  },
];

const WORKFLOW_STEPS = [
  {
    step: "01",
    title: "Connect & Parse",
    body: "Drop PDFs, slides, audio, video, or YouTube links into the Knowledge Brain. Docling and faster-whisper index text, tables, and timestamps locally.",
    img: "/images/notebook.jpg",
    alt: "Spiral notebook and pen on a warm wooden desk",
  },
  {
    step: "02",
    title: "Route & Retrieve",
    body: "LangGraph classifies intent, runs BGE-M3 dense + sparse hybrid search in Qdrant, and reranks with BGE-Reranker-Large.",
    img: "/images/shelves.jpg",
    alt: "Archival wooden library shelves in warm natural light",
  },
  {
    step: "03",
    title: "Stream & Verify",
    body: "Ollama streams tokens directly to your workspace while numbered citations let you inspect the exact source page, table, or media player.",
    img: "/images/study.jpg",
    alt: "Open notebook with pen beside a green plant on a sunlit desk",
  },
];

export default function StudioLanding() {
  const [activeIdx, setActiveIdx] = useState(0);
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === "dark";

  return (
    <div className="landing-root">
      {/* Sticky Navbar */}
      <nav className="landing-nav">
        <Link to="/" className="landing-brand">
          <MascotAvatar size={26} mini />
          <span>Multimodal RAG</span>
        </Link>
        <div className="landing-nav-links">
          <a href="#features">Features</a>
          <a href="#formats">Formats</a>
          <a href="#workflow">Workflow</a>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <button
            type="button"
            className="theme-toggle-btn"
            onClick={toggleTheme}
            aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
            title={isDark ? "Switch to light mode" : "Switch to dark mode"}
          >
            {isDark ? <Sun size={16} weight="duotone" /> : <Moon size={16} weight="duotone" />}
            <span>{isDark ? "Light" : "Dark"}</span>
          </button>
          <Link to="/app" className="landing-cta">
            <span>Open workspace</span>
            <ArrowRight size={15} />
          </Link>
        </div>
      </nav>

      {/* Hero Section: DotGrid background + BlurText H1 + static subheadline/CTAs + preview */}
      <section className="landing-hero">
        <div className="hero-dotgrid-layer" aria-hidden="true">
          <DotGrid
            dotSize={4}
            gap={22}
            baseColor={isDark ? "#2a3835" : "#c4bfb2"}
            activeColor={isDark ? "#14B8A6" : "#0F766E"}
            proximity={130}
            strength={0.45}
            opacity={isDark ? 0.55 : 0.45}
            fade={0.35}
            shockStrength={2.5}
          />
        </div>

        <div className="hero-inner">
          <div className="hero-copy">
            <span className="eyebrow">Local-first multimodal intelligence</span>
            <h1 className="hero-h1">
              <BlurText
                text="Ask your files, audio, and videos. Check every line."
                trigger="load"
                animateBy="words"
                direction="top"
                delay={70}
                stepDuration={0.32}
                blur={8}
                distance={24}
              />
            </h1>
            <p className="hero-lead">
              A three-layer retrieval workspace running locally on FastAPI, LangGraph, Docling,
              faster-whisper, Qdrant, BGE-M3, and Ollama. Query PDFs, tables, recordings, and
              YouTube videos with verifiable citations.
            </p>
            <div className="hero-actions">
              <Link to="/app" className="landing-cta">
                <span>Start a new chat</span>
                <ArrowRight size={15} />
              </Link>
              <a href="#formats" className="landing-cta ghost">
                <span>Supported formats</span>
              </a>
            </div>
          </div>

          <figure className="editorial-photo">
            <img
              src="/images/library.jpg"
              alt="Sunlit modern library interior with geometric steel trusses and book stacks"
              loading="eager"
            />
          </figure>
        </div>
      </section>

      {/* Social Proof / Local Stack Strip */}
      <section className="stack-strip" aria-label="Local AI and retrieval stack">
        <div className="stack-strip-inner">
          <span className="stack-strip-label">Runs 100% locally on</span>
          <div className="stack-loop-wrap">
            <LogoLoop
              logos={STACK_LOGOS}
              speed={48}
              gap={36}
              logoHeight={30}
              pauseOnHover
              fadeOut
              ariaLabel="Local technology stack"
            />
          </div>
        </div>
      </section>

      {/* Features Grid (React Bits MagicBento) */}
      <section id="features" className="landing-band band-sand">
        <div className="band-container">
          <div className="band-header">
            <span className="eyebrow">Core capabilities</span>
            <h2 className="section-h2">Built for precision across every medium.</h2>
          </div>

          <MagicBento
            items={BENTO_FEATURES}
            columns={4}
            rowHeight={185}
            gap={14}
            radius={20}
            theme={theme}
            glowColor={isDark ? "#14B8A6" : "#0F766E"}
            textAutoHide={false}
            enableBorderGlow
            enableSpotlight
            enableTilt
            clickEffect
          />
        </div>
      </section>

      {/* Interactive Supported Formats Explorer with React Bits CardSwap */}
      <section id="formats" className="landing-band band-paper">
        <div className="band-container formats-swap-grid">
          <div className="formats-swap-copy">
            <span className="eyebrow">Multimodal ingestion</span>
            <h2 className="section-h2">One Knowledge Brain for docs, audio, and YouTube.</h2>
            <p className="section-p">
              Every medium runs through its own local parser and lands in the same verifiable
              citation index. Drag, click, or cycle the card deck to inspect each pipeline.
            </p>

            <div className="formats-pill-list">
              {FORMAT_TABS.map((tab, idx) => {
                const TabIcon = tab.icon;
                const isActive = idx === activeIdx;
                return (
                  <div
                    key={tab.id}
                    className={`format-status-row ${isActive ? "active" : ""}`}
                  >
                    <TabIcon size={17} weight="duotone" />
                    <span>{tab.label}</span>
                    <small>{tab.formats.split(",")[0]}</small>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="formats-swap-stage">
            <CardSwap
              theme={theme}
              width={440}
              height={285}
              cardDistance={36}
              verticalDistance={40}
              depth={70}
              delay={4200}
              pauseOnHover
              onChange={(idx) => setActiveIdx(idx)}
            >
              {FORMAT_TABS.map((tab) => {
                const TabIcon = tab.icon;
                return (
                  <Card key={tab.id} className="swap-format-card">
                    <div className="swap-card-head">
                      <span className="swap-card-badge">
                        <TabIcon size={16} weight="duotone" />
                        <span>{tab.label}</span>
                      </span>
                      <span className="swap-card-pill">{tab.pipeline.split("+")[0].trim()}</span>
                    </div>
                    <div className="swap-card-formats">{tab.formats}</div>
                    <div className="swap-card-sample">
                      <div className="format-sample-q">{tab.sampleQ}</div>
                      <div className="format-sample-a">{tab.sampleOut}</div>
                    </div>
                  </Card>
                );
              })}
            </CardSwap>
          </div>
        </div>
      </section>

      {/* How It Works / 3-Step Workflow (Dark Obsidian Band) */}
      <section id="workflow" className="landing-band band-dark">
        <div className="band-container">
          <div className="band-header">
            <span className="eyebrow amber">Workflow</span>
            <h2 className="section-h2 light">Three steps from raw source to cited answer.</h2>
          </div>

          <div className="workflow-grid">
            {WORKFLOW_STEPS.map((item) => (
              <article key={item.step} className="workflow-card">
                <figure className="workflow-photo">
                  <img src={item.img} alt={item.alt} loading="lazy" />
                </figure>
                <div className="workflow-meta">
                  <span className="workflow-step-num">{item.step}</span>
                  <h3 className="workflow-title">{item.title}</h3>
                  <p className="workflow-body">{item.body}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Architecture Band (Forest Teal) */}
      <section id="architecture" className="landing-band band-teal">
        <div className="band-container arch-split">
          <div>
            <span className="eyebrow light">Architecture</span>
            <h2 className="section-h2 light">
              Every answer traces back to an indexed page, table, or timestamp.
            </h2>
            <p className="section-p light">
              Parent-child hierarchical chunking keeps section context intact while dense + sparse
              BGE-M3 vectors and cross-encoder reranking surface the exact evidence your query needs.
            </p>
          </div>
          <div className="arch-stats">
            <div className="arch-stat">
              <strong>3-Layer</strong>
              <span>Guard, Route &amp; Verify pipeline</span>
            </div>
            <div className="arch-stat">
              <strong>Hybrid</strong>
              <span>Dense + Sparse RRF + Reranker</span>
            </div>
            <div className="arch-stat">
              <strong>Multimodal</strong>
              <span>Docs, Tables, Audio, Video &amp; YouTube</span>
            </div>
          </div>
        </div>
      </section>

      {/* Final CTA & Minimal Footer */}
      <section className="closing-band">
        <div className="band-container closing-inner">
          <h2 className="section-h2" style={{ maxWidth: "22ch", margin: 0 }}>
            Ready to run on your own PDFs, recordings, and YouTube videos.
          </h2>
          <Link to="/app" className="landing-cta">
            <span>Open chat workspace</span>
            <ArrowRight size={15} />
          </Link>
        </div>
      </section>

      <footer className="landing-footer">
        <span>Multimodal RAG · Local FastAPI + LangGraph + Docling + Whisper + Qdrant + Ollama</span>
        <span>Built for verifiable multimodal Q&amp;A</span>
      </footer>
    </div>
  );
}
