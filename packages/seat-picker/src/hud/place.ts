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

/** What is printed on the ticket: where the visitor is. Empty fields are still to be chosen. */
export type Place = {
  section: string | null;
  row: string | null;
  seat: string | null;
  title: string;
  detail: string;
  /** Label of the way out, or `null` in the overview. */
  back: string | null;
};

const count = new Intl.NumberFormat("en-US");
const listed = (parts: string[]) => parts.filter(Boolean).join(", ");

function sectionDetail(s: SectionSummary): string {
  if (s.freeCount === 0) return "Sold out";
  const noun = s.freeCount === 1 ? "seat" : "seats";
  return `${count.format(s.freeCount)} ${noun} from ${formatPrice(s.priceCents)}`;
}

const standOf = (s: { stand: string; tierName: string }) => listed([s.stand, s.tierName]);

/** The section the ticket names in the overview. */
export const namedSection = (input: PlaceInput) => input.hoveredSection ?? input.lastSection;

function seatPlace(input: PlaceInput, index: number, back: string): Place {
  const seat = getSeatInfo(input.venue, index);
  const free = input.availability[index] !== 0;
  const state = !free ? "Taken" : input.selected.includes(index) ? "Selected" : "Free";
  return {
    section: seat.sectionLabel,
    row: String(seat.row),
    seat: String(seat.number),
    title: standOf(seat),
    detail: listed([state, formatPrice(seat.priceCents), seat.accessible ? "accessible" : ""]),
    back,
  };
}

export function describePlace(input: PlaceInput): Place {
  const { venue, availability, view } = input;
  if (view.kind === "seat") {
    const { sectionLabel } = getSeatInfo(venue, view.seatIndex);
    return seatPlace(input, view.seatIndex, `Section ${sectionLabel}`);
  }
  if (view.kind === "section" && input.detailSeat !== null) {
    return seatPlace(input, input.detailSeat, "All sections");
  }
  const index = view.kind === "section" ? view.sectionIndex : namedSection(input);
  if (index !== null) {
    const s = getSectionSummary(venue, availability, index);
    return {
      section: s.label,
      row: null,
      seat: null,
      title: standOf(s),
      detail: sectionDetail(s),
      back: view.kind === "section" ? "All sections" : null,
    };
  }
  const tiers = getTierSummaries(venue, availability).filter((t) => t.freeCount > 0);
  const free = tiers.reduce((sum, t) => sum + t.freeCount, 0);
  const from = Math.min(...tiers.map((t) => t.fromPriceCents));
  return {
    section: null,
    row: null,
    seat: null,
    title: "Choose a section",
    detail: free === 0 ? "Sold out" : `${count.format(free)} seats from ${formatPrice(from)}`,
    back: null,
  };
}

export type Action = { label: string; price: string | null } & (
  { kind: "buy" } | { kind: "select"; seatIndex: number } | { kind: "enter"; sectionIndex: number }
);

/** The stub of the ticket as a button, or `null` when there is nothing to do yet. */
export function describeAction(input: PlaceInput): Action | null {
  const { venue, availability, view, selected } = input;
  const inView = view.kind === "seat" ? view.seatIndex : null;
  if (inView !== null && availability[inView] !== 0 && !selected.includes(inView)) {
    return {
      kind: "select",
      seatIndex: inView,
      label: "Select this seat",
      price: formatPrice(getSeatInfo(venue, inView).priceCents),
    };
  }
  if (selected.length > 0) {
    const total = selected.reduce((sum, i) => sum + getSeatInfo(venue, i).priceCents, 0);
    const label =
      selected.length > 1
        ? `Buy ${selected.length} seats`
        : selected[0] === inView
          ? "Buy this seat"
          : "Buy 1 seat";
    return { kind: "buy", label, price: formatPrice(total) };
  }
  const sectionIndex = namedSection(input);
  if (view.kind === "overview" && input.lastSection !== null && sectionIndex !== null) {
    return { kind: "enter", sectionIndex, label: "See the seats", price: null };
  }
  return null;
}

/** What the blank stub asks for while there is no action. */
export function describeNextStep(input: PlaceInput): string {
  const { view } = input;
  if (view.kind === "seat") return "This seat is taken";
  if (view.kind === "overview") {
    return namedSection(input) === null ? "Start with a section" : "Open it to pick a seat";
  }
  const { freeCount } = getSectionSummary(input.venue, input.availability, view.sectionIndex);
  return freeCount === 0 ? "Try another section" : "Pick a lit seat";
}
