import { useRef } from "react";
import { Paperclip } from "@phosphor-icons/react";
import styles from "./Composer.module.css";

export default function Composer({
  value,
  onChange,
  onSubmit,
  onStop,
  onAttachFiles,
  answerMode,
  onChangeAnswerMode,
  isAnswering,
  selectedCount,
  onClearSelection,
  inputRef,
}) {
  const fileInputRef = useRef(null);

  function handleKeyDown(e) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (!isAnswering && value.trim()) onSubmit();
    }
  }

  function handlePaste(e) {
    const files = Array.from(e.clipboardData?.files || []);
    if (files.length > 0) {
      e.preventDefault();
      onAttachFiles(files);
    }
  }

  return (
    <div className={styles.wrap}>
      <form
        className={styles.sheet}
        onSubmit={(e) => {
          e.preventDefault();
          if (isAnswering) {
            onStop();
          } else if (value.trim()) {
            onSubmit();
          }
        }}
      >
        <textarea
          ref={inputRef}
          rows={1}
          className={styles.textarea}
          value={value}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          onChange={(e) => {
            onChange(e.target.value);
            e.target.style.height = "auto";
            e.target.style.height = `${Math.min(e.target.scrollHeight, 170)}px`;
          }}
          placeholder="Ask about your files"
          aria-label="Ask about your files"
        />

        <div className={styles.footer}>
          <div className={styles.leftControls}>
            <button
              type="button"
              className={styles.attachBtn}
              onClick={() => fileInputRef.current?.click()}
            >
              <Paperclip size={15} />
              <span>Attach</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              hidden
              accept=".pdf,.docx,.pptx,.png,.jpg,.jpeg,.webp"
              onChange={(e) => {
                if (e.target.files?.length) onAttachFiles(Array.from(e.target.files));
                e.target.value = "";
              }}
            />
            <select
              className={styles.modeSelect}
              value={answerMode}
              onChange={(e) => onChangeAnswerMode(e.target.value)}
              aria-label="Answer format"
            >
              <option value="detailed">Detailed</option>
              <option value="concise">Concise</option>
              <option value="comparison">Comparison</option>
              <option value="json">JSON</option>
            </select>
            <span className={styles.scopeLabel}>
              {selectedCount > 0 ? `${selectedCount} selected` : "All files"}
            </span>
            {selectedCount > 0 && onClearSelection && (
              <button type="button" className={styles.clearScopeBtn} onClick={onClearSelection}>
                Clear
              </button>
            )}
          </div>

          {isAnswering ? (
            <button type="submit" className={`${styles.sendBtn} ${styles.stopBtn}`}>
              Stop
            </button>
          ) : (
            <button type="submit" className={styles.sendBtn} disabled={!value.trim()}>
              Send
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
