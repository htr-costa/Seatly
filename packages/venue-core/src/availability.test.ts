import { describe, expect, it } from "vitest";
import { AvailabilityError, createAvailabilitySnapshot } from "./availability";
import { generateVenue } from "./generate";
import { auroraPark } from "./venues/aurora-park";

const venue = generateVenue(auroraPark);

function takenFraction(snapshot: Uint8Array): number {
  let taken = 0;
  for (const value of snapshot) if (value === 0) taken += 1;
  return taken / snapshot.length;
}

describe("createAvailabilitySnapshot", () => {
  it("is deterministic for the same seed", () => {
    expect(createAvailabilitySnapshot(venue, 42)).toEqual(createAvailabilitySnapshot(venue, 42));
  });

  it("differs between seeds", () => {
    expect(createAvailabilitySnapshot(venue, 1)).not.toEqual(createAvailabilitySnapshot(venue, 2));
  });

  it("has one entry per seat, each 0 or 1", () => {
    const snapshot = createAvailabilitySnapshot(venue, 7);
    expect(snapshot).toBeInstanceOf(Uint8Array);
    expect(snapshot.length).toBe(venue.seatCount);
    expect(snapshot.every((value) => value === 0 || value === 1)).toBe(true);
  });

  it("takes about 35% of seats by default", () => {
    const fraction = takenFraction(createAvailabilitySnapshot(venue, 2026));
    expect(Math.abs(fraction - 0.35)).toBeLessThanOrEqual(0.03);
  });

  it("leaves everything free at occupancy 0", () => {
    const snapshot = createAvailabilitySnapshot(venue, 5, { occupancy: 0 });
    expect(snapshot.every((value) => value === 1)).toBe(true);
  });

  it("takes everything at occupancy 1", () => {
    const snapshot = createAvailabilitySnapshot(venue, 5, { occupancy: 1 });
    expect(snapshot.every((value) => value === 0)).toBe(true);
  });

  it("works with seed 0 and negative seeds", () => {
    const zero = createAvailabilitySnapshot(venue, 0);
    const negative = createAvailabilitySnapshot(venue, -17);
    expect(Math.abs(takenFraction(zero) - 0.35)).toBeLessThanOrEqual(0.03);
    expect(Math.abs(takenFraction(negative) - 0.35)).toBeLessThanOrEqual(0.03);
    expect(zero).not.toEqual(negative);
  });

  it.each([-0.1, 1.1, Number.NaN])("rejects occupancy %s", (occupancy) => {
    expect(() => createAvailabilitySnapshot(venue, 1, { occupancy })).toThrow(AvailabilityError);
  });

  it.each([Number.NaN, Number.POSITIVE_INFINITY])("rejects seed %s", (seed) => {
    expect(() => createAvailabilitySnapshot(venue, seed)).toThrow(AvailabilityError);
  });
});
