import { describe, expect, it } from "vitest";
import { generateVenue } from "./generate";
import { getSectionFocus, getSectionPolygon } from "./section-geometry";
import { auroraPark } from "./venues/aurora-park";

const venue = generateVenue(auroraPark);

function seatsOf(si: number) {
  const s = venue.sections[si]!;
  const out: { x: number; y: number; z: number }[] = [];
  for (let i = s.seatStart; i < s.seatStart + s.seatCount; i++) {
    out.push({
      x: venue.seats.positions[3 * i]!,
      y: venue.seats.positions[3 * i + 1]!,
      z: venue.seats.positions[3 * i + 2]!,
    });
  }
  return out;
}

const sample = ["L-N1", "L-A-N1"].map((id) => venue.sections.findIndex((s) => s.id === id));
const corner = venue.sections.findIndex((s) => s.id === "L-NE");
const varied = [...sample, corner];

describe("getSectionPolygon", () => {
  it("polygon encloses all seats", () => {
    for (const si of varied) {
      const poly = getSectionPolygon(venue, si);
      const xs = poly.map((p) => p.x);
      const zs = poly.map((p) => p.z);
      for (const seat of seatsOf(si)) {
        expect(seat.x).toBeGreaterThanOrEqual(Math.min(...xs) - 1);
        expect(seat.x).toBeLessThanOrEqual(Math.max(...xs) + 1);
        expect(seat.z).toBeGreaterThanOrEqual(Math.min(...zs) - 1);
        expect(seat.z).toBeLessThanOrEqual(Math.max(...zs) + 1);
      }
    }
  });

  it("polygon ring is closed without repeat", () => {
    for (let si = 0; si < venue.sections.length; si++) {
      const poly = getSectionPolygon(venue, si);
      expect(poly.length).toBeGreaterThanOrEqual(4);
      const a = poly[0]!;
      const b = poly[poly.length - 1]!;
      expect(a.x === b.x && a.z === b.z).toBe(false);
    }
  });

  it("is counter-clockwise seen from above", () => {
    const poly = getSectionPolygon(venue, 0);
    let area = 0;
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i]!;
      const q = poly[(i + 1) % poly.length]!;
      area += p.x * -q.z - q.x * -p.z;
    }
    expect(area).toBeGreaterThan(0);
  });
});

describe("getSectionFocus", () => {
  it("focus center lies inside seat bounds", () => {
    for (const si of varied) {
      const seats = seatsOf(si);
      const c = getSectionFocus(venue, si).center;
      for (const k of ["x", "y", "z"] as const) {
        expect(c[k]).toBeGreaterThanOrEqual(Math.min(...seats.map((s) => s[k])) - 1e-6);
        expect(c[k]).toBeLessThanOrEqual(Math.max(...seats.map((s) => s[k])) + 1e-6);
      }
    }
  });

  it("focus outward is unit and points away from the pitch", () => {
    expect(venue.sections).toHaveLength(32);
    for (let si = 0; si < venue.sections.length; si++) {
      const { center, outward } = getSectionFocus(venue, si);
      expect(Math.hypot(outward.x, outward.z)).toBeCloseTo(1, 6);
      expect(center.x * outward.x + center.z * outward.z).toBeGreaterThan(0);
    }
  });

  it("radius covers every seat", () => {
    for (let si = 0; si < venue.sections.length; si++) {
      const { center, radius } = getSectionFocus(venue, si);
      let max = 0;
      for (const s of seatsOf(si)) {
        const d = Math.hypot(s.x - center.x, s.y - center.y, s.z - center.z);
        expect(d).toBeLessThanOrEqual(radius + 1e-6);
        max = Math.max(max, d);
      }
      expect(radius).toBeCloseTo(max, 6);
    }
  });
});
