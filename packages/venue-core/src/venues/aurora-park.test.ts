import { describe, expect, it } from "vitest";
import { generateVenue } from "../generate";
import { parseVenueConfig } from "../config";
import { auroraPark } from "./aurora-park";

const started = Date.now();
const venue = generateVenue(auroraPark);
const generationMs = Date.now() - started;

const zoneOf = (sectionId: string): string =>
  venue.sections.find((s) => s.id === sectionId)!.zoneId;

describe("auroraPark", () => {
  it("is a valid venue config", () => {
    expect(() => parseVenueConfig(auroraPark)).not.toThrow();
    expect(auroraPark.id).toBe("aurora-park");
    expect(auroraPark.sport).toBe("football");
  });

  it("generates quickly", () => {
    expect(generationMs).toBeLessThan(1500);
  });

  it("has between 19,000 and 21,000 seats", () => {
    expect(venue.seatCount).toBeGreaterThanOrEqual(19000);
    expect(venue.seatCount).toBeLessThanOrEqual(21000);
  });

  it("has 28 regular and 4 accessible sections", () => {
    expect(venue.sections.filter((s) => s.kind === "regular")).toHaveLength(28);
    expect(venue.sections.filter((s) => s.kind === "accessible")).toHaveLength(4);
  });

  it("accessible sections use the lower-ring prefix", () => {
    const accessible = venue.sections.filter((s) => s.kind === "accessible");
    expect(accessible).toHaveLength(4);
    for (const s of accessible) {
      expect(s.id).toMatch(/^L-A-[NS][12]$/);
      for (let i = s.seatStart; i < s.seatStart + s.seatCount; i++) {
        expect(venue.seatIds[i]).toMatch(/^L-A-[NS][12]-R\d+-S\d+$/);
      }
    }
  });

  it("keeps section sizes in range", () => {
    for (const s of venue.sections) {
      if (s.kind === "regular") {
        expect(s.seatCount, s.id).toBeGreaterThanOrEqual(650);
        expect(s.seatCount, s.id).toBeLessThanOrEqual(800);
      } else {
        expect(s.seatCount, s.id).toBeGreaterThanOrEqual(40);
        expect(s.seatCount, s.id).toBeLessThanOrEqual(60);
      }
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

  it("splits the east end exactly at u = 0 / 1", () => {
    for (const tier of auroraPark.tiers) {
      const spans = auroraPark.sections.filter((s) => s.tierId === tier.id).map((s) => s.span);
      expect(Math.min(...spans.map((s) => s.from))).toBe(0);
      expect(Math.max(...spans.map((s) => s.to))).toBe(1);
    }
  });

  it("assigns the expected zones", () => {
    const counts = new Map<string, number>();
    for (const s of venue.sections) counts.set(s.zoneId, (counts.get(s.zoneId) ?? 0) + 1);
    expect(counts.get("premium")).toBe(2);
    expect(counts.get("lateral")).toBe(4);
    expect(counts.get("corner-upper")).toBe(18);
    expect(counts.get("end")).toBe(4);
    expect(counts.get("accessible")).toBe(4);
    expect(zoneOf("L-N2")).toBe("premium");
  });

  it("prices premium highest and end lowest", () => {
    const price = (id: string) => auroraPark.zones.find((z) => z.id === id)!.basePriceCents;
    const all = auroraPark.zones.map((z) => z.basePriceCents);
    expect(price("premium")).toBe(Math.max(...all));
    expect(price("end")).toBe(Math.min(...all));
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

  it("keeps the upper tier entirely above the lower tier", () => {
    let lowerMax = -Infinity;
    let upperMin = Infinity;
    venue.sections.forEach((s, si) => {
      for (let i = s.seatStart; i < s.seatStart + s.seatCount; i++) {
        const y = venue.seats.positions[3 * i + 1]!;
        if (s.tierId === "lower") lowerMax = Math.max(lowerMax, y);
        else upperMin = Math.min(upperMin, y);
      }
      void si;
    });
    expect(upperMin).toBeGreaterThan(lowerMax);
  });

  it("keeps upper rows horizontally behind the lower rows", () => {
    const lower = auroraPark.tiers.find((t) => t.id === "lower")!;
    const upper = auroraPark.tiers.find((t) => t.id === "upper")!;
    const lowerOuter = lower.startOffset + (lower.rowCount - 1) * lower.rowDepth;
    expect(upper.startOffset).toBeGreaterThan(lowerOuter);
  });
});
