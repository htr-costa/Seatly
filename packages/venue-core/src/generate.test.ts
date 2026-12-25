import { describe, expect, it } from "vitest";
import { createOutline } from "./outline";
import { generateVenue, getOpeningCenter, VenueGenerationError } from "./generate";
import type { VenueConfig } from "./types";

const base: VenueConfig = {
  id: "fixture",
  name: "Fixture",
  sport: "football",
  pitch: { length: 105, width: 68 },
  cornerRadius: 10,
  sectionGap: 0.4,
  tiers: [
    {
      id: "lower",
      startOffset: 5,
      rowCount: 3,
      rowDepth: 0.8,
      rowRise: 0.4,
      baseHeight: 1,
      seatWidth: 0.5,
    },
  ],
  zones: [
    { id: "a", name: "A", basePriceCents: 1000 },
    { id: "b", name: "B", basePriceCents: 2000 },
  ],
  sections: [
    {
      id: "S1",
      name: "One",
      tierId: "lower",
      kind: "regular",
      zoneId: "a",
      span: { from: 0.05, to: 0.2 },
    },
    {
      id: "S2",
      name: "Two",
      tierId: "lower",
      kind: "accessible",
      zoneId: "b",
      span: { from: 0.3, to: 0.45 },
    },
  ],
};

const outline = createOutline({ length: 105, width: 68, cornerRadius: 10 });

describe("generateVenue", () => {
  const venue = generateVenue(base);

  it("keeps counts consistent", () => {
    const sum = venue.sections.reduce((s, x) => s + x.seatCount, 0);
    expect(venue.seatCount).toBe(sum);
    expect(venue.seatCount).toBeGreaterThan(0);
    expect(venue.seatIds.length).toBe(venue.seatCount);
    expect(venue.seats.positions.length / 3).toBe(venue.seatCount);
    expect(venue.seats.yaw.length).toBe(venue.seatCount);
    expect(venue.seats.sectionIndex.length).toBe(venue.seatCount);
    expect(venue.seats.zoneIndex.length).toBe(venue.seatCount);
    expect(venue.seats.accessible.length).toBe(venue.seatCount);
  });

  it("has unique ids, a consistent index map and the S1-R1-S1 format", () => {
    expect(new Set(venue.seatIds).size).toBe(venue.seatCount);
    venue.seatIds.forEach((id, i) => expect(venue.seatIndexById.get(id)).toBe(i));
    expect(venue.seatIds[0]).toBe("S1-R1-S1");
    for (const id of venue.seatIds) expect(id).toMatch(/^S\d-R\d+-S\d+$/);
  });

  it("is contiguous per row and per section, in config order", () => {
    let next = 0;
    venue.sections.forEach((sec, si) => {
      expect(sec.seatStart).toBe(next);
      let rowNext = sec.seatStart;
      for (const row of sec.rows) {
        expect(row.seatStart).toBe(rowNext);
        rowNext += row.seatCount;
      }
      expect(rowNext).toBe(sec.seatStart + sec.seatCount);
      for (let i = sec.seatStart; i < sec.seatStart + sec.seatCount; i++) {
        expect(venue.seats.sectionIndex[i]).toBe(si);
      }
      next += sec.seatCount;
    });
    expect(next).toBe(venue.seatCount);
  });

  it("fills zone and accessible flags", () => {
    const [s1, s2] = venue.sections;
    expect(venue.seats.zoneIndex[s1!.seatStart]).toBe(0);
    expect(venue.seats.zoneIndex[s2!.seatStart]).toBe(1);
    expect(venue.seats.accessible[s1!.seatStart]).toBe(0);
    expect(venue.seats.accessible[s2!.seatStart]).toBe(1);
  });

  it("spaces neighbours at least seatWidth apart", () => {
    const p = venue.seats.positions;
    for (const sec of venue.sections) {
      for (const row of sec.rows) {
        for (let i = row.seatStart + 1; i < row.seatStart + row.seatCount; i++) {
          const d = Math.hypot(p[3 * i]! - p[3 * i - 3]!, p[3 * i + 2]! - p[3 * i - 1]!);
          expect(d).toBeGreaterThanOrEqual(0.5 * 0.99);
        }
      }
    }
  });

  it("faces the pitch", () => {
    const p = venue.seats.positions;
    for (let i = 0; i < venue.seatCount; i++) {
      const x = p[3 * i]!;
      const z = p[3 * i + 2]!;
      const fx = Math.sin(venue.seats.yaw[i]!);
      const fz = Math.cos(venue.seats.yaw[i]!);
      const len = Math.hypot(x, z);
      expect(fx * (-x / len) + fz * (-z / len)).toBeGreaterThan(0);
    }
  });

  it("faces opposite the outline normal", () => {
    const sec = venue.sections[0]!;
    const row = sec.rows[0]!;
    const i = row.seatStart;
    const p = venue.seats.positions;
    // Recover u by searching the span for the closest outline point.
    let bestU = 0;
    let best = Infinity;
    for (let k = 0; k <= 4000; k++) {
      const u = 0.05 + (0.15 * k) / 4000;
      const q = outline.point(u, 5);
      const d = Math.hypot(q.x - p[3 * i]!, q.z - p[3 * i + 2]!);
      if (d < best) {
        best = d;
        bestU = u;
      }
    }
    const n = outline.normal(bestU);
    const dot = Math.sin(venue.seats.yaw[i]!) * -n.x + Math.cos(venue.seats.yaw[i]!) * -n.z;
    expect(dot).toBeGreaterThan(0.99);
  });

  it("raises each row by rowRise and puts outer rows at least as long", () => {
    const sec = venue.sections[0]!;
    const ys = sec.rows.map((r) => venue.seats.positions[3 * r.seatStart + 1]!);
    expect(ys[0]).toBeCloseTo(1, 5);
    expect(ys[1]! - ys[0]!).toBeCloseTo(0.4, 5);
    expect(ys[2]! - ys[1]!).toBeCloseTo(0.4, 5);
    const counts = sec.rows.map((r) => r.seatCount);
    expect(counts[1]!).toBeGreaterThanOrEqual(counts[0]!);
    expect(counts[2]!).toBeGreaterThanOrEqual(counts[1]!);
  });

  it("limits rows with rowRange and keeps absolute row labels", () => {
    const cfg: VenueConfig = {
      ...base,
      sections: [{ ...base.sections[0]!, rowRange: { from: 1, to: 3 } }],
    };
    const v = generateVenue(cfg);
    expect(v.sections[0]!.rows.length).toBe(2);
    expect(v.seatCount).toBeLessThan(venue.sections[0]!.seatCount);
    expect(v.seatIds[0]).toMatch(/^S1-R2-S1$/);
  });

  it("throws naming the section when no seat fits", () => {
    const cfg: VenueConfig = {
      ...base,
      sections: [
        ...base.sections,
        {
          id: "TINY",
          name: "Tiny",
          tierId: "lower",
          kind: "regular",
          zoneId: "a",
          span: { from: 0.5, to: 0.501 },
        },
      ],
    };
    expect(() => generateVenue(cfg)).toThrow(VenueGenerationError);
    expect(() => generateVenue(cfg)).toThrow(/TINY/);
  });

  it("leaves an entrance without seats and keeps numbers contiguous", () => {
    const opening = { rowFrom: 1, rowTo: 2, width: 3 };
    const v = generateVenue({ ...base, sections: [{ ...base.sections[0]!, opening }] });
    const full = venue.sections[0]!;
    const cut = v.sections[0]!;
    expect(cut.rows[0]!.seatCount).toBe(full.rows[0]!.seatCount);
    const removed = full.rows[1]!.seatCount - cut.rows[1]!.seatCount;
    expect(removed).toBeGreaterThanOrEqual(6);
    expect(removed).toBeLessThanOrEqual(8);
    // The gap in the middle row is at least as wide as the opening, plus one seat pitch.
    const row = cut.rows[1]!;
    const p = v.seats.positions;
    let widest = 0;
    for (let i = row.seatStart + 1; i < row.seatStart + row.seatCount; i++) {
      widest = Math.max(
        widest,
        Math.hypot(p[3 * i]! - p[3 * i - 3]!, p[3 * i + 2]! - p[3 * i - 1]!),
      );
      expect(v.seatIds[i]).toBe(`S1-R2-S${i - row.seatStart + 1}`);
    }
    expect(widest).toBeGreaterThanOrEqual(3.4);
  });

  it("centers every row between its aisles", () => {
    const p = venue.seats.positions;
    venue.sections.forEach((sec, si) => {
      const { from, to } = base.sections[si]!.span;
      for (const row of sec.rows) {
        const offset = 5 + row.index * 0.8;
        const a = outline.point(from, offset);
        const b = outline.point(to, offset);
        const last = row.seatStart + row.seatCount - 1;
        const left = Math.hypot(p[3 * row.seatStart]! - a.x, p[3 * row.seatStart + 2]! - a.z);
        const right = Math.hypot(p[3 * last]! - b.x, p[3 * last + 2]! - b.z);
        expect(Math.abs(left - right), `${sec.id} row ${row.index}`).toBeLessThan(0.02);
        // Half the aisle, half a seat, and less than half a seat to spare.
        expect(left).toBeGreaterThanOrEqual(0.2 + 0.25 - 0.01);
        expect(left).toBeLessThan(0.2 + 0.25 + 0.25);
      }
    });
  });

  it("keeps the seats clear of one straight entrance, also around a corner", () => {
    // From the straight end into the rounded corner: the middle of the arc moves with the row.
    const section = {
      ...base.sections[0]!,
      span: { from: 0.05, to: 0.13 },
      opening: { rowFrom: 0, rowTo: 3, width: 2 },
    };
    const v = generateVenue({ ...base, sections: [section] });
    const u = getOpeningCenter(v.config, v.config.sections[0]!)!;
    const n = outline.normal(u);
    const middle = outline.point(u, 0);
    const p = v.seats.positions;
    for (let i = 0; i < v.seatCount; i++) {
      const along = (p[3 * i]! - middle.x) * -n.z + (p[3 * i + 2]! - middle.z) * n.x;
      expect(Math.abs(along), v.seatIds[i]).toBeGreaterThan(1 + 0.2);
    }
    expect(getOpeningCenter(base, base.sections[0]!)).toBeNull();
  });

  it("rejects an opening that takes a whole row", () => {
    const opening = { rowFrom: 0, rowTo: 1, width: 500 };
    expect(() => generateVenue({ ...base, sections: [{ ...base.sections[0]!, opening }] })).toThrow(
      /S1.*opening/,
    );
  });

  it("is deterministic", () => {
    const again = generateVenue(base);
    expect(again.seats.positions).toEqual(venue.seats.positions);
    expect(again.seats.yaw).toEqual(venue.seats.yaw);
    expect(again.seatIds).toEqual(venue.seatIds);
  });
});
