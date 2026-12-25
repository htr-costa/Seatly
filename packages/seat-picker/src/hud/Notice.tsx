"use client";

import { useEffect } from "react";
import { buttonBase, glass } from "./styles";

export const NOTICE_MS = 4000;

/** Limit notice: live region that dismisses itself after a few seconds. */
export function Notice({ text, onDismiss }: { text: string | null; onDismiss: () => void }) {
  useEffect(() => {
    if (text === null) return;
    const timer = setTimeout(onDismiss, NOTICE_MS);
    return () => clearTimeout(timer);
  }, [text, onDismiss]);

  return (
    <div role="status" className="seatly-notice">
      {text !== null && (
        <div
          style={{
            ...glass,
            borderRadius: 12,
            padding: "4px 4px 4px 16px",
            display: "flex",
            alignItems: "center",
            gap: 8,
            pointerEvents: "auto",
          }}
        >
          <span>{text}</span>
          <button
            type="button"
            className="seatly-hud-btn"
            aria-label="Dismiss"
            onClick={onDismiss}
            style={{
              ...buttonBase,
              padding: 0,
              background: "transparent",
              border: "none",
              color: "#A9B1C3",
            }}
          >
            ×
          </button>
        </div>
      )}
    </div>
  );
}
