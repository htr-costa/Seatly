"use client";

import type { Venue } from "@seatly/venue-core";
import { useEffect, useMemo, useRef } from "react";
import { formatPrice } from "../hud/format";
import { buttonBase, CORAL, INK, PAPER, surface } from "../hud/styles";
import type { InteractionStore } from "../interaction/store";
import { useInteraction } from "../interaction/use-interaction";
import { buildSeatRows, buildSectionList } from "./list-model";

export const FALLBACK_TEXT = "3D view unavailable. Pick seats from the list.";

/** 2D list used without WebGL: same store as the 3D picker, so selection and summary are shared. */
export function SeatListFallback({
  venue,
  availability,
  store,
}: {
  venue: Venue;
  availability: Uint8Array;
  store: InteractionStore;
}) {
  const view = useInteraction(store, (s) => s.view);
  const selected = useInteraction(store, (s) => s.selected);
  const selectedSet = useMemo(() => new Set(selected), [selected]);
  const sections = useMemo(() => buildSectionList(venue, availability), [venue, availability]);
  const sectionIndex = view.kind === "section" ? view.sectionIndex : -1;
  const rows = useMemo(
    () => (sectionIndex >= 0 ? buildSeatRows(venue, availability, sectionIndex) : []),
    [venue, availability, sectionIndex],
  );

  // Changing between the lists replaces what was clicked: start at the top of the new one.
  const boxRef = useRef<HTMLDivElement>(null);
  const shown = useRef(sectionIndex);
  useEffect(() => {
    const previous = shown.current;
    shown.current = sectionIndex;
    if (previous === sectionIndex) return;
    if (sectionIndex >= 0) {
      boxRef.current!.scrollTop = 0;
      boxRef.current!.querySelector("h2")?.focus({ preventScroll: true });
    } else {
      boxRef.current!.querySelector<HTMLElement>(`[data-section="${previous}"]`)?.focus();
    }
  }, [sectionIndex]);

  return (
    <div
      ref={boxRef}
      data-fallback="list"
      data-view={view.kind}
      style={{
        position: "absolute",
        inset: 0,
        overflowY: "auto",
        padding: "16px 16px 88px",
        color: PAPER,
        background: "#0B1228",
        fontSize: 14,
        lineHeight: "20px",
      }}
    >
      <p style={{ margin: "0 0 16px", color: "#A9BBDD" }}>{FALLBACK_TEXT}</p>
      {sectionIndex < 0 ? (
        <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 8 }}>
          {sections.map((s) => (
            <li key={s.index}>
              <button
                type="button"
                className="seatly-hud-btn"
                data-section={s.index}
                onClick={() => store.enterSection(s.index)}
                style={{
                  ...surface,
                  ...buttonBase,
                  width: "100%",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 12,
                  textAlign: "left",
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                <span>{s.label}</span>
                <span>
                  {formatPrice(s.priceCents)},{" "}
                  {s.freeCount === 0 ? "sold out" : `${s.freeCount} free`}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <div>
          <button
            type="button"
            className="seatly-hud-btn"
            onClick={() => store.back()}
            style={{ ...surface, ...buttonBase, marginBottom: 16 }}
          >
            All sections
          </button>
          <h2
            tabIndex={-1}
            style={{ fontSize: 20, lineHeight: "28px", margin: "0 0 12px", outline: "none" }}
          >
            {venue.sections[sectionIndex]?.name}
          </h2>
          {rows.map((r) => (
            <div key={r.row} role="group" aria-label={`Row ${r.row}`} style={{ marginBottom: 12 }}>
              <div style={{ color: "#A9BBDD", marginBottom: 4 }}>Row {r.row}</div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                {r.seats.map((seat) => {
                  const isSelected = selectedSet.has(seat.index);
                  const accessible = venue.seats.accessible[seat.index] === 1;
                  return (
                    <button
                      key={seat.index}
                      type="button"
                      className="seatly-hud-btn"
                      disabled={!seat.available}
                      aria-pressed={isSelected}
                      aria-label={`Row ${r.row}, seat ${seat.number}${accessible ? ", accessible" : ""}${seat.available ? "" : ", unavailable"}`}
                      onClick={() => store.toggleSeat(seat.index)}
                      style={{
                        ...buttonBase,
                        padding: "0 4px",
                        fontVariantNumeric: "tabular-nums",
                        background: isSelected ? CORAL : "#1B2747",
                        color: isSelected ? INK : seat.available ? PAPER : "#8290B4",
                        border: `1px solid ${isSelected ? PAPER : "#33436F"}`,
                        textDecoration: seat.available ? "none" : "line-through",
                      }}
                    >
                      {isSelected ? "✓ " : ""}
                      {seat.number}
                      {accessible ? " (acc.)" : ""}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
