import {
  createOutline,
  rowHeight,
  rowOffset,
  type Outline,
  type TierConfig,
  type VenueConfig,
} from "@seatly/venue-core";

/** Clearance between the seat floor level and the concrete tread, against z-fighting. */
export const TREAD_DROP = 0.02;
/** Height of the band under the front of an upper ring that carries the LED ribbon. */
export const FASCIA_HEIGHT = 1.5;
const HOSPITALITY_HEIGHT = 2.8;
const HOSPITALITY_DEPTH = 5;
const CONCOURSE_DEPTH = 4;
/** Rings closer than this in height share a wall: nobody could stand in between. */
const MIN_GAP_HEIGHT = 1;
/** Advertising boards: distance from the pitch, less when the stands come closer. */
const BOARD_OFFSET = 4.6;
/** Flat walkway behind the last row of the top ring. */
const BACK_WALK = 1;
const ROOF_CLEARANCE = 6.4;
/** Rise of the roof from its outer to its inner edge. */
const ROOF_RISE = 2.6;
/** The roof reaches this far past the front of the top ring, toward the pitch. */
const ROOF_REACH = 2.5;
const SCOREBOARD = { width: 17, height: 6.2, drop: 0.4 };
const PARAPET_WIDTH = 3.2;
const PARAPET_RISE = 1.4;

/** What fills the space between a ring and the one below it. */
export type Gap = {
  kind: "hospitality" | "concourse";
  /** Open side: under the front of the ring, or behind the rows below when the ring hangs over. */
  front: number;
  back: number;
  floor: number;
  ceiling: number;
};

export type Ring = {
  tier: TierConfig;
  /** Offset of the front edge of the first tread and of the back edge of the last one. */
  front: number;
  back: number;
  /** Floor level of the first and last row. */
  bottom: number;
  top: number;
  /** Lower edge of the front wall. */
  fasciaBottom: number;
  /** Space under this ring; absent for the lowest one and where there is no room for it. */
  gap?: Gap;
};

/**
 * Every dimension the scene derives from the venue config. The renderer reads these instead of
 * venue-specific constants (ADR 0002), so a venue with other rings gets a matching building.
 */
export type BowlShape = {
  config: VenueConfig;
  outline: Outline;
  halfLength: number;
  halfWidth: number;
  cornerRadius: number;
  /** Lowest ring first. */
  rings: Ring[];
  /** Index of the ring whose ribbon shows text; the lowest ring has no ribbon. */
  textRing: number | null;
  /** Distance of the advertising boards from the pitch. */
  boardOffset: number;
  roof: { inner: number; outer: number; innerY: number; outerY: number };
  /** Top of the outer wall. */
  parapet: { inner: number; outer: number; y: number };
  /** Boards hanging from the roof edge over each end: lower edge and size. */
  scoreboard: { y: number; width: number; height: number };
};

export function getBowlShape(config: VenueConfig): BowlShape {
  const tiers = [...config.tiers].sort((a, b) => a.baseHeight - b.baseHeight);
  const hospitality = config.presentation?.hospitality;
  const rings = tiers.map((tier, i): Ring => {
    const half = tier.rowDepth / 2;
    const last = tier.rowCount - 1;
    const front = tier.startOffset - half;
    const bottom = rowHeight(tier, 0);
    const ring: Ring = {
      tier,
      front,
      back: rowOffset(tier, last) + half,
      bottom,
      top: rowHeight(tier, last),
      fasciaBottom: i === 0 ? 0 : bottom - FASCIA_HEIGHT,
    };
    const below = tiers[i - 1];
    if (!below) return ring;
    const belowTop = rowHeight(below, below.rowCount - 1);
    const ceiling = ring.fasciaBottom;
    if (ceiling - belowTop < MIN_GAP_HEIGHT) {
      return { ...ring, fasciaBottom: Math.min(ceiling, belowTop) };
    }
    const isHospitality = hospitality?.tierId === tier.id;
    const open = Math.max(front, rowOffset(below, below.rowCount - 1) + below.rowDepth / 2);
    ring.gap = {
      kind: isHospitality ? "hospitality" : "concourse",
      front: open,
      back: open + (isHospitality ? HOSPITALITY_DEPTH : CONCOURSE_DEPTH),
      floor: isHospitality ? Math.max(belowTop, ceiling - HOSPITALITY_HEIGHT) : belowTop,
      ceiling,
    };
    return ring;
  });
  const boxes = rings.findIndex((r) => r.gap?.kind === "hospitality");
  const top = rings[rings.length - 1]!;
  const outer = top.back + BACK_WALK;
  const outerY = top.top + ROOF_CLEARANCE;
  return {
    config,
    outline: createOutline({ ...config.pitch, cornerRadius: config.cornerRadius }),
    halfLength: config.pitch.length / 2,
    halfWidth: config.pitch.width / 2,
    cornerRadius: config.cornerRadius,
    rings,
    textRing: boxes > 0 ? boxes : rings.length > 1 ? rings.length - 1 : null,
    boardOffset: Math.min(BOARD_OFFSET, rings[0]!.front * 0.6),
    roof: { inner: top.front - ROOF_REACH, outer, innerY: outerY + ROOF_RISE, outerY },
    parapet: { inner: outer, outer: outer + PARAPET_WIDTH, y: outerY + PARAPET_RISE },
    // Above the line from the last row to the opposite one, so the board hides no seat and no grass.
    scoreboard: {
      y: outerY + ROOF_RISE - SCOREBOARD.drop - SCOREBOARD.height,
      width: SCOREBOARD.width,
      height: SCOREBOARD.height,
    },
  };
}

/** Horizontal distance outward from the pitch outline (negative inside). */
export function offsetAt(shape: BowlShape, x: number, z: number): number {
  const r = shape.cornerRadius;
  const qx = Math.abs(x) - (shape.halfLength - r);
  const qz = Math.abs(z) - (shape.halfWidth - r);
  return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - r;
}

/**
 * Perimeter parameters where a swept surface needs a vertex: few on the straights, `perCorner`
 * segments on each quarter circle. The first and last values are 0 and 1.
 */
export function outlineSamples(config: VenueConfig, perCorner: number, perStraight = 1): number[] {
  const r = config.cornerRadius;
  const long = config.pitch.length - 2 * r;
  const short = config.pitch.width - 2 * r;
  const corner = (r * Math.PI) / 2;
  const pieces: Array<[length: number, segments: number]> = [
    [short / 2, perStraight],
    [corner, perCorner],
    [long, 2 * perStraight],
    [corner, perCorner],
    [short, 2 * perStraight],
    [corner, perCorner],
    [long, 2 * perStraight],
    [corner, perCorner],
    [short / 2, perStraight],
  ];
  const total = pieces.reduce((sum, [length]) => sum + length, 0);
  const out = [0];
  let start = 0;
  for (const [length, segments] of pieces) {
    if (length <= 0) continue;
    for (let i = 1; i <= segments; i++) out.push((start + (length * i) / segments) / total);
    start += length;
  }
  out[out.length - 1] = 1;
  return out;
}
