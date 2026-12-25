import { getSeatInfo, getSectionSummary, type Venue } from "@seatly/venue-core";
import type { RefObject } from "react";
import type { View } from "../interaction/store";
import { formatPrice } from "./format";

export type TagProps = {
  venue: Venue;
  availability: Uint8Array;
  view: View;
  hoveredSection: number | null;
  hoveredSeat: number | null;
  selected: readonly number[];
  /** The scene moves this element with a transform, so it never re-renders React. */
  tagRef: RefObject<HTMLDivElement | null>;
};

/** A small ticket pinned to the section or seat in focus. */
export function Tag({
  venue,
  availability,
  view,
  hoveredSection,
  hoveredSeat,
  selected,
  tagRef,
}: TagProps) {
  if (view.kind === "seat") return null;
  if (view.kind === "section" && hoveredSeat !== null) {
    const s = getSeatInfo(venue, hoveredSeat);
    const free = availability[hoveredSeat] !== 0;
    const state = !free ? "Taken" : selected.includes(hoveredSeat) ? "Selected" : null;
    return (
      <div className="seatly-tag" role="tooltip" data-kind="seat" ref={tagRef}>
        <strong>{formatPrice(s.priceCents)}</strong>
        <span>
          Row {s.row}, seat {s.number}
          {(s.accessible || state) && (
            <b>{[s.accessible ? "Accessible" : null, state].filter(Boolean).join(", ")}</b>
          )}
        </span>
      </div>
    );
  }
  if (hoveredSection === null) return null;
  const s = getSectionSummary(venue, availability, hoveredSection);
  return (
    <div className="seatly-tag" role="tooltip" data-kind="section" ref={tagRef}>
      <strong>{s.label}</strong>
      <span>
        {s.freeCount === 0 ? "Sold out" : `${s.freeCount} free from ${formatPrice(s.priceCents)}`}
        <b>{[s.stand, s.tierName].filter(Boolean).join(", ")}</b>
      </span>
    </div>
  );
}
