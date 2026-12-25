"use client";

import { buttonBase, glass } from "./styles";

export function SummaryBar({
  label,
  count,
  onContinue,
}: {
  label: string;
  count: number;
  onContinue: () => void;
}) {
  return (
    <div
      style={{
        ...glass,
        position: "absolute",
        left: 16,
        right: 16,
        bottom: 16,
        zIndex: 10,
        borderRadius: 12,
        padding: "8px 8px 8px 16px",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 16,
        fontVariantNumeric: "tabular-nums",
        pointerEvents: "auto",
      }}
    >
      <span>{label}</span>
      <button
        type="button"
        className="seatly-hud-btn"
        disabled={count === 0}
        onClick={onContinue}
        style={{
          ...buttonBase,
          background: "#FFC857",
          color: "#14100A",
          border: "none",
          fontWeight: 600,
        }}
      >
        Continue
      </button>
    </div>
  );
}
