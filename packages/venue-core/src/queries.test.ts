import { describe, expect, it } from "vitest";
import { createAvailabilitySnapshot } from "./availability";
import { generateVenue } from "./generate";
import {
  getAdjacentSection,
  getSeatInfo,
  getSectionOrder,
  getSectionSummary,
  getTierSummaries,
} from "./queries";
import { auroraPark } from "./venues/aurora-park";

const venue = generateVenue(auroraPark);

function firstSeatOf(sectionId: string): number {
  return venue.sections.find((s) => s.id === sectionId)!.seatStart;
}

describe("availability", () => {
  it("counts every byte but 0 as free, as the picker does", () => {
    const venue = generateVenue(auroraPark);
    const free = new Uint8Array(venue.seatCount).fill(255);
    expect(getSectionSummary(venue, free, 0).freeCount).toBe(venue.sections[0]!.seatCount);
  });
});

describe("getSeatInfo", () => {
  it("round-trips ids", () => {
    for (let i = 0; i < venue.seatCount; i++) {
      expect(venue.seatIndexById.get(getSeatInfo(venue, i).id)).toBe(i);
    }
  });

  it("exposes zone price", () => {
    const regular = getSeatInfo(venue, firstSeatOf("107"));
    const zone = venue.config.zones.find(
      (z) => z.id === venue.sections.find((s) => s.id === "107")!.zoneId,
    )!;
    expect(regular.priceCents).toBe(zone.basePriceCents);
    expect(regular.zoneName).toBe(zone.name);
    expect(regular.accessible).toBe(false);
    expect(regular.row).toBe(1);
    expect(regular.number).toBe(1);
    expect(getSeatInfo(venue, firstSeatOf("A1")).accessible).toBe(true);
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

describe("signs", () => {
  const at = (id: string) => venue.sections.findIndex((s) => s.id === id);

  it("exposes the label, stand and tier name of seats and sections", () => {
    const summary = getSectionSummary(venue, new Uint8Array(venue.seatCount), at("312"));
    expect(summary).toMatchObject({ label: "312", tierName: "Upper Tier" });
    expect(summary.stand).not.toBe("");
    const seat = getSeatInfo(venue, venue.seatIndexById.get("312-R20-S3")!);
    expect(seat).toMatchObject({ sectionLabel: "312", tierName: "Upper Tier", row: 20, number: 3 });
  });

  it("falls back to ids when the config has no signs", () => {
    const plain = generateVenue({
      ...auroraPark,
      tiers: auroraPark.tiers.map((t) => ({ ...t, name: undefined })),
      sections: auroraPark.sections.map((s) => ({ ...s, label: undefined, stand: undefined })),
    });
    const summary = getSectionSummary(plain, new Uint8Array(plain.seatCount), 0);
    expect(summary).toMatchObject({ label: summary.id, stand: "", tierName: "lower" });
  });

  it("moves between rings at the same place along the perimeter", () => {
    const upper = getAdjacentSection(venue, at("210"), 1);
    expect(venue.sections[upper]!.tierId).toBe("upper");
    expect(getAdjacentSection(venue, upper, 1)).toBe(upper);
    const club = getAdjacentSection(venue, upper, -1);
    expect(venue.sections[club]!.tierId).toBe("club");
    expect(getAdjacentSection(venue, at("101"), -1)).toBe(at("101"));
  });

  it("summarizes each tier with the lowest price that still has a free seat", () => {
    const free = new Uint8Array(venue.seatCount).fill(1);
    expect(getTierSummaries(venue, free).map((t) => [t.name, t.fromPriceCents])).toEqual([
      ["Lower Tier", 5400],
      ["Club Level", 19000],
      ["Upper Tier", 3800],
    ]);
    // Sell every cheap upper seat: the lowest price moves up.
    venue.sections.forEach((s) => {
      if (s.zoneId === "upper-end") free.fill(0, s.seatStart, s.seatStart + s.seatCount);
    });
    expect(getTierSummaries(venue, free)[2]!.fromPriceCents).toBe(6000);
    const none = getTierSummaries(venue, new Uint8Array(venue.seatCount));
    expect(none.every((t) => t.freeCount === 0 && t.fromPriceCents === 0)).toBe(true);
  });
});
