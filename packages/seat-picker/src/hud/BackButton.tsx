"use client";

import { buttonBase, glass } from "./styles";

/** Returns to the overview; only rendered while zoomed into a section. */
export function BackButton({ onBack }: { onBack: () => void }) {
  return (
    <button
      type="button"
      className="seatly-hud-btn"
      onClick={onBack}
      style={{
        ...glass,
        ...buttonBase,
        position: "absolute",
        top: 16,
        left: 16,
        zIndex: 10,
        background: "#1B2335",
      }}
    >
      All sections
    </button>
  );
}
