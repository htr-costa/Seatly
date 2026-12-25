import { auroraPark, type VenueConfig } from "@seatly/venue-core";
import { describe, expect, it } from "vitest";
import { getQuay, HARBOR, harborLamps, layoutCity } from "./exterior";
import { getBowlShape } from "./shape";

const shape = getBowlShape(auroraPark);
const quay = getQuay(shape)!;
/** Meters from the quay toward the far bank. */
const seaAt = (p: { x: number; z: number }) => p.x * quay.dx + p.z * quay.dz - quay.distance;

describe("harborLamps", () => {
  it("stands on the edge of both banks, never in the water", () => {
    const seas = harborLamps(shape).map(seaAt);
    const near = seas.filter((s) => s < 0);
    const far = seas.filter((s) => s > HARBOR.width);
    expect(near.length).toBeGreaterThan(20);
    expect(far.length).toBeGreaterThan(20);
    expect(near.length + far.length).toBe(seas.length);
    expect(Math.min(...near)).toBeGreaterThan(-5);
    expect(Math.max(...far)).toBeLessThan(HARBOR.width + 5);
  });

  it("keeps clear of the buildings", () => {
    const city = layoutCity(shape);
    for (const lamp of harborLamps(shape)) {
      for (const b of city) {
        const [s, c] = [Math.sin(b.yaw), Math.cos(b.yaw)];
        const [x, z] = [lamp.x - b.x, lamp.z - b.z];
        const inside = Math.abs(x * c - z * s) < b.w / 2 && Math.abs(x * s + z * c) < b.d / 2;
        expect(inside).toBe(false);
      }
    }
  });

  it("spaces the lamps unevenly, without crowding them", () => {
    const along = harborLamps(shape)
      .filter((l) => seaAt(l) < 0)
      .map((l) => l.x * -quay.dz + l.z * quay.dx)
      .sort((a, b) => a - b);
    const gaps = along.slice(1).map((s, i) => s - along[i]!);
    expect(Math.min(...gaps)).toBeGreaterThan(8);
    expect(Math.max(...gaps) - Math.min(...gaps)).toBeGreaterThan(5);
  });

  it("is empty for a venue without a harbor", () => {
    const inland: VenueConfig = {
      ...auroraPark,
      presentation: { ...auroraPark.presentation!, harbor: undefined },
    };
    expect(harborLamps(getBowlShape(inland))).toEqual([]);
  });
});
