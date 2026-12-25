import { auroraPark } from "@seatly/venue-core";
import { InstancedBufferGeometry, Mesh } from "three";
import { describe, expect, it } from "vitest";
import { createSharedUniforms } from "../glsl";
import { getBowlShape, offsetAt } from "../shape";
import { houseShape } from "./buildings";
import { createCity } from "./index";
import { mooredBoats } from "./landmarks";
import { BRIDGE, planCity, PLAZA_WIDTH, random, RING } from "./plan";
import { ringLamps, stalls } from "./ring";
import { CAR, fans, LIGHT, movers } from "./traffic";

const shape = getBowlShape(auroraPark);
const square = shape.parapet.outer + PLAZA_WIDTH;

describe("createCity", () => {
  it("stays within the budget of the plain boxes it replaced", () => {
    const part = createCity(shape, createSharedUniforms(shape));
    let triangles = 0;
    let calls = 0;
    part.group.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      calls++;
      const g = o.geometry;
      const copies = g instanceof InstancedBufferGeometry ? g.instanceCount : 1;
      triangles += (g.getIndex()!.count / 3) * copies;
    });
    expect(triangles).toBeGreaterThan(10_000);
    // The first city was 3763 boxes: 45156 triangles.
    expect(triangles).toBeLessThan(45_000);
    expect(calls).toBeLessThanOrEqual(10);
    part.dispose();
  });
});

describe("houseShape", () => {
  it("turns every face outward", () => {
    const { position, index } = houseShape();
    const at = (i: number) => position.slice(3 * i, 3 * i + 3) as [number, number, number];
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = [at(index[i]!), at(index[i + 1]!), at(index[i + 2]!)];
      const [u, v] = [b.map((x, k) => x - a[k]!), c.map((x, k) => x - a[k]!)];
      const n = [
        u[1]! * v[2]! - u[2]! * v[1]!,
        u[2]! * v[0]! - u[0]! * v[2]!,
        u[0]! * v[1]! - u[1]! * v[0]!,
      ];
      const out = [a[0] + b[0] + c[0], a[1] + b[1] + c[1] - 1.5, a[2] + b[2] + c[2]];
      expect(n[0]! * out[0]! + n[1]! * out[1]! + n[2]! * out[2]!).toBeGreaterThan(0);
    }
  });
});

describe("ringLamps", () => {
  it("stands on the outer sidewalk of the ring road", () => {
    for (const l of ringLamps(shape)) {
      const o = offsetAt(shape, l.x, l.z) - square;
      expect(o).toBeGreaterThan(RING.road);
      expect(o).toBeLessThan(RING.walk);
    }
  });
});

describe("fans", () => {
  it("walks across the square to the wall and no farther", () => {
    const all = fans(shape);
    expect(all.length).toBeGreaterThan(400);
    for (const f of all) {
      expect(offsetAt(shape, f.x, f.z)).toBeCloseTo(square - 0.5, 1);
      const [x, z] = [f.x + f.dx * f.length, f.z + f.dz * f.length];
      expect(offsetAt(shape, x, z)).toBeGreaterThan(shape.parapet.outer);
      expect(offsetAt(shape, x, z)).toBeLessThan(shape.parapet.outer + 5);
      expect(f.from).toBeLessThan(f.length);
    }
  });

  it("goes around the stalls", () => {
    const tents = stalls(shape);
    expect(tents).toHaveLength(24);
    for (const t of tents) {
      expect(offsetAt(shape, t.x, t.z)).toBeLessThan(square - 2.5);
      for (const f of fans(shape)) {
        const aside = Math.abs((t.x - f.x) * f.dz - (t.z - f.z) * f.dx);
        const ahead = (t.x - f.x) * f.dx + (t.z - f.z) * f.dz;
        if (ahead > 0 && ahead < f.length) expect(aside).toBeGreaterThan(2.3);
      }
    }
  });
});

describe("movers and boats", () => {
  const city = planCity(shape);

  it("gives every car of the plan its place, and every lane its light", () => {
    const planned = [...city.lanes, ...city.ringLanes].reduce((n, l) => n + l.cars.length, 0);
    const all = movers(city, shape);
    expect(all.filter((m) => m.kind === CAR)).toHaveLength(planned + city.slots.length);
    // The light turns green when the first car behind it starts.
    const starts = new Set(city.slots.filter((s) => s.place === 0).map((s) => s.go.toFixed(4)));
    const lights = all.filter((m) => m.kind === LIGHT);
    expect(lights.length).toBeGreaterThan(50);
    for (const l of lights) expect(starts.has(l.from.toFixed(4))).toBe(true);
  });

  it("keeps the moored boats in the water, clear of the bridge", () => {
    const { near, far } = city.harbor!;
    const { dx, dz } = city.frame;
    const moored = mooredBoats(city, random(1)).filter((b) => b.speed === 0);
    expect(moored.length).toBeGreaterThan(20);
    for (const b of moored) {
      const [x, z] = [b.x + b.dx * b.from, b.z + b.dz * b.from];
      const [p, q] = [dx * z - dz * x, dx * x + dz * z];
      expect(q).toBeGreaterThan(near + 4);
      expect(q).toBeLessThan(far - 4);
      expect(Math.abs(p - BRIDGE.p)).toBeGreaterThan(BRIDGE.half + 8);
    }
  });
});
