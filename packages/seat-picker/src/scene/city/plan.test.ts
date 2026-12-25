import { auroraPark, type VenueConfig } from "@seatly/venue-core";
import { describe, expect, it } from "vitest";
import {
  blockOf,
  BRIDGE,
  CITY_RADIUS,
  MEDIAN,
  planCity,
  PLAZA_WIDTH,
  PROMENADE,
  RING,
  SIDEWALK,
  STADIUM_VICINITY,
  worldPoint,
  type City,
  type Rect,
  type Volume,
} from "./plan";
import { getBowlShape, offsetAt } from "../shape";

const inland: VenueConfig = {
  ...auroraPark,
  presentation: { ...auroraPark.presentation!, harbor: undefined },
};
const small: VenueConfig = {
  id: "small",
  name: "Small Ground",
  sport: "football",
  pitch: { length: 60, width: 40 },
  cornerRadius: 12,
  sectionGap: 0.4,
  tiers: [
    {
      id: "only",
      startOffset: 3,
      rowCount: 4,
      rowDepth: 0.8,
      rowRise: 0.4,
      baseHeight: 0.6,
      seatWidth: 0.5,
    },
  ],
  zones: [{ id: "z", name: "Zone", basePriceCents: 1000 }],
  sections: [
    {
      id: "s",
      name: "Section",
      tierId: "only",
      kind: "regular",
      zoneId: "z",
      span: { from: 0, to: 1 },
    },
  ],
};

const venues: Array<[name: string, config: VenueConfig]> = [
  ["Aurora Park", auroraPark],
  ["a venue without a harbor", inland],
  ["a small ground", small],
];

/** Lower edges belong to a rectangle, upper ones to its neighbor. */
const within = (r: Rect, p: number, q: number, margin = 0) =>
  p >= r.p0 - margin && p < r.p1 + margin && q >= r.q0 - margin && q < r.q1 + margin;
const footprint = (v: Volume): Rect => ({
  p0: v.p - v.w / 2,
  p1: v.p + v.w / 2,
  q0: v.q - v.d / 2,
  q1: v.q + v.d / 2,
});
const covers = (outer: Rect, inner: Rect, slack = 1e-6) =>
  inner.p0 >= outer.p0 - slack &&
  inner.p1 <= outer.p1 + slack &&
  inner.q0 >= outer.q0 - slack &&
  inner.q1 <= outer.q1 + slack;
const overlap = (a: Rect, b: Rect) =>
  Math.min(a.p1, b.p1) - Math.max(a.p0, b.p0) > 0.01 &&
  Math.min(a.q1, b.q1) - Math.max(a.q0, b.q0) > 0.01;
/** Evenly spread points along the edge of a rectangle. */
const border = (r: Rect): Array<[p: number, q: number]> =>
  Array.from({ length: 9 }, (_, i) => i / 8).flatMap((t) => {
    const p = r.p0 + (r.p1 - r.p0) * t;
    const q = r.q0 + (r.q1 - r.q0) * t;
    return [
      [p, r.q0],
      [p, r.q1],
      [r.p0, q],
      [r.p1, q],
    ] as Array<[number, number]>;
  });

describe.each(venues)("the city around %s", (_, config) => {
  const shape = getBowlShape(config);
  const city = planCity(shape);
  const square = shape.parapet.outer + PLAZA_WIDTH;
  const offset = (p: number, q: number) => {
    const w = worldPoint(city.frame, p, q);
    return offsetAt(shape, w.x, w.z);
  };
  const inWater = (c: City, q: number, margin = 0) =>
    c.harbor !== null && q > c.harbor.near - margin && q < c.harbor.far + margin;
  const onBridge = (p: number, q: number) =>
    city.harbor !== null && Math.abs(p - BRIDGE.p) < BRIDGE.half && inWater(city, q, PROMENADE);
  const grounded = city.volumes.filter((v) => v.base === 0);
  /** Asphalt: the part of a cell outside its block, or the ring road. */
  const onRoad = (p: number, q: number) => {
    const o = offset(p, q) - square;
    if (o < RING.road) return o > RING.verge;
    if (onBridge(p, q)) return true;
    const cell = city.cells.find((c) => within(c, p, q));
    return cell !== undefined && !within(blockOf(cell), p, q);
  };

  it("divides the ground into cells without gaps or overlaps", () => {
    for (let i = 0; i < 3000; i++) {
      // A golden angle spiral: even and never aligned with the streets.
      const r = 0.85 * CITY_RADIUS * Math.sqrt((i + 0.5) / 3000);
      const [p, q] = [r * Math.cos(i * 2.39996), r * Math.sin(i * 2.39996)];
      const cells = city.cells.filter((c) => within(c, p, q)).length;
      if (inWater(city, q)) expect(cells).toBe(0);
      else if (offset(p, q) < square + RING.road) expect(cells).toBeLessThanOrEqual(1);
      else expect(cells, `${p}, ${q}`).toBe(1);
    }
  });

  it("keeps every building on its own block, never on a street", () => {
    expect(grounded.length).toBeGreaterThan(300);
    for (const v of grounded) {
      const f = footprint(v);
      const cell = city.cells.find((c) => within(c, v.p, v.q))!;
      const b = blockOf(cell);
      const lot = {
        p0: b.p0 + SIDEWALK,
        p1: b.p1 - SIDEWALK,
        q0: b.q0 + SIDEWALK,
        q1: b.q1 - SIDEWALK,
      };
      expect(covers(lot, f), JSON.stringify(v)).toBe(true);
    }
  });

  it("keeps the ring road, the square, the promenades and the water free", () => {
    for (const v of grounded) {
      for (const [p, q] of border(footprint(v))) {
        expect(offset(p, q)).toBeGreaterThan(square + RING.walk);
        expect(inWater(city, q, PROMENADE)).toBe(false);
      }
    }
  });

  it("stands no two buildings in the same place", () => {
    const rects = grounded.map(footprint).sort((a, b) => a.p0 - b.p0);
    rects.forEach((a, i) => {
      for (let j = i + 1; j < rects.length && rects[j]!.p0 < a.p1; j++) {
        expect(overlap(a, rects[j]!)).toBe(false);
      }
    });
  });

  it("rests every upper part on the roof of a building", () => {
    for (const v of city.volumes) {
      if (v.base === 0) continue;
      const under = city.volumes.find(
        (u) =>
          u !== v && Math.abs(u.base + u.h - v.base) < 1e-6 && covers(footprint(u), footprint(v)),
      );
      expect(under, JSON.stringify(v)).toBeDefined();
    }
  });

  it("stays low around the stadium", () => {
    for (const v of city.volumes) {
      const top = v.base + v.h + v.ridge;
      expect(top).toBeGreaterThan(2);
      if (Math.hypot(v.p, v.q) < STADIUM_VICINITY.radius) {
        expect(top).toBeLessThanOrEqual(STADIUM_VICINITY.height);
      }
    }
  });

  it("drives on the asphalt only", () => {
    expect(city.lanes.length).toBeGreaterThan(8);
    const astray: string[] = [];
    for (const lane of [...city.lanes, ...city.slots]) {
      for (let s = 0; s <= lane.length; s += 4) {
        const [p, q] = [lane.p + lane.dp * s, lane.q + lane.dq * s];
        for (const side of [-1.1, 1.1]) {
          const [a, b] = [p + lane.dq * side, q + lane.dp * side];
          const clear = offset(a, b) > square + RING.road;
          if (!clear || !onRoad(a, b)) astray.push(`${a}, ${b}`);
        }
      }
    }
    expect(astray).toEqual([]);
    for (const lane of city.ringLanes) {
      expect(lane.offset - 1.1).toBeGreaterThan(square + RING.verge);
      expect(lane.offset + 1.1).toBeLessThan(square + RING.road);
    }
  });

  it("keeps a distance between the cars of a lane", () => {
    for (const lane of [...city.lanes, ...city.ringLanes]) {
      const cars = [...lane.cars].sort((a, b) => a - b);
      cars.forEach((s, i) => {
        const next = i + 1 < cars.length ? cars[i + 1]! : cars[0]! + lane.length;
        expect(s).toBeGreaterThanOrEqual(0);
        expect(s).toBeLessThan(lane.length);
        if (cars.length > 1) expect(next - s).toBeGreaterThan(8);
      });
    }
  });

  it("plants trees beside the roads and the buildings, not in them", () => {
    expect(city.trees.length).toBeGreaterThan(200);
    const bins = new Map<string, Rect[]>();
    const key = (p: number, q: number) => `${Math.floor(p / 40)},${Math.floor(q / 40)}`;
    for (const v of grounded) {
      const f = footprint(v);
      for (const dp of [-40, 0, 40]) {
        for (const dq of [-40, 0, 40]) {
          const k = key(v.p + dp, v.q + dq);
          bins.set(k, [...(bins.get(k) ?? []), f]);
        }
      }
    }
    for (const t of city.trees) {
      expect(inWater(city, t.q)).toBe(false);
      for (const f of bins.get(key(t.p, t.q)) ?? []) {
        expect(within(f, t.p, t.q, 0.8), JSON.stringify(t)).toBe(false);
      }
      const o = offset(t.p, t.q) - square;
      if (o < RING.road) {
        expect(o).toBeGreaterThan(0);
        expect(o).toBeLessThan(RING.verge);
        continue;
      }
      const cell = city.cells.find((c) => within(c, t.p, t.q))!;
      if (within(blockOf(cell), t.p, t.q)) continue;
      const toMiddle = Math.min(
        Math.abs(t.p - cell.p0),
        Math.abs(t.p - cell.p1),
        Math.abs(t.q - cell.q0),
        Math.abs(t.q - cell.q1),
      );
      expect(toMiddle, JSON.stringify(t)).toBeLessThan(MEDIAN);
    }
  });

  it("is the same city on every visit", () => {
    expect(planCity(shape)).toEqual(city);
  });
});

describe("the harbor", () => {
  const city = planCity(getBowlShape(auroraPark));

  it("is crossed by a bridge between two avenues", () => {
    expect(city.harbor).not.toBeNull();
    const { near, far } = city.harbor!;
    for (const q of [near - 60, far + 60]) {
      const sides = city.cells.filter(
        (c) => c.q0 < q && c.q1 > q && (c.p0 === BRIDGE.p || c.p1 === BRIDGE.p),
      );
      expect(sides).toHaveLength(2);
    }
    const over = city.slots.filter((s) => {
      const [a, b] = [s.q, s.q + s.dq * s.length];
      return Math.min(a, b) < near && Math.max(a, b) > far;
    });
    expect(over.some((s) => s.dq > 0)).toBe(true);
    expect(over.some((s) => s.dq < 0)).toBe(true);
    for (const s of over) expect(Math.abs(s.p - BRIDGE.p)).toBeLessThan(BRIDGE.half);
  });

  it("is absent from a venue without one", () => {
    const dry = planCity(getBowlShape(inland));
    expect(dry.harbor).toBeNull();
    expect(dry.cells.some((c) => c.kind === "quay")).toBe(false);
  });
});
