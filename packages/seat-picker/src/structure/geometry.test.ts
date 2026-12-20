import { auroraPark, createOutline, type VenueConfig } from "@seatly/venue-core";
import { Box3, type BufferGeometry } from "three";
import { describe, expect, it } from "vitest";
import {
  buildBowlShellGeometry,
  buildPitchLines,
  buildRoofGeometry,
  getFloodlightPositions,
} from "./geometry";

const config: VenueConfig = auroraPark;
const { length, width } = config.pitch;

function box(g: BufferGeometry): Box3 {
  g.computeBoundingBox();
  return g.boundingBox!.clone();
}

function expectFinite(g: BufferGeometry): void {
  const a = g.getAttribute("position")!.array;
  expect(a.length).toBeGreaterThan(0);
  for (let i = 0; i < a.length; i++) expect(Number.isFinite(a[i])).toBe(true);
}

describe("stadium structure geometry", () => {
  const lower = config.tiers.find((t) => t.id === "lower")!;
  const upper = config.tiers.find((t) => t.id === "upper")!;
  const outline = createOutline({ length, width, cornerRadius: config.cornerRadius });

  it("returns non-empty, finite geometry from every builder", () => {
    for (const g of [
      buildBowlShellGeometry(config, "lower"),
      buildBowlShellGeometry(config, "upper"),
      buildRoofGeometry(config),
      buildPitchLines(config),
    ]) {
      expectFinite(g);
    }
  });

  it("lower shell covers the last row outline and stays out of the pitch", () => {
    const b = box(buildBowlShellGeometry(config, "lower"));
    const lastOffset = lower.startOffset + (lower.rowCount - 1) * lower.rowDepth;
    const pts = [0, 0.25, 0.5, 0.75].map((u) => outline.point(u, lastOffset));
    const reachX = Math.max(...pts.map((p) => Math.abs(p.x)));
    const reachZ = Math.max(...pts.map((p) => Math.abs(p.z)));
    expect(b.max.x).toBeGreaterThanOrEqual(reachX - 1);
    expect(b.max.z).toBeGreaterThanOrEqual(reachZ - 1);
    expect(b.min.x).toBeLessThanOrEqual(-reachX + 1);
    expect(b.min.z).toBeLessThanOrEqual(-reachZ + 1);
    // Inner edge: every vertex lies outside the pitch rectangle.
    const a = buildBowlShellGeometry(config, "lower").getAttribute("position")!;
    for (let i = 0; i < a.count; i++) {
      const inside = Math.abs(a.getX(i)) < length / 2 && Math.abs(a.getZ(i)) < width / 2;
      expect(inside).toBe(false);
    }
  });

  it("throws for an unknown tier", () => {
    expect(() => buildBowlShellGeometry(config, "nope")).toThrow(/nope/);
  });

  it("roof sits above the highest upper tier row", () => {
    const topY = upper.baseHeight + (upper.rowCount - 1) * upper.rowRise;
    expect(box(buildRoofGeometry(config)).min.y).toBeGreaterThan(topY);
  });

  it("roof is a canopy over only the outer part of the upper tier", () => {
    const b = box(buildRoofGeometry(config));
    const a = buildRoofGeometry(config).getAttribute("position")!;
    let minOffsetX = Infinity;
    for (let i = 0; i < a.count; i++) {
      // On the east straight (z near 0) |x| - length/2 is the outline offset.
      if (Math.abs(a.getZ(i)) < 1)
        minOffsetX = Math.min(minOffsetX, Math.abs(a.getX(i)) - length / 2);
    }
    expect(b.min.y).toBeGreaterThan(0);
    expect(minOffsetX).toBeGreaterThan(upper.startOffset);
  });

  it("places four floodlights, one per quadrant, outside the pitch above the roof", () => {
    const roofTop = box(buildRoofGeometry(config)).max.y;
    const lights = getFloodlightPositions(config);
    const upperLast = upper.startOffset + (upper.rowCount - 1) * upper.rowDepth;
    const roofOuter = upperLast + upper.rowDepth / 2 + 3; // matches the 3 m overhang
    expect(lights).toHaveLength(4);
    const quadrants = new Set(lights.map(([x, , z]) => `${Math.sign(x)},${Math.sign(z)}`));
    expect(quadrants.size).toBe(4);
    for (const [x, y, z] of lights) {
      // Beyond the roof's outer edge along both axes (conservative for the corner arcs).
      expect(Math.abs(x)).toBeGreaterThan(length / 2 + roofOuter);
      expect(Math.abs(z)).toBeGreaterThan(width / 2 + roofOuter);
      expect(y).toBeGreaterThan(roofTop);
      expect([x, y, z].every(Number.isFinite)).toBe(true);
    }
  });

  it("keeps pitch lines inside the 105 x 68 m pitch", () => {
    const b = box(buildPitchLines(config));
    const tol = 0.3;
    expect(b.max.x).toBeLessThanOrEqual(length / 2 + tol);
    expect(b.min.x).toBeGreaterThanOrEqual(-length / 2 - tol);
    expect(b.max.z).toBeLessThanOrEqual(width / 2 + tol);
    expect(b.min.z).toBeGreaterThanOrEqual(-width / 2 - tol);
    expect(b.max.x).toBeGreaterThan(length / 2 - tol);
  });
});
