import { auroraPark, generateVenue, getSectionOrder, getSectionSummary } from "@seatly/venue-core";
import { describe, expect, it } from "vitest";
import { buildSeatRows, buildSectionList } from "./list-model";

const venue = generateVenue(auroraPark);
const availability = new Uint8Array(venue.seatCount).fill(1);
// Make a few seats of the first section unavailable.
const first = venue.sections[0]!;
for (let i = 0; i < 5; i++) availability[first.seatStart + i] = 0;

describe("buildSectionList", () => {
  it("section list follows getSectionOrder and carries free counts", () => {
    const list = buildSectionList(venue, availability);
    expect(list.map((s) => s.index)).toEqual(getSectionOrder(venue));
    for (const s of list) {
      const summary = getSectionSummary(venue, availability, s.index);
      expect(s.freeCount).toBe(summary.freeCount);
      expect(s.priceCents).toBe(summary.priceCents);
      expect(s.label).toBe(summary.name);
    }
    expect(list.find((s) => s.index === 0)!.freeCount).toBe(first.seatCount - 5);
  });
});

describe("buildSeatRows", () => {
  const rows = buildSeatRows(venue, availability, 0);
  it("seat rows are grouped by absolute row number and flag availability", () => {
    expect(rows.length).toBe(first.rows.length);
    const flat = rows.flatMap((r) => r.seats);
    expect(flat.length).toBe(first.seatCount);
    for (const seat of flat) expect(seat.available).toBe(availability[seat.index] === 1);
    expect(flat.filter((s) => !s.available).length).toBe(5);
    expect(flat[0]!.index).toBe(first.seatStart);
  });
  it("rows and seat numbers are 1-based and ascending", () => {
    expect(rows.map((r) => r.row)).toEqual(rows.map((_, i) => i + 1));
    for (const r of rows)
      expect(r.seats.map((s) => s.number)).toEqual(r.seats.map((_, i) => i + 1));
  });
});
