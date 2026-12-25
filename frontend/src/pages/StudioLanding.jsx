import { Link } from "react-router-dom";
import { ArrowRight } from "@phosphor-icons/react";
import { motion } from "motion/react";
import MascotAvatar from "../components/MascotAvatar";
import "../styles/landing.css";

export default function StudioLanding() {
  return (
    <div className="landing-root">
      <nav className="landing-nav">
        <Link to="/" className="landing-brand">
          <MascotAvatar size={26} mini />
          <span>Multimodal RAG</span>
        </Link>
        <div style={{ display: "flex", gap: 10 }}>
          <Link to="/app" className="landing-cta">
            <span>Open workspace</span>
            <ArrowRight size={15} />
          </Link>
        </div>
      </nav>

      {/* Section 1: Asymmetric Hero */}
      <section className="landing-section">
        <div className="hero-grid">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
          >
            <span className="eyebrow">Local-first document intelligence</span>
            <h1 className="hero-h1">Ask your files. Check every line it quotes.</h1>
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
              <a href="#architecture" className="landing-cta ghost">
                <span>How it routes</span>
              </a>
            </div>
          </motion.div>

          <motion.figure
            className="editorial-photo"
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.5, delay: 0.1 }}
          >
            <img
              src="/images/library.jpg"
              alt="Sunlit modern library interior with geometric steel trusses and book stacks"
              loading="eager"
            />
          </motion.figure>
        </div>
      </section>

      {/* Section 2: 3-Layer Routing Architecture */}
      <section id="architecture" className="landing-section">
        <div className="split-grid">
          <motion.div
            className="split-copy"
            initial={{ opacity: 0, x: -20 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ duration: 0.4 }}
          >
            <span className="eyebrow">Layer 1 — Query Intelligence</span>
            <h2 className="section-h2">Not every message needs a vector search.</h2>
            <p className="section-p">
              Greetings, follow-ups about the conversation, and prompt-injection attempts are caught
              before touching your index. Only knowledge questions trigger query rewriting and
              hybrid search.
            </p>
            <div className="layer-list">
              <div className="layer-card">
                <strong>Deterministic + LLM Guard</strong>
                <span>Blocks injection</span>
              </div>
              <div className="layer-card">
                <strong>3-Angle Query Optimizer</strong>
                <span>Synonyms + headings</span>
              </div>
              <div className="layer-card">
                <strong>Bounded Retry Loop</strong>
                <span>Max 1–2 retries, then abstains</span>
              </div>
            </div>
          </motion.div>

          <motion.figure
            className="editorial-photo"
            initial={{ opacity: 0, x: 20 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ duration: 0.45 }}
          >
            <img
              src="/images/notebook.jpg"
              alt="Spiral notebook and black pen resting on a warm wooden desk"
              loading="lazy"
            />
          </motion.figure>
        </div>
      </section>

      {/* Section 3: Interactive Knowledge Brain Scatter Demo */}
      <section className="landing-section">
        <div className="split-grid flip">
          <motion.div
            className="split-copy"
            initial={{ opacity: 0, x: 20 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ duration: 0.4 }}
          >
            <span className="eyebrow">Layer 2 — Scoped Knowledge Brain</span>
            <h2 className="section-h2">Connect only the files you want questioned.</h2>
            <p className="section-p">
              Hover the Brain in the sidebar to scatter your uploaded files. Click any document
              bubble to tether it to the current session, or ask across your entire local library.
            </p>
            <p className="section-p">
              Docling merges multi-page tables, preserves headings, and extracts figure images so
              charts and diagrams appear inline with your answer.
            </p>
          </motion.div>

          <motion.figure
            className="editorial-photo"
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ duration: 0.45 }}
          >
            <img
              src="/images/shelves.jpg"
              alt="Rows of wooden archival bookshelves in warm library lighting"
              loading="lazy"
            />
          </motion.figure>
        </div>
      </section>

      {/* Section 4: Grounded Verification & Compact Citations */}
      <section className="landing-section">
        <div className="split-grid">
          <motion.div
            className="split-copy"
            initial={{ opacity: 0, x: -20 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ duration: 0.4 }}
          >
            <span className="eyebrow">Layer 3 — Grounded Generation</span>
            <h2 className="section-h2">When the files don’t have it, it says so.</h2>
            <p className="section-p">
              Every retrieved claim links to numbered source circles. If the retrieved evidence
              doesn’t cover the question after bounded retries, the system abstains instead of
              inventing an answer.
            </p>
          </motion.div>

          <motion.figure
            className="editorial-photo"
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ duration: 0.45 }}
          >
            <img
              src="/images/study.jpg"
              alt="Open notebook with pen beside a potted green plant on a sunlit desk"
              loading="lazy"
            />
          </motion.figure>
        </div>
      </section>

      {/* Section 5: Left-aligned Closing CTA */}
      <section className="closing-band">
        <h2 className="section-h2" style={{ maxWidth: "18ch" }}>
          Ready to run on your own PDFs, slides, and docs.
        </h2>
        <Link to="/app" className="landing-cta">
          <span>Open chat workspace</span>
          <ArrowRight size={15} />
        </Link>
      </section>

      <footer className="landing-footer">
        <span>Multimodal RAG · Local FastAPI + LangGraph + Qdrant + Ollama</span>
        <span>Built for verifiable document Q&A</span>
      </footer>
    </div>
  );
}
