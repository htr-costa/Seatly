import { auroraPark, type VenueConfig } from "@seatly/venue-core";
import { describe, expect, it } from "vitest";
import { getBowlShape } from "../shape";
import { harborLamps } from "./harbor";
import { getQuay, HARBOR, planCity } from "./plan";

const shape = getBowlShape(auroraPark);
const quay = getQuay(shape)!;
/** Meters from the quay toward the far bank, and along the bank. */
const seaAt = (p: { x: number; z: number }) => p.x * quay.dx + p.z * quay.dz - quay.distance;
const alongAt = (p: { x: number; z: number }) => p.z * quay.dx - p.x * quay.dz;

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

  it("keeps clear of the buildings and the trees", () => {
    const { volumes, trees } = planCity(shape);
    for (const lamp of harborLamps(shape)) {
      const [p, q] = [alongAt(lamp), seaAt(lamp) + quay.distance];
      const house = volumes.find((v) => Math.abs(p - v.p) < v.w / 2 && Math.abs(q - v.q) < v.d / 2);
      const tree = trees.find((t) => Math.hypot(p - t.p, q - t.q) <= t.size);
      expect([house, tree]).toEqual([undefined, undefined]);
    }
  });

  it("spaces the lamps unevenly, without crowding them", () => {
    const along = harborLamps(shape)
      .filter((l) => seaAt(l) < 0)
      .map(alongAt)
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
