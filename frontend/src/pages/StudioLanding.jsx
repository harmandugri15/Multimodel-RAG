import { Link } from "react-router-dom";
import {
  ArrowRight,
  Compass,
  FileText,
  Brain,
  ShieldCheck,
} from "@phosphor-icons/react";
import MascotAvatar from "../components/MascotAvatar";
import DotGrid from "../components/DotGrid";
import BlurText from "../components/BlurText";
import { LogoLoop } from "../components/LogoLoop";
import SpotlightCard from "../components/SpotlightCard";
import "../styles/landing.css";

const STACK_LOGOS = [
  { node: <span className="stack-pill">FastAPI</span>, title: "FastAPI" },
  { node: <span className="stack-pill">LangGraph</span>, title: "LangGraph" },
  { node: <span className="stack-pill">Docling</span>, title: "Docling" },
  { node: <span className="stack-pill">Qdrant</span>, title: "Qdrant" },
  { node: <span className="stack-pill">BGE-M3</span>, title: "BGE-M3" },
  { node: <span className="stack-pill">BGE-Reranker-Large</span>, title: "BGE-Reranker-Large" },
  { node: <span className="stack-pill">Ollama</span>, title: "Ollama" },
  { node: <span className="stack-pill">SQLite</span>, title: "SQLite" },
];

const FEATURES = [
  {
    icon: Compass,
    title: "3-Layer Query Routing",
    body: "Greetings and meta-questions skip vector search. Knowledge queries are rewritten from 3 angles before hybrid retrieval.",
    tag: "DIRECT · RETRIEVE · CLARIFY",
  },
  {
    icon: FileText,
    title: "Docling Multimodal Parsing",
    body: "Extracts full Markdown tables, merges multi-page tables, and indexes figure images with exact page provenance.",
    tag: "PDF · DOCX · PPTX · IMG",
  },
  {
    icon: Brain,
    title: "Scoped Knowledge Brain",
    body: "Connect only the files you want questioned. Disconnected documents are strictly isolated and never leaked into answers.",
    tag: "Per-file isolation",
  },
  {
    icon: ShieldCheck,
    title: "Verifiable Citations",
    body: "Every claim links to numbered source circles with page previews. When evidence is missing, the model abstains.",
    tag: "Zero-guesswork check",
  },
];

const WORKFLOW_STEPS = [
  {
    step: "01",
    title: "Connect & Parse",
    body: "Drop PDFs, Word docs, slides, or images into the Knowledge Brain. Docling chunks headings, tables, and visual figures locally.",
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
    body: "Ollama streams tokens directly to your workspace while numbered citations let you inspect the exact source page or table.",
    img: "/images/study.jpg",
    alt: "Open notebook with pen beside a green plant on a sunlit desk",
  },
];

export default function StudioLanding() {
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
          <a href="#workflow">Workflow</a>
          <a href="#architecture">Architecture</a>
        </div>
        <Link to="/app" className="landing-cta">
          <span>Open workspace</span>
          <ArrowRight size={15} />
        </Link>
      </nav>

      {/* Hero Section: DotGrid background + BlurText H1 + static subheadline/CTAs + preview */}
      <section className="landing-hero">
        <div className="hero-dotgrid-layer" aria-hidden="true">
          <DotGrid
            dotSize={4}
            gap={22}
            baseColor="#c4bfb2"
            activeColor="#0F766E"
            proximity={130}
            strength={0.45}
            opacity={0.48}
            fade={0.35}
            shockStrength={2.5}
          />
        </div>

        <div className="hero-inner">
          <div className="hero-copy">
            <span className="eyebrow">Local-first document intelligence</span>
            <h1 className="hero-h1">
              <BlurText
                text="Ask your files. Check every line it quotes."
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
              Qdrant, BGE-M3, and Ollama. General questions skip search; document questions pull
              exact text, tables, and figures with verifiable citations.
            </p>
            <div className="hero-actions">
              <Link to="/app" className="landing-cta">
                <span>Start a new chat</span>
                <ArrowRight size={15} />
              </Link>
              <a href="#workflow" className="landing-cta ghost">
                <span>How it works</span>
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

      {/* Features Grid (4 SpotlightCards) */}
      <section id="features" className="landing-band band-sand">
        <div className="band-container">
          <div className="band-header">
            <span className="eyebrow">Core capabilities</span>
            <h2 className="section-h2">Built for precision, not generic chat.</h2>
          </div>

          <div className="features-grid">
            {FEATURES.map((feat) => {
              const Icon = feat.icon;
              return (
                <SpotlightCard
                  key={feat.title}
                  theme="light"
                  spotlightColor="#0F766E"
                  intensity={0.14}
                  spotlightSize={240}
                  className="feature-spotlight-card"
                >
                  <div className="feature-icon-wrap">
                    <Icon size={20} weight="duotone" />
                  </div>
                  <h3 className="feature-title">{feat.title}</h3>
                  <p className="feature-body">{feat.body}</p>
                  <span className="feature-tag">{feat.tag}</span>
                </SpotlightCard>
              );
            })}
          </div>
        </div>
      </section>

      {/* How It Works / 3-Step Workflow */}
      <section id="workflow" className="landing-band band-paper">
        <div className="band-container">
          <div className="band-header">
            <span className="eyebrow">Workflow</span>
            <h2 className="section-h2">Three steps from raw file to cited answer.</h2>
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
              Every answer traces back to an indexed page, table, or figure.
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
              <strong>Local</strong>
              <span>Qdrant disk + Ollama inference</span>
            </div>
          </div>
        </div>
      </section>

      {/* Final CTA & Minimal Footer */}
      <section className="closing-band">
        <div className="band-container closing-inner">
          <h2 className="section-h2" style={{ maxWidth: "20ch", margin: 0 }}>
            Ready to run on your own PDFs, slides, and docs.
          </h2>
          <Link to="/app" className="landing-cta">
            <span>Open chat workspace</span>
            <ArrowRight size={15} />
          </Link>
        </div>
      </section>

      <footer className="landing-footer">
        <span>Multimodal RAG · Local FastAPI + LangGraph + Qdrant + Ollama</span>
        <span>Built for verifiable document Q&amp;A</span>
      </footer>
    </div>
  );
}
