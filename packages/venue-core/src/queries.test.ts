import { describe, expect, it } from "vitest";
import { createAvailabilitySnapshot } from "./availability";
import { generateVenue } from "./generate";
import { getSeatInfo, getSectionOrder, getSectionSummary } from "./queries";
import { auroraPark } from "./venues/aurora-park";

const venue = generateVenue(auroraPark);

function firstSeatOf(sectionId: string): number {
  return venue.sections.find((s) => s.id === sectionId)!.seatStart;
}

describe("getSeatInfo", () => {
  it("round-trips ids", () => {
    for (let i = 0; i < venue.seatCount; i++) {
      expect(venue.seatIndexById.get(getSeatInfo(venue, i).id)).toBe(i);
    }
  });

  it("exposes zone price", () => {
    const regular = getSeatInfo(venue, firstSeatOf("L-N1"));
    const zone = venue.config.zones.find(
      (z) => z.id === venue.sections.find((s) => s.id === "L-N1")!.zoneId,
    )!;
    expect(regular.priceCents).toBe(zone.basePriceCents);
    expect(regular.zoneName).toBe(zone.name);
    expect(regular.accessible).toBe(false);
    expect(regular.row).toBe(1);
    expect(regular.number).toBe(1);
    expect(getSeatInfo(venue, firstSeatOf("L-A-N1")).accessible).toBe(true);
  });

  it("throws RangeError out of range", () => {
    expect(() => getSeatInfo(venue, -1)).toThrow(RangeError);
    expect(() => getSeatInfo(venue, venue.seatCount)).toThrow(RangeError);
  });
});

describe("getSectionSummary", () => {
  it("counts free seats", () => {
    const snap = createAvailabilitySnapshot(venue, 42);
    venue.sections.forEach((s, si) => {
      let free = 0;
      for (let i = s.seatStart; i < s.seatStart + s.seatCount; i++) free += snap[i]!;
      const summary = getSectionSummary(venue, snap, si);
      expect(summary.freeCount).toBe(free);
      expect(summary.seatCount).toBe(s.seatCount);
      expect(summary.id).toBe(s.id);
    });
    const none = new Uint8Array(venue.seatCount);
    expect(getSectionSummary(venue, none, 0).freeCount).toBe(0);
    const all = new Uint8Array(venue.seatCount).fill(1);
    expect(getSectionSummary(venue, all, 0).freeCount).toBe(venue.sections[0]!.seatCount);
  });
});

describe("getSectionOrder", () => {
  it("is a permutation sorted by span.from", () => {
    const order = getSectionOrder(venue);
    expect([...order].sort((a, b) => a - b)).toEqual(venue.sections.map((_, i) => i));
    const froms = order.map((i) => venue.config.sections[i]!.span.from);
    expect(froms).toEqual([...froms].sort((a, b) => a - b));
  });
});
