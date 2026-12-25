import { auroraPark, type VenueConfig } from "@seatly/venue-core";
import { describe, expect, it } from "vitest";
import { getBowlShape } from "../shape";
import { blockOf, planCity, type City } from "./plan";
import { CYCLE, slotAt, travel, travelTime, type Slot } from "./signals";

const inland: VenueConfig = {
  ...auroraPark,
  presentation: { ...auroraPark.presentation!, harbor: undefined },
};
const cities: Array<[name: string, city: City]> = [
  ["Aurora Park", planCity(getBowlShape(auroraPark))],
  ["a venue without a harbor", planCity(getBowlShape(inland))],
];

describe("travel", () => {
  const ways: Array<[name: string, fromRest: boolean, toRest: boolean]> = [
    ["from light to light", true, true],
    ["into the city", false, true],
    ["out of the city", true, false],
  ];

  it.each(ways)("runs %s without a jump", (_, fromRest, toRest) => {
    const way = { length: 160, speed: 12, fromRest, toRest };
    const end = travelTime(way.length, way.speed, Number(fromRest) + Number(toRest));
    expect(travel(0, way)).toBe(0);
    expect(travel(end, way)).toBeCloseTo(way.length, 6);
    let last = 0;
    for (let t = 0.1; t <= end; t += 0.1) {
      const s = travel(t, way);
      expect(s).toBeGreaterThanOrEqual(last);
      expect(s - last).toBeLessThan(12 * 0.1 + 1e-9);
      last = s;
    }
    // Slow at a light, fast where it only passes.
    expect(travel(0.1, way) < 0.1).toBe(fromRest);
    expect(way.length - travel(end - 0.1, way) < 0.1).toBe(toRest);
  });
});

describe.each(cities)("the traffic lights around %s", (_, city) => {
  const byLane = new Map<number, Slot[]>();
  for (const s of city.slots) byLane.set(s.lane, [...(byLane.get(s.lane) ?? []), s]);

  it("sends every car from light to light without losing it", () => {
    expect(byLane.size).toBeGreaterThan(20);
    for (const slots of byLane.values()) {
      const first = slots.filter((s) => s.place === 0 && s.turn === 0).sort((a, b) => a.go - b.go);
      expect(first.length).toBeGreaterThan(1);
      expect(first[0]!.fromRest).toBe(false);
      expect(first.at(-1)!.toRest).toBe(false);
      for (let i = 1; i < first.length; i++) {
        const [a, b] = [first[i - 1]!, first[i]!];
        expect(a.p + a.dp * a.length).toBeCloseTo(b.p, 6);
        expect(a.q + a.dq * a.length).toBeCloseTo(b.q, 6);
        expect(a.go + a.stay).toBeCloseTo(b.go, 6);
      }
    }
  });

  it("arrives before it has to go again", () => {
    for (const s of city.slots) {
      const rests = Number(s.fromRest) + Number(s.toRest);
      expect(travelTime(s.length, s.speed, rests)).toBeLessThanOrEqual(s.stay + 1e-6);
      expect(s.speed).toBeGreaterThan(5);
      expect(s.speed).toBeLessThan(16);
      expect(s.stay).toBeLessThanOrEqual(s.turns * CYCLE + 1e-6);
    }
  });

  it("stops in front of the zebra crossing", () => {
    for (const s of city.slots) {
      if (!s.toRest || s.place > 0) continue;
      const [p, q] = [s.p + s.dp * (s.length + 2.1), s.q + s.dq * (s.length + 2.1)];
      const cell = city.cells.find((c) => p >= c.p0 && p < c.p1 && q >= c.q0 && q < c.q1)!;
      const b = blockOf(cell);
      // Meters to the corner where the crossing street begins.
      const left = s.dq > 0 ? b.q1 - q : s.dq < 0 ? q - b.q0 : s.dp > 0 ? b.p1 - p : p - b.p0;
      expect(left).toBeGreaterThan(4.8);
    }
  });

  it("never lets two cars touch", () => {
    type Box = { p: number; q: number; w: number; d: number; who: Slot | string };
    // Every place taken: the fullest the streets can get.
    for (let t = 0; t < 2 * CYCLE; t += 0.4) {
      const bins = new Map<string, Box[]>();
      const park = (box: Box) => {
        for (const a of [-3, 3]) {
          for (const b of [-3, 3]) {
            const key = `${Math.floor((box.p + a) / 12)},${Math.floor((box.q + b) / 12)}`;
            const near = bins.get(key) ?? [];
            for (const o of near) {
              if (o.who === box.who) continue;
              const touch =
                Math.abs(o.p - box.p) < o.w + box.w && Math.abs(o.q - box.q) < o.d + box.d;
              if (touch) throw new Error(`${t} s: ${JSON.stringify([o, box])}`);
            }
            near.push(box);
            bins.set(key, near);
          }
        }
      };
      for (const s of city.slots) {
        const at = slotAt(s, t);
        if (at === null) continue;
        const size = s.dp === 0 ? { w: 0.9, d: 2.15 } : { w: 2.15, d: 0.9 };
        park({ p: s.p + s.dp * at, q: s.q + s.dq * at, ...size, who: s });
      }
      city.lanes.forEach((l, i) => {
        l.cars.forEach((from, k) => {
          const at = (from + l.speed * t) % l.length;
          const size = l.dp === 0 ? { w: 0.9, d: 2.15 } : { w: 2.15, d: 0.9 };
          park({ p: l.p + l.dp * at, q: l.q + l.dq * at, ...size, who: `${i}/${k}` });
        });
      });
    }
  });
});
