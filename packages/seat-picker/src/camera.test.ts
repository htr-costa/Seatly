import { auroraPark } from "@seatly/venue-core";
import { describe, expect, it } from "vitest";
import { getCameraLimits } from "./camera";
import { getStadiumExtent } from "./structure/geometry";

const dist = (a: number[], b: number[]) => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!);

describe("getCameraLimits", () => {
  const limits = getCameraLimits(auroraPark);

  it("never goes below the horizon", () => {
    expect(limits.maxPolarAngle).toBeLessThanOrEqual(Math.PI / 2);
  });

  it("has a sane distance range", () => {
    expect(limits.minDistance).toBeGreaterThan(0);
    expect(limits.minDistance).toBeLessThan(limits.maxDistance);
  });

  it("starts inside the distance limits", () => {
    const d = dist(limits.initialPosition, limits.target);
    expect(d).toBeGreaterThanOrEqual(limits.minDistance);
    expect(d).toBeLessThanOrEqual(limits.maxDistance);
  });

  it("starts far enough to see the whole stadium, from above", () => {
    const extent = getStadiumExtent(auroraPark);
    const d = dist(limits.initialPosition, limits.target);
    expect(d).toBeGreaterThan(Math.max(extent.halfLength, extent.halfWidth));
    const elevation = Math.asin((limits.initialPosition[1] - limits.target[1]) / d);
    expect(elevation).toBeGreaterThan((35 * Math.PI) / 180);
    expect(elevation).toBeLessThan((60 * Math.PI) / 180);
    // The initial polar angle is itself within the limit.
    expect(Math.PI / 2 - elevation).toBeLessThanOrEqual(limits.maxPolarAngle);
  });

  it("targets the pitch center", () => {
    expect(limits.target[0]).toBe(0);
    expect(limits.target[2]).toBe(0);
  });
});
