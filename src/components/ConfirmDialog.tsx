"use client";

import { useCallback, useEffect, useRef, useState, type ReactElement } from "react";
import { createPortal } from "react-dom";
import { IBM_Plex_Sans } from "next/font/google";
import styles from "./ConfirmDialog.module.css";

const plex = IBM_Plex_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  /** "danger" = tombol merah (aksi yang membuang data / membatalkan). */
  tone?: "primary" | "danger";
}

interface DialogProps extends ConfirmOptions {
  onResult: (result: boolean) => void;
}

function ConfirmDialog({
  title,
  message,
  confirmText = "Ya, lanjutkan",
  cancelText = "Batal",
  tone = "primary",
  onResult,
}: DialogProps) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);
  const danger = tone === "danger";

  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    // Aksi berbahaya: fokus awal di "Batal" supaya tidak terpencet tidak sengaja
    (danger ? cancelRef.current : confirmRef.current)?.focus();

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        onResult(false);
        return;
      }
      if (e.key === "Tab") {
        // Fokus hanya berputar di antara dua tombol
        const first = cancelRef.current;
        const last = confirmRef.current;
        if (!first || !last) return;
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    }

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = prevOverflow;
      previouslyFocused?.focus?.();
    };
  }, [danger, onResult]);

  return createPortal(
    <div
      className={`${plex.className} ${styles.overlay}`}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onResult(false);
      }}
    >
      <div
        className={`${styles.card} ${danger ? styles.danger : ""}`}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        aria-describedby="confirm-message"
      >
        <div className={styles.body}>
          <span className={styles.icon} aria-hidden="true">
            {danger ? (
              <svg viewBox="0 0 24 24" width="24" height="24">
                <path d="M12 3.5L2.5 20h19L12 3.5z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
                <path d="M12 10v4.5M12 17.5v.01" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" width="24" height="24">
                <circle cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" strokeWidth="2" />
                <path d="M9.5 9.5a2.5 2.5 0 114 2c-.9.6-1.5 1.1-1.5 2.2M12 17.2v.01" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            )}
          </span>
          <div className={styles.text}>
            <h2 id="confirm-title" className={styles.title}>
              {title}
            </h2>
            <p id="confirm-message" className={styles.message}>
              {message}
            </p>
          </div>
        </div>

        <div className={styles.actions}>
          <button ref={cancelRef} type="button" className={styles.cancel} onClick={() => onResult(false)}>
            {cancelText}
          </button>
          <button ref={confirmRef} type="button" className={styles.confirm} onClick={() => onResult(true)}>
            {confirmText}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

/**
 * Pengganti window.confirm yang mengikuti tema web.
 *
 *   const { confirm, dialog } = useConfirm();
 *   if (!(await confirm({ title: "...", message: "..." }))) return;
 *   ...
 *   return <>{dialog} ...</>;
 */
export function useConfirm(): {
  confirm: (options: ConfirmOptions) => Promise<boolean>;
  dialog: ReactElement | null;
} {
  const [options, setOptions] = useState<ConfirmOptions | null>(null);
  const resolverRef = useRef<((value: boolean) => void) | null>(null);

  const confirm = useCallback((opts: ConfirmOptions) => {
    return new Promise<boolean>((resolve) => {
      resolverRef.current?.(false); // dialog sebelumnya (kalau ada) dianggap batal
      resolverRef.current = resolve;
      setOptions(opts);
    });
  }, []);

  const handleResult = useCallback((result: boolean) => {
    resolverRef.current?.(result);
    resolverRef.current = null;
    setOptions(null);
  }, []);

  const dialog = options ? <ConfirmDialog {...options} onResult={handleResult} /> : null;
  return { confirm, dialog };
}