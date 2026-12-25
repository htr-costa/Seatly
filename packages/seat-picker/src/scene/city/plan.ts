import { offsetAt, type BowlShape } from "../shape";
import { drive, type Run, type Signal, type Slot } from "./signals";

/**
 * The plan of the city around the stadium: where the streets run and what stands between them.
 * Pure data, deterministic, and the only source for both the ground and the buildings, so a
 * street can never cross a house. Meters throughout; `p` runs along the bank of the harbor and
 * `q` toward the water, with the center of the pitch at the origin.
 */

export const CITY_RADIUS = 820;
export const PLAZA_WIDTH = 52;
/** Ring road, meters outside the square: planted verge, asphalt and sidewalk end here. */
export const RING = { verge: 4, road: 18, walk: 21 } as const;
/** Half the width of the asphalt between two blocks. */
const STREET = 6.5;
const AVENUE = 11.5;
const BOULEVARD = 9;
/** Half the width of the planted strip in the middle of an avenue. */
export const MEDIAN = 2;
/** From the curb to the walls. */
export const SIDEWALK = 3;
/** Walk between the boulevard and the water, on both banks. */
export const PROMENADE = 16;
/** Distance from the square to the quay, and from there to the far bank. */
export const HARBOR = { margin: 2 * BOULEVARD + PROMENADE, width: 260 } as const;
/** Promenade lamps along both banks: average spacing and distance from the water. */
export const BANK_LAMPS = { spacing: 24, setback: 3, phase: 57 } as const;
export const BRIDGE = { p: -250, half: AVENUE, rise: 5 } as const;
/** Nothing this close to the stadium may compete with it. */
export const STADIUM_VICINITY = { radius: 380, height: 28 } as const;
/** Paths of a park: radius of the round one as a share of the block, and half their width. */
export const PARK = { round: 0.27, path: 1.5 } as const;

/** Buildings and trees end where the night has swallowed most of them. */
const BUILT_RADIUS = 730;
const TREE_RADIUS = 430;
const TRAFFIC_RADIUS = 640;
const FLOOR = 3.2;
/** Turn of the street grid. */
const CITY_YAW = 0.42;
/** Avenues toward the water; the one at the bridge crosses it. */
const AVENUES = [-690, -470, BRIDGE.p, 0, 235, 455, 680];
const LANES = {
  avenue: [4, 7.2],
  boulevard: [1.9, 5.1],
  street: [2],
  /** Distance from the inner edge of the ring road. */
  ring: [5.9, 9, 13, 16.1],
} as const;

export type Rect = { p0: number; p1: number; q0: number; q1: number };
/** World direction of `q`. */
export type Frame = { dx: number; dz: number };
/** Straight quay: `x * dx + z * dz` grows toward the water. */
export type Quay = Frame & { distance: number };

export const CELL_KINDS = [
  "homes",
  "slabs",
  "towers",
  "works",
  "park",
  "square",
  "parking",
  "courts",
  "quay",
] as const;
export type CellKind = (typeof CELL_KINDS)[number];

/** A block with its half of the streets around it. Cells tile the ground. */
export type Cell = Rect & {
  kind: CellKind;
  /** Half widths of the streets at p0, p1, q0 and q1. */
  streets: readonly [number, number, number, number];
  seed: number;
};

export const USES = ["homes", "offices", "works", "church", "hall", "flats"] as const;
export type Use = (typeof USES)[number];
/** Bits of `Volume.fronts`: sides that face a street. */
export const FRONT = { p0: 1, p1: 2, q0: 4, q1: 8 } as const;

/** A box with an optional gable roof. */
export type Volume = {
  p: number;
  q: number;
  /** Extent along p and q. */
  w: number;
  d: number;
  /** Height of the bottom: 0, or the roof it stands on. */
  base: number;
  h: number;
  /** Height of the gable over the walls; 0 is a flat roof. */
  ridge: number;
  /** Direction of the ridge. */
  along: "p" | "q";
  use: Use;
  fronts: number;
  seed: number;
};

export type Tree = { p: number; q: number; size: number; seed: number };

/** Side streets and the ring road have no lights: their cars follow each other at one speed. */
type Traffic = { length: number; speed: number; cars: number[] };
export type Lane = Traffic & { p: number; q: number; dp: number; dq: number };
/** `way` 1 runs clockwise seen from above. */
export type RingLane = Traffic & { offset: number; way: 1 | -1 };

export type City = {
  frame: Frame;
  /** Where the water begins and ends, along q. */
  harbor: { near: number; far: number } | null;
  cells: Cell[];
  volumes: Volume[];
  trees: Tree[];
  lanes: Lane[];
  ringLanes: RingLane[];
  /** Traffic lights of the wide streets, and the cars between them. */
  signals: Signal[];
  slots: Slot[];
};

type Random = () => number;

/** Deterministic pseudo-random numbers (mulberry32), so the city is the same on every visit. */
export function random(seed: number): Random {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(Math.max((x - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
};

/** The street directions, as world directions. */
const AXES: readonly Frame[] = (() => {
  const [s, c] = [Math.sin(CITY_YAW), Math.cos(CITY_YAW)];
  return [
    { dx: c, dz: -s },
    { dx: s, dz: c },
    { dx: -c, dz: s },
    { dx: -s, dz: -c },
  ];
})();

/** The street direction closest to the side of the bowl that faces the water. */
export function getQuay(shape: BowlShape): Quay | null {
  const side = shape.config.presentation?.harbor?.centerU;
  if (side === undefined) return null;
  const n = shape.outline.normal(side);
  const { dx, dz } = AXES.reduce((a, b) =>
    b.dx * n.x + b.dz * n.z > a.dx * n.x + a.dz * n.z ? b : a,
  );
  const r = shape.cornerRadius;
  // How far the square reaches in that direction.
  const reach =
    Math.abs(dx) * (shape.halfLength - r) +
    Math.abs(dz) * (shape.halfWidth - r) +
    r +
    shape.parapet.outer +
    PLAZA_WIDTH;
  return { dx, dz, distance: reach + HARBOR.margin };
}

export const worldPoint = (f: Frame, p: number, q: number) => ({
  x: f.dx * q - f.dz * p,
  z: f.dz * q + f.dx * p,
});

/** The ground between the curbs of a cell. */
export const blockOf = (c: Cell): Rect => ({
  p0: c.p0 + c.streets[0],
  p1: c.p1 - c.streets[1],
  q0: c.q0 + c.streets[2],
  q1: c.q1 - c.streets[3],
});

const inset = (r: Rect, by: number): Rect => ({
  p0: r.p0 + by,
  p1: r.p1 - by,
  q0: r.q0 + by,
  q1: r.q1 - by,
});
/** Lower edges belong to a rectangle, upper ones to its neighbor. */
const contains = (r: Rect, p: number, q: number, margin = 0) =>
  p >= r.p0 - margin && p < r.p1 + margin && q >= r.q0 - margin && q < r.q1 + margin;
const middle = (r: Rect) => ({ p: (r.p0 + r.p1) / 2, q: (r.q0 + r.q1) / 2 });
const footprint = (v: Volume): Rect => ({
  p0: v.p - v.w / 2,
  p1: v.p + v.w / 2,
  q0: v.q - v.d / 2,
  q1: v.q + v.d / 2,
});

/** A street between two rows or columns of blocks. */
type Line = { at: number; half: number };
type Row = Rect & { lo: number; hi: number; band: number };

/** Rows of blocks from the line `from` in the direction `way`; every third street is an avenue. */
function rowsFrom(from: Line, way: 1 | -1, firstBand: number, rnd: Random): Row[] {
  const rows: Row[] = [];
  let line = from;
  for (let i = 0; Math.abs(line.at) < CITY_RADIUS; i++) {
    const half = i % 3 === 2 ? AVENUE : STREET;
    const depth = 42 + 14 * rnd();
    const next = { at: line.at + way * (line.half + depth + half), half };
    const [lo, hi] = way > 0 ? [line, next] : [next, line];
    const band = firstBand + Math.floor(i / 3);
    rows.push({ p0: 0, p1: 0, q0: lo.at, q1: hi.at, lo: lo.half, hi: hi.half, band });
    line = next;
  }
  return rows;
}

/** The avenues, and between them streets that differ in every band of blocks. */
function columns(rnd: Random): Line[] {
  const edge = CITY_RADIUS + 40;
  const stops = [-edge, ...AVENUES, edge];
  const lines: Line[] = [{ at: -edge, half: STREET }];
  for (let k = 1; k < stops.length; k++) {
    const [a, b] = [stops[k - 1]!, stops[k]!];
    const count = Math.max(1, Math.round((b - a) / 74));
    for (let i = 1; i < count; i++) {
      lines.push({ at: a + ((b - a) * (i + 0.22 * (rnd() - 0.5))) / count, half: STREET });
    }
    lines.push({ at: b, half: AVENUES.includes(b) ? AVENUE : STREET });
  }
  return lines;
}

/** What to build where it is seen first; the angle is counted from `p` toward the water. */
const WISHES: ReadonlyArray<{ kind: CellKind; angle: number; out: number }> = [
  { kind: "square", angle: 150, out: 45 },
  { kind: "courts", angle: 187, out: 38 },
  { kind: "park", angle: 22, out: 40 },
  { kind: "parking", angle: 226, out: 30 },
  { kind: "parking", angle: 318, out: 30 },
  { kind: "courts", angle: 345, out: 45 },
  { kind: "park", angle: 262, out: 60 },
  { kind: "park", angle: 130, out: 150 },
];

/** Cuts a length into about `target` long pieces of uneven size. */
function split(from: number, to: number, target: number, rnd: Random): Array<[number, number]> {
  const n = Math.max(1, Math.round((to - from) / target));
  const cuts = Array.from({ length: n + 1 }, (_, i) =>
    i === 0 || i === n ? i / n : (i + 0.3 * (rnd() - 0.5)) / n,
  );
  return cuts.slice(1).map((c, i) => [from + (to - from) * cuts[i]!, from + (to - from) * c]);
}

type Style = {
  use: Use;
  floors: () => number;
  gabled: boolean;
  /** Length of a house along the street. */
  target: number;
};

const volume = (r: Rect, v: Partial<Volume> & { h: number; seed: number }): Volume => ({
  ...middle(r),
  w: r.p1 - r.p0,
  d: r.q1 - r.q0,
  base: 0,
  ridge: 0,
  along: "p",
  use: "homes",
  fronts: 0,
  ...v,
});

/** Houses along all four sides of a lot, around a courtyard. */
function perimeter(lot: Rect, style: Style, rnd: Random): Volume[] {
  const depth = 10.5 + 2 * rnd();
  const out: Volume[] = [];
  const house = (r: Rect, along: "p" | "q", fronts: number) => {
    const h = style.floors() * FLOOR + 1;
    const ridge = style.gabled ? depth * (0.3 + 0.06 * rnd()) : 0;
    out.push(volume(r, { h, ridge, along, fronts, use: style.use, seed: rnd() }));
  };
  for (const side of ["q0", "q1"] as const) {
    const [q0, q1] = side === "q0" ? [lot.q0, lot.q0 + depth] : [lot.q1 - depth, lot.q1];
    const pieces = split(lot.p0, lot.p1, style.target, rnd);
    pieces.forEach(([p0, p1], i) => {
      const ends = (i === 0 ? FRONT.p0 : 0) | (i === pieces.length - 1 ? FRONT.p1 : 0);
      house({ p0, p1, q0, q1 }, "p", FRONT[side] | ends);
    });
  }
  for (const side of ["p0", "p1"] as const) {
    const [p0, p1] = side === "p0" ? [lot.p0, lot.p0 + depth] : [lot.p1 - depth, lot.p1];
    for (const [q0, q1] of split(lot.q0 + depth, lot.q1 - depth, style.target, rnd)) {
      house({ p0, p1, q0, q1 }, "q", FRONT[side]);
    }
  }
  return out;
}

const ALL_FRONTS = FRONT.p0 | FRONT.p1 | FRONT.q0 | FRONT.q1;

function buildings(cell: Cell, rnd: Random, far: boolean, front: boolean): Volume[] {
  const block = blockOf(cell);
  const lot = inset(block, SIDEWALK);
  const at = middle(lot);
  const r = Math.hypot(at.p, at.q);
  const near = r < STADIUM_VICINITY.radius + 50;
  // The city grows with the distance from the stadium.
  const grown = smoothstep(200, 460, r);
  const usual = 3 + 2.5 * grown + rnd() * (1.5 + 2 * grown);
  const tallest = Math.floor((STADIUM_VICINITY.height - 5.5) / FLOOR);
  const floors = () => {
    const n = Math.round(usual + 2.2 * (rnd() - 0.5));
    return Math.max(2, near ? Math.min(n, tallest) : n);
  };
  const [w, d] = [lot.p1 - lot.p0, lot.q1 - lot.q0];
  switch (cell.kind) {
    case "homes": {
      // Narrow houses with gables line the far bank; elsewhere they grow with the distance.
      const old = front || rnd() < 0.5;
      const target = front ? 12 : r < 480 ? 19 : 34;
      const out = perimeter(lot, { use: "homes", floors, gabled: old, target }, rnd);
      if (r > TREE_RADIUS) return out;
      // Some flat roofs carry one more floor, set back from the street.
      const attics = out.filter((v) => v.ridge === 0 && v.w > 14 && rnd() < 0.45);
      return out.concat(
        attics.map((v) => ({ ...v, base: v.h, h: 3, w: v.w - 5, d: v.d - 5, fronts: 0 })),
      );
    }
    case "slabs": {
      const count = Math.max(2, Math.round(w / 25));
      return Array.from({ length: count }, (_, i) => {
        const p = lot.p0 + (w * (i + 0.5)) / count;
        const h = (floors() + 2) * FLOOR;
        const slab = { p0: p - 6, p1: p + 6, q0: lot.q0 + 2, q1: lot.q1 - 2 };
        const fronts = FRONT.q0 | FRONT.q1;
        const height = near ? Math.min(h, 25) : h;
        return volume(slab, { h: height, fronts, seed: rnd(), along: "q", use: "flats" });
      });
    }
    case "towers": {
      const podium = volume(inset(lot, 2), {
        h: 7 + 3 * rnd(),
        use: "offices",
        fronts: ALL_FRONTS,
        seed: rnd(),
      });
      const count = w > 52 && rnd() < 0.6 ? 2 : 1;
      const side = Math.min(17 + 6 * rnd(), d - 14, w / count - 8);
      const towers = Array.from({ length: count }, (_, i) => {
        const p = lot.p0 + (w * (i + 0.5)) / count + 2 * (rnd() - 0.5);
        const q = at.q + 4 * (rnd() - 0.5);
        const foot = { p0: p - side / 2, p1: p + side / 2, q0: q - side / 2, q1: q + side / 2 };
        const h = 28 + (far ? 46 : 30) * rnd();
        return volume(foot, { base: podium.h, h, use: "offices", seed: rnd() });
      });
      return [podium, ...towers];
    }
    case "works": {
      const count = Math.max(2, Math.round(w / 24));
      return Array.from({ length: count }, (_, i) => {
        const p0 = lot.p0 + (w * i) / count;
        const shed = { p0, p1: p0 + w / count - 3, q0: lot.q0 + 6, q1: lot.q1 - 4 };
        const look = { ridge: 2.6, along: "q", use: "works", fronts: ALL_FRONTS } as const;
        return volume(shed, { h: 7 + 2 * rnd(), seed: rnd(), ...look });
      });
    }
    case "square": {
      const nave = { p0: at.p - 6, p1: at.p + 6, q0: at.q - 9, q1: at.q + 15 };
      const tower = { p0: at.p - 3.2, p1: at.p + 3.2, q0: at.q - 15.4, q1: at.q - 9 };
      const church = { use: "church", fronts: ALL_FRONTS, along: "q" } as const;
      return [
        volume(nave, { h: 10, ridge: 6, seed: 0.2, ...church }),
        volume(tower, { h: 19, ridge: 8, seed: 0.7, ...church }),
      ];
    }
    case "park": {
      const pavilion = { p0: at.p - 3.5, p1: at.p + 3.5, q0: at.q - 3.5, q1: at.q + 3.5 };
      return [volume(pavilion, { h: 3.4, ridge: 1.8, use: "hall", fronts: ALL_FRONTS, seed: 0.5 })];
    }
    default:
      return [];
  }
}

/** Positions of the cars on a lane, with uneven gaps of `gap` meters on average. */
function cars(length: number, gap: number, rnd: Random): number[] {
  const out: number[] = [];
  for (let s = rnd() * gap; s < length; s += 9 - (gap - 9) * Math.log(1 - 0.95 * rnd())) {
    out.push(s);
  }
  // The lane is a loop: the last car keeps its distance from the first one.
  while (out.length > 1 && length - out.at(-1)! + out[0]! < 9) out.pop();
  return out;
}

export function planCity(shape: BowlShape): City {
  const quay = getQuay(shape);
  const frame: Frame = quay ? { dx: quay.dx, dz: quay.dz } : AXES[0]!;
  const harbor = quay && { near: quay.distance, far: quay.distance + HARBOR.width };
  const square = shape.parapet.outer + PLAZA_WIDTH;
  /** Meters outside the square. */
  const outside = (p: number, q: number) => {
    const w = worldPoint(frame, p, q);
    return offsetAt(shape, w.x, w.z) - square;
  };
  /** Whether a rectangle is so far away that nothing of it can be within `limit`. */
  const clear = (r: Rect, limit: number) => {
    const m = middle(r);
    return outside(m.p, m.q) - Math.hypot(r.p1 - r.p0, r.q1 - r.q0) / 2 > limit;
  };

  // The streets: rows of blocks along the bank, in bands between avenues.
  const rnd = random(20270320);
  const quays: Row[] = [];
  const rows: Row[] = [];
  if (harbor) {
    const near = { at: harbor.near - PROMENADE - BOULEVARD, half: BOULEVARD };
    const far = { at: harbor.far + PROMENADE + BOULEVARD, half: BOULEVARD };
    const strip = { p0: 0, p1: 0, band: -1 };
    quays.push({ ...strip, q0: near.at, q1: harbor.near, lo: near.half, hi: 0 });
    quays.push({ ...strip, q0: harbor.far, q1: far.at, lo: 0, hi: far.half });
    rows.push(...rowsFrom(near, -1, 0, rnd), ...rowsFrom(far, 1, 100, rnd));
  } else {
    rows.push(...rowsFrom({ at: CITY_RADIUS - 1, half: STREET }, -1, 0, rnd));
  }

  const cells: Cell[] = [];
  const addCell = (r: Rect, streets: Cell["streets"], kind: CellKind) => {
    const m = middle(r);
    const corners = [r.p0, r.p1].flatMap((p) => [r.q0, r.q1].map((q) => outside(p, q)));
    // The offset is convex, so a cell with its corners under the ring road is all under it.
    if (Math.hypot(m.p, m.q) > CITY_RADIUS || Math.max(...corners) < RING.road) return;
    cells.push({ ...r, streets, kind, seed: rnd() });
  };
  const streetsOf = new Map<number, Line[]>();
  for (const row of rows) {
    const lines = streetsOf.get(row.band) ?? columns(rnd);
    streetsOf.set(row.band, lines);
    for (let k = 1; k < lines.length; k++) {
      const [a, b] = [lines[k - 1]!, lines[k]!];
      const rect = { p0: a.at, p1: b.at, q0: row.q0, q1: row.q1 };
      addCell(rect, [a.half, b.half, row.lo, row.hi], "homes");
    }
  }
  for (const row of quays) {
    const stops = [-CITY_RADIUS - 40, ...AVENUES, CITY_RADIUS + 40];
    for (let k = 1; k < stops.length; k++) {
      const rect = { p0: stops[k - 1]!, p1: stops[k]!, q0: row.q0, q1: row.q1 };
      addCell(rect, [0, 0, row.lo, row.hi], "quay");
    }
  }

  // What the blocks are used for. The ring road cuts some: `free` is the share it leaves.
  const free = new Map<Cell, number>();
  const blocks = cells.filter((c) => c.kind !== "quay");
  for (const c of blocks) {
    const b = blockOf(c);
    if (clear(b, RING.walk + 1)) {
      free.set(c, 1);
      continue;
    }
    let count = 0;
    for (let i = 0; i < 81; i++) {
      const p = b.p0 + ((b.p1 - b.p0) * ((i % 9) + 0.5)) / 9;
      const q = b.q0 + ((b.q1 - b.q0) * (Math.floor(i / 9) + 0.5)) / 9;
      if (outside(p, q) > RING.walk + 1) count++;
    }
    free.set(c, count / 81);
  }
  const wished = new Set<Cell>();
  for (const wish of WISHES) {
    const [c, s] = [Math.cos((wish.angle * Math.PI) / 180), Math.sin((wish.angle * Math.PI) / 180)];
    let reach = 0;
    while (outside(reach * c, reach * s) < RING.walk + wish.out) reach += 2;
    let best: Cell | null = null;
    let least = Infinity;
    for (const cell of blocks) {
      const m = middle(cell);
      const distance = Math.hypot(m.p - reach * c, m.q - reach * s);
      const fits = wish.kind === "parking" ? 0.5 : 0.97;
      if (distance < least && !wished.has(cell) && free.get(cell)! >= fits) {
        [best, least] = [cell, distance];
      }
    }
    if (!best) continue;
    best.kind = wish.kind;
    wished.add(best);
  }
  for (const c of blocks) {
    if (wished.has(c)) continue;
    const m = middle(c);
    const r = Math.hypot(m.p, m.q);
    const roll = rnd();
    const across = harbor !== null && m.q > harbor.far;
    if (free.get(c)! < 0.42) c.kind = roll < 0.4 && free.get(c)! > 0.2 ? "parking" : "park";
    else if (across && c.q0 < harbor.far + 40) c.kind = roll < 0.62 ? "homes" : "towers";
    else if (across && m.q < harbor.far + 170) c.kind = roll < 0.7 ? "towers" : "slabs";
    else if (harbor && !across && m.q > harbor.near - 100 && Math.abs(m.p) > 480) c.kind = "works";
    else if (r < STADIUM_VICINITY.radius + 50) {
      c.kind = roll < 0.05 ? "park" : roll < 0.15 ? "slabs" : "homes";
    } else c.kind = roll < 0.05 ? "park" : roll < 0.24 ? "slabs" : roll < 0.42 ? "towers" : "homes";
  }

  const built = new Map<Cell, Volume[]>();
  for (const c of blocks) {
    const m = middle(c);
    if (Math.hypot(m.p, m.q) > BUILT_RADIUS) continue;
    const own = random(Math.floor(c.seed * 1e9));
    const stands = (v: Volume) => {
      if (clear(footprint(v), RING.walk + 1.5)) return true;
      for (let i = 0; i <= 8; i++) {
        const [a, b] = [((i / 8) * 2 - 1) * (v.w / 2), ((i / 8) * 2 - 1) * (v.d / 2)];
        for (const s of [-1, 1]) {
          if (outside(v.p + a, v.q + (s * v.d) / 2) < RING.walk + 1.5) return false;
          if (outside(v.p + (s * v.w) / 2, v.q + b) < RING.walk + 1.5) return false;
        }
      }
      return true;
    };
    const across = harbor !== null && m.q > harbor.far;
    const front = across && c.q0 < harbor.far + 40;
    const kept = buildings(c, own, across, front).filter(stands);
    // An upper part goes together with the house that carries it.
    const carried = (v: Volume) =>
      kept.some((u) => u.base === 0 && u.h === v.base && contains(footprint(u), v.p, v.q));
    built.set(
      c,
      kept.filter((v) => v.base === 0 || carried(v)),
    );
  }

  return {
    frame,
    harbor,
    cells,
    volumes: [...built.values()].flat(),
    trees: plantTrees(cells, built, harbor, { outside, clear }, shape),
    ...trafficOf(rows, streetsOf, harbor, outside, shape),
  };
}

type Distances = {
  outside: (p: number, q: number) => number;
  clear: (r: Rect, limit: number) => boolean;
};

function plantTrees(
  cells: readonly Cell[],
  built: ReadonlyMap<Cell, readonly Volume[]>,
  harbor: City["harbor"],
  { outside, clear }: Distances,
  shape: BowlShape,
): Tree[] {
  const rnd = random(515);
  const trees: Tree[] = [];
  const tree = (p: number, q: number, size: number) => {
    if (Math.hypot(p, q) < TREE_RADIUS)
      trees.push({ p, q, size: size * (0.8 + 0.4 * rnd()), seed: rnd() });
  };
  const isFree = (p: number, q: number, near: readonly Volume[]) =>
    !near.some((v) => Math.abs(p - v.p) < v.w / 2 + 1 && Math.abs(q - v.q) < v.d / 2 + 1);

  for (const c of cells) {
    const m = middle(c);
    if (Math.hypot(m.p, m.q) > TREE_RADIUS + 60) continue;
    const b = blockOf(c);
    const own = (built.get(c) ?? []).filter((v) => v.base === 0);
    const far = clear(c, RING.walk + 1);
    /** Trees every `step` meters on a line that both neighbors leave free. */
    const row = (
      from: number,
      to: number,
      step: number,
      point: (s: number) => [number, number],
    ) => {
      for (let s = Math.ceil(from / step) * step; s < to; s += step) {
        const [p, q] = point(s);
        if (far || outside(p, q) > RING.walk - 1.2) tree(p, q, 2);
      }
    };
    /** Room for a tree away from the ring road and the houses. */
    const room = (p: number, q: number) =>
      (far || outside(p, q) >= RING.walk + 1) && isFree(p, q, own);
    if (c.kind === "quay") {
      // The promenade: one row, open at the bridge.
      const q = harbor && m.q < harbor.near ? harbor.near - 11.5 : harbor!.far + 11.5;
      for (let p = Math.ceil(c.p0 / 10) * 10; p < c.p1; p += 10) {
        if (Math.abs(p - BRIDGE.p) > BRIDGE.half + 4) tree(p, q, 2.1);
      }
      continue;
    }
    // Along the curbs of the wide streets, clear of the corners.
    const [p0, p1, q0, q1] = c.streets;
    const curb = 1.5;
    if (p0 > STREET) row(b.q0 + 5, b.q1 - 5, 9, (s) => [b.p0 + curb, s]);
    if (p1 > STREET) row(b.q0 + 5, b.q1 - 5, 9, (s) => [b.p1 - curb, s]);
    if (q0 > STREET) row(b.p0 + 5, b.p1 - 5, 9, (s) => [s, b.q0 + curb]);
    if (q1 > STREET) row(b.p0 + 5, b.p1 - 5, 9, (s) => [s, b.q1 - curb]);
    // On the median of the avenues, which stops before the crossings on either side.
    if (p1 === AVENUE) row(b.q0 + 4, b.q1 - 4, 9, (s) => [c.p1, s + 4.5 > b.q1 - 4 ? s : s + 4.5]);
    if (q1 === AVENUE) {
      const next = cells.filter((o) => contains(o, o.p0, c.q1 + 1));
      row(b.p0 + 4, b.p1 - 4, 9, (s) => {
        const above = next.find((o) => contains(o, s, c.q1 + 1));
        const clear = above && contains(blockOf(above), s, middle(blockOf(above)).q, -4);
        return [clear ? s : Infinity, c.q1];
      });
    }

    const lot = inset(b, SIDEWALK + 1);
    const [w, d] = [lot.p1 - lot.p0, lot.q1 - lot.q0];
    if (c.kind === "park") {
      const round = PARK.round * Math.min(b.p1 - b.p0, b.q1 - b.q0);
      const placed: Array<[number, number]> = [];
      for (let i = 0; i < 160 && placed.length < 52; i++) {
        const [p, q] = [lot.p0 + w * rnd(), lot.q0 + d * rnd()];
        const [dp, dq] = [p - m.p, q - m.q];
        const [bp, bq] = [p - (b.p0 + b.p1) / 2, q - (b.q0 + b.q1) / 2];
        const slope = (b.q1 - b.q0) / (b.p1 - b.p0);
        const toDiagonal = Math.abs(Math.abs(bq) - Math.abs(bp) * slope) / Math.hypot(1, slope);
        const toRound = Math.abs(Math.hypot(bp, bq) - round);
        if (Math.min(toDiagonal, toRound) < PARK.path + 1.2) continue;
        if (!room(p, q)) continue;
        if (placed.some(([a, b2]) => Math.hypot(a - dp, b2 - dq) < 3.9)) continue;
        placed.push([dp, dq]);
        tree(p, q, 2.6);
      }
    } else if (c.kind === "square") {
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * 2 * Math.PI;
        const [p, q] = [m.p + w * 0.43 * Math.cos(a), m.q + d * 0.43 * Math.sin(a)];
        if (isFree(p, q, own)) tree(p, q, 2);
      }
    } else if (c.kind === "homes" || c.kind === "slabs") {
      const wanted = own.length < 7 ? 15 : 5;
      for (let i = 0, count = 0; i < 70 && count < wanted; i++) {
        const [p, q] = [lot.p0 + w * rnd(), lot.q0 + d * rnd()];
        if (!room(p, q)) continue;
        tree(p, q, 2.2);
        count++;
      }
    }
  }
  // The verge of the ring road.
  const offset = shape.parapet.outer + PLAZA_WIDTH + RING.verge / 2;
  const perimeter = shape.outline.perimeter(offset);
  const count = Math.round(perimeter / 9);
  const { dx, dz } = getQuay(shape) ?? AXES[0]!;
  for (let i = 0; i < count; i++) {
    const w = shape.outline.point(
      shape.outline.paramAtArc((i / count) * perimeter, offset),
      offset,
    );
    tree(-dz * w.x + dx * w.z, dx * w.x + dz * w.z, 1.8);
  }
  return trees;
}

function trafficOf(
  rows: readonly Row[],
  streetsOf: ReadonlyMap<number, readonly Line[]>,
  harbor: City["harbor"],
  outside: (p: number, q: number) => number,
  shape: BowlShape,
): Pick<City, "lanes" | "ringLanes" | "signals" | "slots"> {
  const rnd = random(77);
  /** Both directions of a street between two points of its middle line, on the right-hand side. */
  const runsOf = (
    axis: "p" | "q",
    line: number,
    from: number,
    to: number,
    offsets: readonly number[],
    speed: number,
  ): Run[] => {
    const runs: Run[] = [];
    for (const side of [-1, 1] as const) {
      for (const offset of offsets) {
        const across = line + side * offset;
        // Right-hand traffic: toward the water on the side of growing p, and so on.
        const way = axis === "q" ? side : (-side as 1 | -1);
        const pace = speed * (0.9 + 0.2 * rnd());
        // The ring road interrupts some streets.
        const steps = Math.max(1, Math.ceil((to - from) / 2));
        const at = (i: number) => from + ((to - from) * i) / steps;
        /** Meters to the ring road; as far as that the street is open, too. */
        const open = (i: number) => {
          const [p, q] = axis === "q" ? [across, at(i)] : [at(i), across];
          return outside(p, q) - RING.road - 2;
        };
        for (let i = 0; i <= steps; i++) {
          if (open(i) <= 0) continue;
          const first = i;
          for (let room = 0; i < steps && (room = open(i + 1)) > 0;) {
            i = Math.min(steps, i + 1 + Math.floor(room / 2));
          }
          if (at(i) - at(first) < 40) continue;
          runs.push({ axis, line, across, from: at(first), to: at(i), way, speed: pace });
        }
      }
    }
    return runs;
  };
  const ends = (line: number) => Math.sqrt(Math.max(TRAFFIC_RADIUS ** 2 - line ** 2, 0));

  // The wide streets toward the water, and the ones they cross.
  const toward: Run[] = [];
  const along: Run[] = [];
  const crossing = new Map<number, number>();
  const shore = harbor ? harbor.near - PROMENADE - BOULEVARD : Infinity;
  const beyond = harbor ? harbor.far + PROMENADE + BOULEVARD : Infinity;
  for (const p of AVENUES) {
    const end = ends(p);
    const crosses = harbor !== null && p === BRIDGE.p;
    toward.push(...runsOf("q", p, -end, crosses ? end : Math.min(end, shore), LANES.avenue, 12));
    if (!crosses && end > beyond + 80) {
      toward.push(...runsOf("q", p, beyond, end, LANES.avenue, 12));
    }
  }
  if (harbor) for (const q of [shore, beyond]) crossing.set(q, BOULEVARD);
  for (const r of rows) {
    if (r.lo === AVENUE) crossing.set(r.q0, AVENUE);
    if (r.hi === AVENUE) crossing.set(r.q1, AVENUE);
  }
  for (const [q, half] of crossing) {
    const offsets = half === AVENUE ? LANES.avenue : LANES.boulevard;
    along.push(...runsOf("p", q, -ends(q), ends(q), offsets, half === AVENUE ? 11 : 10));
  }

  // Lights where both of them have traffic. Neighbors differ a little, or the city would blink.
  const passes = (runs: readonly Run[], line: number, at: number) =>
    runs.some((r) => r.line === line && at >= r.from - 1 && at <= r.to + 1);
  const signals: Signal[] = [];
  for (const p of AVENUES) {
    for (const [q, halfQ] of crossing) {
      if (!passes(toward, p, q) || !passes(along, q, p)) continue;
      signals.push({ p, q, halfP: AVENUE, halfQ, go: 5 * rnd() });
    }
  }
  const slots = [...toward, ...along].flatMap((run, lane) => {
    const own = signals.filter((l) => (run.axis === "q" ? l.p : l.q) === run.line);
    return drive(run, own, lane, rnd);
  });

  // A few cars in the side streets, which end at the avenues around their band.
  const lanes: Lane[] = [];
  for (const [band, lines] of streetsOf) {
    const own = rows.filter((r) => r.band === band);
    const from = Math.min(...own.map((r) => r.q0 + r.lo));
    const to = Math.max(...own.map((r) => r.q1 - r.hi));
    for (const line of lines) {
      if (line.half !== STREET || Math.abs(line.at) > 420 || rnd() < 0.35) continue;
      const end = ends(line.at);
      const [a, b] = [Math.max(from, -end), Math.min(to, end)];
      for (const r of runsOf("q", line.at, a, b, LANES.street, 7)) {
        const length = r.to - r.from;
        lanes.push({
          p: r.across,
          q: r.way > 0 ? r.from : r.to,
          dp: 0,
          dq: r.way,
          length,
          speed: r.speed,
          cars: cars(length, 90, rnd),
        });
      }
    }
  }

  const square = shape.parapet.outer + PLAZA_WIDTH;
  const ringLanes = LANES.ring.map((from, i): RingLane => {
    const offset = square + from;
    const length = shape.outline.perimeter(offset);
    // The stadium is on the left of the outer lanes.
    return { offset, way: i < 2 ? 1 : -1, length, speed: 9 + rnd(), cars: cars(length, 36, rnd) };
  });
  return { lanes, ringLanes, signals, slots };
}
