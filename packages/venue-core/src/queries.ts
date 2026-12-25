import type { Venue } from "./generated-types";

export type SeatInfo = {
  index: number;
  id: string;
  sectionIndex: number;
  sectionId: string;
  sectionName: string;
  /** Number on the signs; the section id when the config has no label. */
  sectionLabel: string;
  stand: string;
  tierId: string;
  tierName: string;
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
  /** Number on the signs; the section id when the config has no label. */
  label: string;
  /** Empty when the config names no stand. */
  stand: string;
  tierId: string;
  tierName: string;
  zoneName: string;
  priceCents: number;
  seatCount: number;
  freeCount: number;
  accessible: boolean;
};

/** Sign texts of a section, with fallbacks for configs that leave them out. */
function signs(venue: Venue, sectionIndex: number) {
  const config = venue.config.sections[sectionIndex]!;
  const tier = venue.config.tiers.find((t) => t.id === config.tierId)!;
  return {
    label: config.label ?? config.id,
    stand: config.stand ?? "",
    tierName: tier.name ?? tier.id,
  };
}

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
  const { label, stand, tierName } = signs(venue, sectionIndex);
  return {
    index: seatIndex,
    id: venue.seatIds[seatIndex]!,
    sectionIndex,
    sectionId: section.id,
    sectionName: section.name,
    sectionLabel: label,
    stand,
    tierId: section.tierId,
    tierName,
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
    ...signs(venue, sectionIndex),
    tierId: section.tierId,
    zoneName: zone.name,
    priceCents: zone.basePriceCents,
    seatCount: section.seatCount,
    freeCount,
    accessible: section.kind === "accessible",
  };
}

export type TierSummary = { id: string; name: string; fromPriceCents: number; freeCount: number };

/** Per tier, in config order: free seats and the lowest price that still has one. */
export function getTierSummaries(venue: Venue, availability: Uint8Array): TierSummary[] {
  return venue.config.tiers.map((tier) => {
    let freeCount = 0;
    let from = Infinity;
    venue.sections.forEach((section, i) => {
      if (section.tierId !== tier.id) return;
      const s = getSectionSummary(venue, availability, i);
      freeCount += s.freeCount;
      if (s.freeCount > 0) from = Math.min(from, s.priceCents);
    });
    return {
      id: tier.id,
      name: tier.name ?? tier.id,
      fromPriceCents: Number.isFinite(from) ? from : 0,
      freeCount,
    };
  });
}

/**
 * The section above (`1`) or below (`-1`) in the next ring, at the same place along the
 * perimeter. Returns `current` when there is no ring in that direction.
 */
export function getAdjacentSection(venue: Venue, current: number, dir: 1 | -1): number {
  const section = venue.config.sections[current];
  if (!section) throw new RangeError(`Section index ${current} is out of range`);
  const tiers = [...venue.config.tiers].sort((a, b) => a.baseHeight - b.baseHeight);
  const next = tiers[tiers.findIndex((t) => t.id === section.tierId) + dir];
  if (!next) return current;
  const middle = (section.span.from + section.span.to) / 2;
  let best = current;
  let bestDistance = Infinity;
  venue.config.sections.forEach((s, i) => {
    if (s.tierId !== next.id) return;
    const d =
      middle < s.span.from ? s.span.from - middle : middle > s.span.to ? middle - s.span.to : 0;
    if (d < bestDistance) {
      bestDistance = d;
      best = i;
    }
  });
  return best;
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
