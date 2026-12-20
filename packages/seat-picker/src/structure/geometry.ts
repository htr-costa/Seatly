import { createOutline, type Outline, type VenueConfig } from "@seatly/venue-core";
import { BufferGeometry, Float32BufferAttribute } from "three";

/** Points around the perimeter used to sample the outline. */
const SAMPLES = 360;
/** Shell treads sit this far below the seat bottoms to avoid z-fighting. */
const SEAT_CLEARANCE = 0.06;
const ROOF_THICKNESS = 0.5;
const ROOF_CLEARANCE = 8;
const ROOF_OVERHANG = 3;
const ROOF_SLOPE_DROP = 1.5;
const FLOODLIGHT_DISTANCE = 26;
const FLOODLIGHT_HEIGHT_ABOVE_ROOF = 14;
const LINE_HEIGHT = 0.05;
const LINE_WIDTH = 0.25;

/** Cross-section point: meters outward from the outline, and height. */
type Profile = Array<[offset: number, y: number]>;

function outlineOf(config: VenueConfig): Outline {
  return createOutline({ ...config.pitch, cornerRadius: config.cornerRadius });
}

/**
 * Sweeps a cross-section profile once around the closed outline. Each profile
 * segment becomes a quad strip; normals are flat per triangle.
 */
function sweepProfile(outline: Outline, profile: Profile): BufferGeometry {
  const positions: number[] = [];
  for (let s = 0; s < SAMPLES; s++) {
    const u0 = s / SAMPLES;
    const u1 = (s + 1) / SAMPLES;
    for (let k = 0; k < profile.length - 1; k++) {
      const [oa, ya] = profile[k]!;
      const [ob, yb] = profile[k + 1]!;
      const a0 = outline.point(u0, oa);
      const a1 = outline.point(u1, oa);
      const b0 = outline.point(u0, ob);
      const b1 = outline.point(u1, ob);
      positions.push(
        a0.x,
        ya,
        a0.z,
        a1.x,
        ya,
        a1.z,
        b0.x,
        yb,
        b0.z,
        a1.x,
        ya,
        a1.z,
        b1.x,
        yb,
        b1.z,
        b0.x,
        yb,
        b0.z,
      );
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(positions, 3));
  g.computeVertexNormals();
  return g;
}

function tierOf(config: VenueConfig, tierId: string) {
  const tier = config.tiers.find((t) => t.id === tierId);
  if (!tier) throw new RangeError(`Unknown tier "${tierId}"`);
  return tier;
}

/** The tier whose rows are highest above the ground. */
function topTier(config: VenueConfig) {
  return config.tiers.reduce((a, b) =>
    b.baseHeight + b.rowCount * b.rowRise > a.baseHeight + a.rowCount * a.rowRise ? b : a,
  );
}

/**
 * Concrete under a tier: a front wall, one tread per row (just below the seat
 * bottoms) joined by risers, and a back wall down to the ground.
 */
export function buildBowlShellGeometry(config: VenueConfig, tierId: string): BufferGeometry {
  const tier = tierOf(config, tierId);
  const half = tier.rowDepth / 2;
  const profile: Profile = [[tier.startOffset - half, 0]];
  for (let r = 0; r < tier.rowCount; r++) {
    const offset = tier.startOffset + r * tier.rowDepth;
    const y = tier.baseHeight + r * tier.rowRise - SEAT_CLEARANCE;
    profile.push([offset - half, y], [offset + half, y]);
  }
  profile.push([tier.startOffset + (tier.rowCount - 1) * tier.rowDepth + half, 0]);
  return sweepProfile(outlineOf(config), profile);
}

function roofExtent(config: VenueConfig) {
  const tier = topTier(config);
  const lastOffset = tier.startOffset + (tier.rowCount - 1) * tier.rowDepth;
  const topY = tier.baseHeight + (tier.rowCount - 1) * tier.rowRise;
  return {
    inner: tier.startOffset - 1,
    outer: lastOffset + tier.rowDepth / 2 + ROOF_OVERHANG,
    topY: topY + ROOF_CLEARANCE,
  };
}

/** Roof ring over the top tier; slopes slightly down toward the outside. */
export function buildRoofGeometry(config: VenueConfig): BufferGeometry {
  const { inner, outer, topY } = roofExtent(config);
  const yOuter = topY - ROOF_SLOPE_DROP;
  const profile: Profile = [
    [inner, topY],
    [outer, yOuter],
    [outer, yOuter + ROOF_THICKNESS],
    [inner, topY + ROOF_THICKNESS],
    [inner, topY],
  ];
  return sweepProfile(outlineOf(config), profile);
}

/** Four pylon head positions, one outside each corner of the roof. */
export function getFloodlightPositions(config: VenueConfig): Array<[number, number, number]> {
  const { outer, topY } = roofExtent(config);
  const x = config.pitch.length / 2 + outer * 0.5 + FLOODLIGHT_DISTANCE * 0.5;
  const z = config.pitch.width / 2 + outer * 0.5 + FLOODLIGHT_DISTANCE * 0.5;
  const y = topY + ROOF_THICKNESS + FLOODLIGHT_HEIGHT_ABOVE_ROOF;
  return [
    [x, y, z],
    [-x, y, z],
    [-x, y, -z],
    [x, y, -z],
  ];
}

/** Flat ribbons (two triangles per segment) along a polyline on the ground. */
function ribbon(out: number[], pts: Array<[number, number]>) {
  const h = LINE_WIDTH / 2;
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, z0] = pts[i]!;
    const [x1, z1] = pts[i + 1]!;
    const dx = x1 - x0;
    const dz = z1 - z0;
    const len = Math.hypot(dx, dz);
    if (len === 0) continue;
    const nx = (-dz / len) * h;
    const nz = (dx / len) * h;
    const y = LINE_HEIGHT;
    out.push(
      x0 - nx,
      y,
      z0 - nz,
      x0 + nx,
      y,
      z0 + nz,
      x1 + nx,
      y,
      z1 + nz,
      x0 - nx,
      y,
      z0 - nz,
      x1 + nx,
      y,
      z1 + nz,
      x1 - nx,
      y,
      z1 - nz,
    );
  }
}

/** Rectangle whose outer edge is `[x0, x1] x [z0, z2]`, inset by half a line. */
function rect(x0: number, x1: number, z0: number, z1: number): Array<[number, number]> {
  const h = LINE_WIDTH / 2;
  const a = x0 + h;
  const b = x1 - h;
  const c = z0 + h;
  const d = z1 - h;
  return [
    [a, c],
    [b, c],
    [b, d],
    [a, d],
    [a, c],
  ];
}

/** Touchlines, goal lines, halfway line, center circle, penalty and goal areas. */
export function buildPitchLines(config: VenueConfig): BufferGeometry {
  const hx = config.pitch.length / 2;
  const hz = config.pitch.width / 2;
  const out: number[] = [];
  const h = LINE_WIDTH / 2;
  ribbon(out, rect(-hx, hx, -hz, hz));
  ribbon(out, [
    [0, -hz + h],
    [0, hz - h],
  ]);
  const circle: Array<[number, number]> = [];
  for (let i = 0; i <= 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    circle.push([9.15 * Math.cos(a), 9.15 * Math.sin(a)]);
  }
  ribbon(out, circle);
  for (const side of [-1, 1]) {
    const area = (depth: number, halfWidth: number) => {
      const x = side * hx;
      const xin = side * (hx - depth);
      return rect(Math.min(x, xin), Math.max(x, xin), -halfWidth, halfWidth);
    };
    ribbon(out, area(16.5, 20.16));
    ribbon(out, area(5.5, 9.16));
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(out, 3));
  g.computeVertexNormals();
  return g;
}
