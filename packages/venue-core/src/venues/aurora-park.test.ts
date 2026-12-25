import { describe, expect, it } from "vitest";
import { generateVenue } from "../generate";
import { parseVenueConfig } from "../config";
import { rowHeight, rowOffset } from "../rows";
import { auroraEvent, auroraPark } from "./aurora-park";

const started = Date.now();
const venue = generateVenue(auroraPark);
const generationMs = Date.now() - started;

const ofTier = (tierId: string) => venue.sections.filter((s) => s.tierId === tierId);

describe("auroraPark", () => {
  it("is a valid venue config", () => {
    expect(() => parseVenueConfig(auroraPark)).not.toThrow();
    expect(auroraPark.id).toBe("aurora-park");
    expect(auroraPark.sport).toBe("football");
  });

  it("generates quickly", () => {
    expect(generationMs).toBeLessThan(1500);
  });

  it("has between 40,000 and 45,000 seats", () => {
    expect(venue.seatCount).toBeGreaterThanOrEqual(40000);
    expect(venue.seatCount).toBeLessThanOrEqual(45000);
  });

  it("numbers the sections of each ring from 1", () => {
    for (const [tierId, base, count] of [
      ["lower", 100, 32],
      ["club", 200, 32],
      ["upper", 300, 40],
    ] as const) {
      const regular = ofTier(tierId).filter((s) => s.kind === "regular");
      expect(regular.map((s) => s.id)).toEqual(
        Array.from({ length: count }, (_, i) => String(base + i + 1)),
      );
    }
  });

  it("has 4 accessible areas in the lower ring", () => {
    const accessible = venue.sections.filter((s) => s.kind === "accessible");
    expect(accessible.map((s) => s.id)).toEqual(["A1", "A2", "A3", "A4"]);
    for (const s of accessible) {
      expect(s.tierId).toBe("lower");
      for (let i = s.seatStart; i < s.seatStart + s.seatCount; i++) {
        expect(venue.seatIds[i]).toMatch(/^A[1-4]-R\d+-S\d+$/);
      }
    }
  });

  it("keeps section sizes in range", () => {
    for (const s of venue.sections) {
      const [min, max] =
        s.kind === "accessible" ? [36, 60] : s.tierId === "club" ? [100, 300] : [240, 820];
      expect(s.seatCount, s.id).toBeGreaterThanOrEqual(min!);
      expect(s.seatCount, s.id).toBeLessThanOrEqual(max!);
    }
  });

  it("has unique seat ids", () => {
    expect(new Set(venue.seatIds).size).toBe(venue.seatCount);
  });

  it("covers the perimeter of each tier with no gaps or overlaps", () => {
    for (const tier of auroraPark.tiers) {
      const spans = auroraPark.sections
        .filter((s) => s.tierId === tier.id)
        .map((s) => s.span)
        .sort((a, b) => a.from - b.from);
      expect(spans[0]!.from, `${tier.id} first span`).toBe(0);
      expect(spans[spans.length - 1]!.to, `${tier.id} last span`).toBe(1);
      for (let i = 1; i < spans.length; i++) {
        expect(
          Math.abs(spans[i]!.from - spans[i - 1]!.to),
          `${tier.id} span ${i}`,
        ).toBeLessThanOrEqual(1e-9);
      }
    }
  });

  it("gives every section a label and a stand", () => {
    for (const s of auroraPark.sections) {
      expect(s.label, s.id).toBeTruthy();
      expect(s.stand, s.id).toBeTruthy();
    }
  });

  it("prices the club highest and the upper ends lowest", () => {
    const price = (id: string) => auroraPark.zones.find((z) => z.id === id)!.basePriceCents;
    const all = auroraPark.zones.map((z) => z.basePriceCents);
    expect(price("club")).toBe(Math.max(...all));
    expect(price("upper-end")).toBe(Math.min(...all));
    expect(price("lower-center")).toBeGreaterThan(price("lower-side"));
  });

  it("uses every price zone", () => {
    const used = new Set(venue.sections.map((s) => s.zoneId));
    expect([...used].sort()).toEqual(auroraPark.zones.map((z) => z.id).sort());
  });

  it("marks accessible seats", () => {
    venue.sections.forEach((s, si) => {
      for (let i = s.seatStart; i < s.seatStart + s.seatCount; i++) {
        expect(venue.seats.sectionIndex[i]).toBe(si);
        expect(venue.seats.accessible[i], s.id).toBe(s.kind === "accessible" ? 1 : 0);
      }
    });
  });

  it("keeps seats in the same row at least 0.45 m apart", () => {
    const p = venue.seats.positions;
    for (const s of venue.sections) {
      for (const row of s.rows) {
        for (let i = row.seatStart + 1; i < row.seatStart + row.seatCount; i++) {
          const d = Math.hypot(p[3 * i]! - p[3 * (i - 1)]!, p[3 * i + 2]! - p[3 * (i - 1) + 2]!);
          expect(d, `${s.id} row ${row.index}`).toBeGreaterThanOrEqual(0.45);
        }
      }
    }
  });

  it("stacks the tiers: each one starts higher than, and behind, the one below", () => {
    const [low, mid, high] = auroraPark.tiers as [
      (typeof auroraPark.tiers)[0],
      (typeof auroraPark.tiers)[0],
      (typeof auroraPark.tiers)[0],
    ];
    for (const [below, above] of [
      [low, mid],
      [mid, high],
    ] as const) {
      expect(rowHeight(above, 0)).toBeGreaterThan(rowHeight(below, below.rowCount - 1) + 2);
      expect(rowOffset(above, 0)).toBeGreaterThan(rowOffset(below, below.rowCount - 1));
    }
  });

  it("describes a match with two teams", () => {
    expect(auroraEvent.home.shortName).toHaveLength(3);
    expect(auroraEvent.away.shortName).toHaveLength(3);
    expect(auroraEvent.home.name).not.toBe(auroraEvent.away.name);
  });
});
