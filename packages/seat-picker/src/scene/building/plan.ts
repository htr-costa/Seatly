import { crossings } from "../city/ring";
import type { BowlShape } from "../shape";

/** How far the foot of the outer wall stands behind its top, meters. */
const LEAN = 2.2;
/** The flags beside the way to the main entrance: meters from its middle. */
export const FLAG_ASIDE = 23;
/** Room kept between two things along the wall. */
const APART = 3;
/** Below this height of the wall there is no room for towers, a main entrance or a name. */
const TALL = 24;

export type Gate = { u: number; label: string };

export type MainEntrance = {
  u: number;
  /** Of the half sun, which stands on the ground. */
  radius: number;
  /** Offsets of the front of the vault and of the glass inside it. */
  front: number;
  glass: number;
};

/** The name of the venue: where its middle is and how much room it may take. */
export type NameSign = { u: number; y: number; width: number; height: number };

/** Everything people see of the building from outside, apart from the wall itself. */
export type BuildingPlan = {
  /** The covered walk around the building: height of its deck and offset of its edge. */
  gallery: { y: number; edge: number };
  gate: { width: number; height: number; front: number; glass: number };
  gates: Gate[];
  main: MainEntrance | null;
  signs: NameSign[];
  tower: { radius: number; offset: number; height: number };
  /** Stair towers, one in the middle of each corner. */
  towers: Array<{ u: number }>;
};

/** Offset of the outer wall at a height. */
export function wallOffset(shape: BowlShape, y: number): number {
  return shape.parapet.outer - LEAN * (1 - y / shape.parapet.y);
}

export type Place = (right: number, offset: number, y: number) => [number, number, number];

/** Local frame of a place on the wall, for someone who stands outside and looks at it. */
export function frameAt(shape: BowlShape, u: number): Place {
  const p = shape.outline.point(u, 0);
  const n = shape.outline.normal(u);
  return (right, offset, y) => [
    p.x + n.z * right + n.x * offset,
    y,
    p.z - n.x * right + n.z * offset,
  ];
}

/** Meters along the wall between two places, the short way around. */
export function alongWall(shape: BowlShape, a: number, b: number): number {
  const { outline, parapet } = shape;
  const d = Math.abs(
    outline.arcLength(0, a, parapet.outer) - outline.arcLength(0, b, parapet.outer),
  );
  return Math.min(d, outline.perimeter(parapet.outer) - d);
}

/** Half the length of the flat piece of wall around a place; 0 in a corner. */
function flatHalf(shape: BowlShape, u: number): number {
  const { outline } = shape;
  const total = outline.perimeter(0);
  const n = outline.normal(u);
  const flat = (d: number) =>
    [-d, d].every((side) => {
      const m = outline.normal((u + side / total + 1) % 1);
      return m.x * n.x + m.z * n.z > 1 - 1e-9;
    });
  let d = 0;
  while (d < total / 4 && flat(d + 0.5)) d += 0.5;
  return d;
}

/** The middle of each quarter circle of the outline. */
function corners(shape: BowlShape): number[] {
  const { halfLength, halfWidth, cornerRadius: r } = shape;
  const arc = (r * Math.PI) / 2;
  const [end, side] = [2 * (halfWidth - r), 2 * (halfLength - r)];
  const total = 2 * (end + side) + 4 * arc;
  const first = end / 2 + arc / 2;
  return [
    first,
    first + arc + side,
    first + 2 * arc + side + end,
    first + 3 * arc + 2 * side + end,
  ].map((s) => s / total);
}

/**
 * Where the entrances, the name and the towers are. The ways across the ring road end at a gate,
 * so the fans of the city walk through a door and not into a wall.
 */
export function planBuilding(shape: BowlShape): BuildingPlan {
  const { parapet } = shape;
  const wall = parapet.outer;
  const tall = parapet.y >= TALL;
  const gate = {
    width: 12,
    height: Math.min(9, parapet.y * 0.6),
    front: wall + 5.6,
    glass: wall + 3.8,
  };
  const tower = { radius: 4.4, offset: wall + 2.8, height: parapet.y + 3 };
  const wanted = shape.config.presentation?.entrance?.centerU;
  const main =
    tall && wanted !== undefined
      ? {
          u: wanted,
          radius: Math.min(17, parapet.y * 0.42),
          front: wall + 7,
          glass: wall + 4.4,
        }
      : null;
  const signs: NameSign[] = [];
  if (main) {
    const [low, high] = [main.radius + 3.2, parapet.y - 3.2];
    // Across from the entrance the name is read from the other side of the stadium.
    for (const u of [main.u, (main.u + 0.5) % 1]) {
      const width = 2 * flatHalf(shape, u) * 0.86;
      if (width > 20) signs.push({ u, y: (low + high) / 2, width, height: high - low });
    }
  }
  const free = (u: number, half: number) =>
    !main || alongWall(shape, u, main.u) > main.radius + half + APART;
  const towers = tall
    ? corners(shape)
        .filter((u) => free(u, tower.radius))
        .map((u) => ({ u }))
    : [];
  const ways = crossings(shape)
    .filter((u) => free(u, gate.width / 2))
    .filter((u) =>
      towers.every((t) => alongWall(shape, u, t.u) > tower.radius + gate.width / 2 + APART),
    );
  // Small stadiums have less wall than ways.
  const room = shape.outline.perimeter(wall) / Math.max(ways.length, 1) > gate.width * 1.8;
  const from = main?.u ?? 0;
  const gates = ways
    .filter((_, i) => room || i % 2 === 0)
    .sort((a, b) => ((a - from + 1) % 1) - ((b - from + 1) % 1))
    .map((u, i) => ({ u, label: String.fromCharCode(65 + i) }));
  return {
    gallery: { y: Math.min(6.6, gate.height * 0.72), edge: wall + 3.4 },
    gate,
    gates,
    main,
    signs,
    tower,
    towers,
  };
}
