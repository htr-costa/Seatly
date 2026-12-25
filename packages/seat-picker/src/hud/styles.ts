import type { CSSProperties } from "react";

/** Translucent dark glass panel (DESIGN.md: surface-1, border, 12px radius). */
export const glass: CSSProperties = {
  border: "1px solid #2A3550",
  background: "rgba(18, 24, 38, 0.78)",
  backdropFilter: "blur(8px)",
  color: "#F2EEE6",
  fontSize: 14,
  lineHeight: "20px",
};

export const FOCUS_CSS = `
.seatly-hud-btn:focus-visible { outline: 2px solid #FFC857; outline-offset: 2px; }
.seatly-hud-btn:disabled { opacity: 0.5; cursor: not-allowed; }
`;

export const buttonBase: CSSProperties = {
  minHeight: 44,
  minWidth: 44,
  padding: "0 16px",
  borderRadius: 6,
  font: "inherit",
  cursor: "pointer",
  pointerEvents: "auto",
};
