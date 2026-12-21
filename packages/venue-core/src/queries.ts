import type { Venue } from "./generated-types";

export type SeatInfo = {
  index: number;
  id: string;
  sectionIndex: number;
  sectionId: string;
  sectionName: string;
  tierId: string;
  zoneName: string;
  /** 1-based, matches the `R<row>` part of the seat id. */
  row: number;
  /** 1-based position in the row, matches the `S<number>` part of the seat id. */
  number: number;
  priceCents: number;
  accessible: boolean;
};

export type SectionSummary = {
  index: number;
  id: string;
  name: string;
  zoneName: string;
  priceCents: number;
  seatCount: number;
  freeCount: number;
  accessible: boolean;
};

export function getSeatInfo(venue: Venue, seatIndex: number): SeatInfo {
  if (!Number.isInteger(seatIndex) || seatIndex < 0 || seatIndex >= venue.seatCount) {
    throw new RangeError(`Seat index ${seatIndex} is out of range 0..${venue.seatCount - 1}`);
  }
  const sectionIndex = venue.seats.sectionIndex[seatIndex]!;
  const section = venue.sections[sectionIndex]!;
  const zone = venue.config.zones[venue.seats.zoneIndex[seatIndex]!]!;
  const row = section.rows.find(
    (r) => seatIndex >= r.seatStart && seatIndex < r.seatStart + r.seatCount,
  )!;
  return {
    index: seatIndex,
    id: venue.seatIds[seatIndex]!,
    sectionIndex,
    sectionId: section.id,
    sectionName: section.name,
    tierId: section.tierId,
    zoneName: zone.name,
    row: row.index + 1,
    number: seatIndex - row.seatStart + 1,
    priceCents: zone.basePriceCents,
    accessible: venue.seats.accessible[seatIndex] === 1,
  };
}

export function getSectionSummary(
  venue: Venue,
  availability: Uint8Array,
  sectionIndex: number,
): SectionSummary {
  const section = venue.sections[sectionIndex];
  if (!section) throw new RangeError(`Section index ${sectionIndex} is out of range`);
  const zone = venue.config.zones.find((z) => z.id === section.zoneId)!;
  let freeCount = 0;
  for (let i = section.seatStart; i < section.seatStart + section.seatCount; i++) {
    if (availability[i] === 1) freeCount++;
  }
  return {
    index: sectionIndex,
    id: section.id,
    name: section.name,
    zoneName: zone.name,
    priceCents: zone.basePriceCents,
    seatCount: section.seatCount,
    freeCount,
    accessible: section.kind === "accessible",
  };
}

/** Section indices sorted by `span.from`, ties broken by id. */
export function getSectionOrder(venue: Venue): number[] {
  const sections = venue.config.sections;
  return sections
    .map((_, i) => i)
    .sort((a, b) => {
      const d = sections[a]!.span.from - sections[b]!.span.from;
      if (d !== 0) return d;
      return sections[a]!.id < sections[b]!.id ? -1 : sections[a]!.id > sections[b]!.id ? 1 : 0;
    });
}
