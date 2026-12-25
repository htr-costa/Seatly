import {
  getSeatInfo,
  getSectionSummary,
  getTierSummaries,
  type SectionSummary,
  type Venue,
} from "@seatly/venue-core";
import type { View } from "../interaction/store";
import { formatPrice } from "./format";

export type PlaceInput = {
  venue: Venue;
  availability: Uint8Array;
  view: View;
  hoveredSection: number | null;
  /** Seat described in the footer: the one tapped on a touch screen. */
  detailSeat: number | null;
  /** Section visited last, shown in the overview while nothing is hovered. */
  lastSection: number | null;
  selected: readonly number[];
};

/** Texts of the bottom left corner: where the visitor is. */
export type Place = {
  number: string | null;
  title: string;
  detail: string;
  /** Label of the way out, or `null` in the overview. */
  back: string | null;
};

const count = new Intl.NumberFormat("en-US");

function sectionDetail(s: SectionSummary): string {
  if (s.freeCount === 0) return "Sold out";
  const noun = s.freeCount === 1 ? "seat" : "seats";
  return `${count.format(s.freeCount)} ${noun} from ${formatPrice(s.priceCents)}`;
}

function sectionTitle(s: { stand: string; tierName: string }): string {
  return [s.stand, s.tierName].filter(Boolean).join(" · ");
}

export function describePlace(input: PlaceInput): Place {
  const { venue, availability, view } = input;
  if (view.kind === "seat") {
    const seat = getSeatInfo(venue, view.seatIndex);
    return {
      number: seat.sectionLabel,
      title: `Row ${seat.row} · Seat ${seat.number}`,
      detail: [sectionTitle(seat), seat.accessible ? "Accessible" : ""].filter(Boolean).join(" · "),
      back: `Section ${seat.sectionLabel}`,
    };
  }
  if (view.kind === "section" && input.detailSeat !== null) {
    const seat = getSeatInfo(venue, input.detailSeat);
    const free = availability[input.detailSeat] !== 0;
    const state = !free ? "Taken" : input.selected.includes(input.detailSeat) ? "Selected" : "Free";
    return {
      number: seat.sectionLabel,
      title: `Row ${seat.row} · Seat ${seat.number}`,
      detail: [formatPrice(seat.priceCents), seat.accessible ? "Accessible" : "", state]
        .filter(Boolean)
        .join(" · "),
      back: "All sections",
    };
  }
  const index =
    view.kind === "section" ? view.sectionIndex : (input.hoveredSection ?? input.lastSection);
  if (index !== null) {
    const s = getSectionSummary(venue, availability, index);
    return {
      number: s.label,
      title: sectionTitle(s),
      detail: sectionDetail(s),
      back: view.kind === "section" ? "All sections" : null,
    };
  }
  const tiers = getTierSummaries(venue, availability).filter((t) => t.freeCount > 0);
  const free = tiers.reduce((sum, t) => sum + t.freeCount, 0);
  const from = Math.min(...tiers.map((t) => t.fromPriceCents));
  return {
    number: null,
    title: "Choose a section",
    detail: free === 0 ? "Sold out" : `${count.format(free)} seats from ${formatPrice(from)}`,
    back: null,
  };
}

export type Action = {
  kind: "buy" | "select" | "enter";
  label: string;
  price: string | null;
};

/** The yellow button, or `null` when there is nothing to do yet. */
export function describeAction(input: PlaceInput): Action | null {
  const { venue, view, selected } = input;
  const inView = view.kind === "seat" ? view.seatIndex : null;
  if (inView !== null && !selected.includes(inView)) {
    return {
      kind: "select",
      label: "Select this seat",
      price: formatPrice(getSeatInfo(venue, inView).priceCents),
    };
  }
  if (selected.length > 0) {
    const total = selected.reduce((sum, i) => sum + getSeatInfo(venue, i).priceCents, 0);
    const label =
      selected.length > 1
        ? `Buy ${selected.length} seats`
        : inView !== null
          ? "Buy this seat"
          : "Buy 1 seat";
    return { kind: "buy", label, price: formatPrice(total) };
  }
  if (view.kind === "overview" && input.lastSection !== null) {
    return { kind: "enter", label: "See the seats", price: null };
  }
  return null;
}
