import { getSectionOrder, getSectionSummary, type Venue } from "@seatly/venue-core";

export type ListSection = {
  index: number;
  label: string;
  /** Number on the signs. */
  number: string;
  freeCount: number;
  priceCents: number;
  accessible: boolean;
};

export type SectionGroup = { title: string; sections: ListSection[] };

export type ListRow = {
  row: number;
  seats: { index: number; number: number; available: boolean }[];
};

/** Sections in getSectionOrder order with free counts and price. */
export function buildSectionList(venue: Venue, availability: Uint8Array): ListSection[] {
  return getSectionOrder(venue).map((index) => {
    const s = getSectionSummary(venue, availability, index);
    return {
      index,
      label: s.name,
      number: s.label,
      freeCount: s.freeCount,
      priceCents: s.priceCents,
      accessible: s.accessible,
    };
  });
}

/** Sections grouped by tier and stand, tiers in config order. */
export function groupSections(venue: Venue, availability: Uint8Array): SectionGroup[] {
  const groups = new Map<string, SectionGroup>();
  const list = buildSectionList(venue, availability);
  for (const tier of venue.config.tiers) {
    for (const item of list) {
      const s = getSectionSummary(venue, availability, item.index);
      if (s.tierId !== tier.id) continue;
      const title = [s.tierName, s.stand].filter(Boolean).join(" · ");
      const group = groups.get(title) ?? { title, sections: [] };
      group.sections.push(item);
      groups.set(title, group);
    }
  }
  return [...groups.values()];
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
