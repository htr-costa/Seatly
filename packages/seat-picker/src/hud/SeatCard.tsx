"use client";

import { formatPrice } from "./format";
import { buttonBase, glass } from "./styles";

export type SeatCardProps = {
  row: number;
  number: number;
  priceCents: number;
  accessible: boolean;
  available: boolean;
  selected: boolean;
  onView: () => void;
};

/** Bottom card of a tapped seat (touch has no tooltip). Sits above the SummaryBar. */
export function SeatCard({
  row,
  number,
  priceCents,
  accessible,
  available,
  selected,
  onView,
}: SeatCardProps) {
  const status = !available ? "Unavailable" : selected ? "Selected" : null;
  return (
    <div
      role="group"
      aria-label={`Seat details, row ${row} seat ${number}`}
      style={{
        ...glass,
        position: "absolute",
        left: 16,
        right: 16,
        bottom: 88,
        zIndex: 10,
        borderRadius: 12,
        padding: "8px 8px 8px 16px",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
        fontVariantNumeric: "tabular-nums",
        pointerEvents: "auto",
      }}
    >
      <div>
        <div style={{ fontWeight: 600 }}>
          Row {row} · Seat {number}
        </div>
        <div style={{ color: "#A9B1C3" }}>
          {[formatPrice(priceCents), accessible ? "Accessible" : null, status]
            .filter(Boolean)
            .join(" · ")}
        </div>
      </div>
      {available && (
        <button
          type="button"
          className="seatly-hud-btn"
          onClick={onView}
          style={{
            ...buttonBase,
            background: "#1B2335",
            color: "#F2EEE6",
            border: "1px solid #2A3550",
          }}
        >
          View from this seat
        </button>
      )}
    </div>
  );
}
