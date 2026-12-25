import { FileText, FilmStrip, Image as ImageIcon, Waveform } from "@phosphor-icons/react";
import { motion } from "motion/react";
import styles from "./MarginNote.module.css";

function formatLocation(cit) {
  if (cit.kind === "audio" || cit.kind === "video") {
    if (typeof cit.start === "number") {
      const m = Math.floor(cit.start / 60);
      const s = String(Math.floor(cit.start % 60)).padStart(2, "0");
      return `${m}:${s}`;
    }
    return "Full recording";
  }
  return cit.page ? `p. ${cit.page}` : "Whole file";
}

export default function MarginNote({
  citation,
  turnId,
  highlighted = false,
  active = false,
  onHover,
  onOpen,
}) {
  return (
    <button
      type="button"
      className={`${styles.note} ${highlighted ? styles.highlighted : ""} ${active ? styles.active : ""}`}
      onMouseEnter={() => onHover(citation.id)}
      onMouseLeave={() => onHover(null)}
      onFocus={() => onHover(citation.id)}
      onBlur={() => onHover(null)}
      onClick={() => onOpen(citation)}
      aria-label={`Source ${citation.id}, ${citation.name} at ${formatLocation(citation)}`}
    >
      <motion.span
        layoutId={`source-${turnId}-${citation.id}`}
        className={`${styles.thumb} ${citation.kind === "image" ? styles.image : ""}`}
      >
        {citation.assetUrl ? (
          <img src={citation.assetUrl} alt={citation.name} />
        ) : citation.kind === "image" ? (
          <ImageIcon size={15} />
        ) : citation.kind === "audio" ? (
          <Waveform size={15} />
        ) : citation.kind === "video" ? (
          <FilmStrip size={15} />
        ) : (
          <FileText size={15} />
        )}
      </motion.span>
      <span className={styles.meta}>
        <span className={styles.topLine}>
          <span className={styles.num}>{citation.id}</span>
          <span className={styles.name} title={citation.name}>
            {citation.name}
          </span>
        </span>
        <span className={styles.loc}>{formatLocation(citation)}</span>
      </span>
    </button>
  );
}
