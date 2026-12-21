import { auroraPark, generateVenue } from "@seatly/venue-core";
import { describe, expect, it } from "vitest";
import { moveSeat, nextSection } from "./navigation";

const venue = generateVenue(auroraPark);
const allFree = new Uint8Array(venue.seatCount).fill(1);
const section = venue.sections[3]!;
const row = section.rows[2]!;
const mid = row.seatStart + Math.floor(row.seatCount / 2);

function right(i: number): [number, number] {
  const yaw = venue.seats.yaw[i]!;
  return [Math.cos(yaw), -Math.sin(yaw)];
}
function proj(i: number, ref: number): number {
  const [rx, rz] = right(ref);
  const p = venue.seats.positions;
  return p[i * 3]! * rx + p[i * 3 + 2]! * rz;
}
function sectionOf(i: number): number {
  return venue.seats.sectionIndex[i]!;
}

describe("nextSection", () => {
  it("wraps around both ways", () => {
    const order = [4, 2, 9];
    expect(nextSection(order, 9, 1)).toBe(4);
    expect(nextSection(order, 4, -1)).toBe(9);
    expect(nextSection(order, 2, 1)).toBe(9);
    expect(nextSection(order, null, 1)).toBe(4);
    expect(nextSection(order, null, -1)).toBe(9);
  });
});

describe("moveSeat", () => {
  it("right increases dot with camera-right vector", () => {
    const to = moveSeat(venue, allFree, mid, "right");
    expect(to).not.toBe(mid);
    expect(proj(to, mid)).toBeGreaterThan(proj(mid, mid));
  });
  it("left is the inverse", () => {
    const r = moveSeat(venue, allFree, mid, "right");
    expect(moveSeat(venue, allFree, r, "left")).toBe(mid);
    expect(proj(moveSeat(venue, allFree, mid, "left"), mid)).toBeLessThan(proj(mid, mid));
  });
  it("skips unavailable seats", () => {
    const r = moveSeat(venue, allFree, mid, "right");
    const a = new Uint8Array(allFree);
    a[r] = 0;
    const to = moveSeat(venue, a, mid, "right");
    expect(to).not.toBe(r);
    expect(to).not.toBe(mid);
    expect(proj(to, mid)).toBeGreaterThan(proj(r, mid));
  });
  it("returns current at the row end", () => {
    let cur = mid;
    for (let i = 0; i < row.seatCount; i++) cur = moveSeat(venue, allFree, cur, "right");
    expect(moveSeat(venue, allFree, cur, "right")).toBe(cur);
  });
  it("up/down stays in the section and picks the nearest seat", () => {
    for (const m of ["up", "down"] as const) {
      const to = moveSeat(venue, allFree, mid, m);
      expect(to).not.toBe(mid);
      expect(sectionOf(to)).toBe(3);
      const target = section.rows[m === "up" ? 3 : 1]!;
      expect(to).toBeGreaterThanOrEqual(target.seatStart);
      expect(to).toBeLessThan(target.seatStart + target.seatCount);
      const p = venue.seats.positions;
      const d = (i: number) =>
        Math.hypot(
          p[i * 3]! - p[mid * 3]!,
          p[i * 3 + 1]! - p[mid * 3 + 1]!,
          p[i * 3 + 2]! - p[mid * 3 + 2]!,
        );
      for (let i = target.seatStart; i < target.seatStart + target.seatCount; i++) {
        expect(d(to)).toBeLessThanOrEqual(d(i) + 1e-6);
      }
    }
  });
  it("never leaves the section", () => {
    const first = section.rows[0]!;
    const last = section.rows[section.rows.length - 1]!;
    expect(moveSeat(venue, allFree, first.seatStart, "down")).toBe(first.seatStart);
    const end = last.seatStart;
    expect(moveSeat(venue, allFree, end, "up")).toBe(end);
    for (const m of ["left", "right", "up", "down"] as const) {
      let cur = mid;
      for (let i = 0; i < 400; i++) cur = moveSeat(venue, allFree, cur, m);
      expect(sectionOf(cur)).toBe(3);
    }
  });
});
