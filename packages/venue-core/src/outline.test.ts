import { describe, expect, it } from "vitest";
import { createOutline } from "./outline";

const outline = createOutline({ length: 105, width: 68, cornerRadius: 10 });
const us = [0, 0.013, 0.07, 0.123, 0.25, 0.33, 0.5, 0.61, 0.77, 0.9, 0.999];

describe("createOutline", () => {
  it("computes perimeters", () => {
    expect(outline.perimeter(0)).toBeCloseTo(328.832, 2);
    expect(outline.perimeter(5)).toBeCloseTo(360.248, 2);
  });

  it("starts at the east midpoint and runs counter-clockwise", () => {
    const p0 = outline.point(0, 0);
    expect(p0.x).toBeCloseTo(52.5, 6);
    expect(p0.z).toBeCloseTo(0, 6);
    const p5 = outline.point(0, 5);
    expect(p5.x).toBeCloseTo(57.5, 6);
    expect(p5.z).toBeCloseTo(0, 6);
    const n = outline.normal(0);
    expect(n.x).toBeCloseTo(1, 6);
    expect(n.z).toBeCloseTo(0, 6);
    expect(outline.point(0.01, 0).z).toBeGreaterThan(0);
  });

  it("offsets points along the outward normal", () => {
    for (const u of us) {
      const a = outline.point(u, 0);
      const b = outline.point(u, 5);
      const n = outline.normal(u);
      expect(Math.hypot(n.x, n.z)).toBeCloseTo(1, 9);
      expect(Math.hypot(b.x - a.x, b.z - a.z)).toBeCloseTo(5, 6);
      expect(b.x - a.x).toBeCloseTo(5 * n.x, 6);
      expect(b.z - a.z).toBeCloseTo(5 * n.z, 6);
    }
  });

  it("has arc length matching the perimeter and additive", () => {
    for (const d of [0, 3, 12]) {
      expect(outline.arcLength(0, 1, d)).toBeCloseTo(outline.perimeter(d), 6);
      const ab = outline.arcLength(0.1, 0.37, d);
      const bc = outline.arcLength(0.37, 0.82, d);
      expect(ab + bc).toBeCloseTo(outline.arcLength(0.1, 0.82, d), 6);
    }
  });

  it("inverts arc length", () => {
    for (const d of [0, 3, 12]) {
      for (const u of us) {
        expect(outline.paramAtArc(outline.arcLength(0, u, d), d)).toBeCloseTo(u, 6);
      }
    }
  });

  it("is continuous and closed", () => {
    // Samples clearly inside straights (factor 1) and inside corners (factor (r + d) / r).
    // Pieces in u: east half 0-0.073, NE corner to 0.121, north to 0.379, NW corner to 0.427,
    // west to 0.573, SW corner to 0.620, south to 0.880, SE corner to 0.927, east half to 1.
    const straightUs = [0.02, 0.25, 0.5, 0.7];
    const cornerUs = [0.1, 0.4, 0.6, 0.9];
    const r = 10;
    for (const d of [0, 5]) {
      const cases: [number, number][] = [
        ...straightUs.map((u): [number, number] => [u, 1]),
        ...cornerUs.map((u): [number, number] => [u, (r + d) / r]),
      ];
      for (const [u, factor] of cases) {
        const a = outline.point(u, d);
        const b = outline.point(u + 1e-4, d);
        const dist = Math.hypot(b.x - a.x, b.z - a.z);
        const expected = 1e-4 * outline.perimeter(0) * factor;
        expect(Math.abs(dist - expected) / expected).toBeLessThan(0.02);
      }
      const s = outline.point(0, d);
      const e = outline.point(1, d);
      expect(e.x).toBeCloseTo(s.x, 6);
      expect(e.z).toBeCloseTo(s.z, 6);
    }
  });

  it("is continuous across piece boundaries", () => {
    const p0 = outline.perimeter(0);
    const arc = (10 * Math.PI) / 2;
    // east half, NE, north, NW, west, SW, south, SE (the last east half ends at u = 1).
    const lens = [24, arc, 85, arc, 48, arc, 85, arc];
    let acc = 0;
    for (const len of lens) {
      acc += len;
      const u = acc / p0;
      for (const d of [0, 5]) {
        const a = outline.point(u - 1e-9, d);
        const b = outline.point(u + 1e-9, d);
        expect(Math.hypot(b.x - a.x, b.z - a.z)).toBeLessThan(1e-6);
        const n = outline.normal(u);
        const pa = outline.point(u, 0);
        const pb = outline.point(u, d);
        expect(pb.x - pa.x).toBeCloseTo(d * n.x, 6);
        expect(pb.z - pa.z).toBeCloseTo(d * n.z, 6);
      }
    }
  });

  it("maps arc 0 and full perimeter to u = 0 and u = 1", () => {
    for (const d of [0, 3, 12]) {
      expect(outline.paramAtArc(0, d)).toBeCloseTo(0, 9);
      expect(outline.paramAtArc(outline.perimeter(d), d)).toBeCloseTo(1, 9);
    }
  });

  it("rejects a non-positive corner radius", () => {
    expect(() => createOutline({ length: 105, width: 68, cornerRadius: 0 })).toThrow(RangeError);
    expect(() => createOutline({ length: 105, width: 68, cornerRadius: -1 })).toThrow(RangeError);
  });

  it("rejects a corner radius above half the smaller side", () => {
    expect(() => createOutline({ length: 105, width: 68, cornerRadius: 35 })).toThrow(RangeError);
  });
});
