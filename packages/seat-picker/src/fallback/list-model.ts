import { getSectionOrder, getSectionSummary, type Venue } from "@seatly/venue-core";

export type ListSection = { index: number; label: string; freeCount: number; priceCents: number };

export type ListRow = {
  row: number;
  seats: { index: number; number: number; available: boolean }[];
};

/** Sections in getSectionOrder order with free counts and price. */
export function buildSectionList(venue: Venue, availability: Uint8Array): ListSection[] {
  return getSectionOrder(venue).map((index) => {
    const s = getSectionSummary(venue, availability, index);
    return { index, label: s.name, freeCount: s.freeCount, priceCents: s.priceCents };
  });
}

/** Rows (1-based) of a section with 1-based seat numbers; `available` mirrors the buffer. */
export function buildSeatRows(
  venue: Venue,
  availability: Uint8Array,
  sectionIndex: number,
): ListRow[] {
  const section = venue.sections[sectionIndex];
  if (!section) throw new RangeError(`Section index ${sectionIndex} is out of range`);
  return section.rows.map((row) => ({
    row: row.index + 1,
    seats: Array.from({ length: row.seatCount }, (_, n) => ({
      index: row.seatStart + n,
      number: n + 1,
      available: availability[row.seatStart + n] === 1,
    })),
  }));
}
