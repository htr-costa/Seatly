import { auroraPark, type VenueConfig } from "@seatly/venue-core";
import { describe, expect, it } from "vitest";
import { fans } from "../city/traffic";
import { crossings } from "../city/ring";
import { getBowlShape, offsetAt } from "../shape";
import { FLAG_ASIDE, frameAt, planBuilding, wallOffset } from "./plan";

const shape = getBowlShape(auroraPark);
const plan = planBuilding(shape);
const main = plan.main!;
const wall = shape.parapet.outer;
const perimeter = shape.outline.perimeter(wall);
/** Meters along the wall between two places. */
const apart = (a: number, b: number) => {
  const d = Math.abs(shape.outline.arcLength(0, a, wall) - shape.outline.arcLength(0, b, wall));
  return Math.min(d, perimeter - d);
};

describe("planBuilding", () => {
  it("puts the main entrance where the venue says, on a way across the ring road", () => {
    expect(main.u).toBe(auroraPark.presentation!.entrance!.centerU);
    expect(Math.min(...crossings(shape).map((u) => apart(u, main.u)))).toBeLessThan(0.01);
  });

  it("ends every other way at a gate with a letter of its own", () => {
    const ways = crossings(shape);
    expect(plan.gates).toHaveLength(ways.length - 1);
    for (const g of plan.gates) expect(ways).toContain(g.u);
    expect(plan.gates.map((g) => g.label).join("")).toBe("ABCDEFGHIJK");
  });

  it("keeps gates, towers and the main entrance apart", () => {
    const things = [
      { u: main.u, half: main.radius },
      ...plan.gates.map(({ u }) => ({ u, half: plan.gate.width / 2 })),
      ...plan.towers.map(({ u }) => ({ u, half: plan.tower.radius })),
    ];
    expect(plan.towers).toHaveLength(4);
    things.forEach((a, i) =>
      things.slice(i + 1).forEach((b) => {
        expect(apart(a.u, b.u)).toBeGreaterThan(a.half + b.half + 1);
      }),
    );
  });

  it("fits the name between the arch and the rim, on the flat part of the wall", () => {
    expect(plan.signs).toHaveLength(2);
    for (const s of plan.signs) {
      expect(s.y - s.height / 2).toBeGreaterThan(main.radius + 1);
      expect(s.y + s.height / 2).toBeLessThan(shape.parapet.y - 1);
      const n = shape.outline.normal(s.u);
      const arc = shape.outline.arcLength(0, s.u, 0);
      for (const side of [-1, 1]) {
        const end = shape.outline.normal(shape.outline.paramAtArc(arc + (side * s.width) / 2, 0));
        expect(end.x * n.x + end.z * n.z).toBeCloseTo(1, 6);
      }
    }
  });

  it("leaves small venues without the parts that do not fit", () => {
    const small: VenueConfig = {
      ...auroraPark,
      pitch: { length: 40, width: 30 },
      cornerRadius: 12,
      tiers: [{ ...auroraPark.tiers[0]!, startOffset: 3, rowCount: 4 }],
      sections: [],
      presentation: undefined,
    };
    const bowl = getBowlShape(small);
    const p = planBuilding(bowl);
    expect(p.main).toBeNull();
    expect(p.signs).toEqual([]);
    expect(p.towers).toEqual([]);
    expect(p.gate.height).toBeLessThan(bowl.parapet.y);
    expect(p.gallery.y).toBeLessThan(p.gate.height);
  });
});

describe("frameAt", () => {
  it("measures to the right of someone who looks at the wall, outward and up", () => {
    const at = frameAt(shape, 0);
    // The east end: outward is +x, and the right hand points to -z.
    const [x, y, z] = at(5, wall, 3);
    expect([x, y, z]).toEqual([shape.halfLength + wall, 3, expect.closeTo(-5, 9)]);
  });
});

describe("wallOffset", () => {
  it("leans outward from the ground to the rim", () => {
    expect(wallOffset(shape, shape.parapet.y)).toBeCloseTo(wall, 9);
    expect(wallOffset(shape, 0)).toBeLessThan(wall);
  });
});

describe("fans on their way to the gates", () => {
  const ends = fans(shape).map((f) => ({
    ...f,
    end: { x: f.x + f.dx * f.length, z: f.z + f.dz * f.length },
  }));

  it("never walk through a tower", () => {
    for (const t of plan.towers) {
      const c = shape.outline.point(t.u, plan.tower.offset);
      for (const f of ends) {
        expect(Math.hypot(f.end.x - c.x, f.end.z - c.z)).toBeGreaterThan(plan.tower.radius);
      }
    }
  });

  it("never walk through the poles of the flags", () => {
    const c = shape.outline.point(main.u, 0);
    const n = shape.outline.normal(main.u);
    for (const f of ends) {
      if (f.x * n.x + f.z * n.z < 0 || offsetAt(shape, f.x, f.z) < 0) continue;
      const aside = Math.abs((f.x - c.x) * n.z - (f.z - c.z) * n.x);
      expect(Math.abs(aside - FLAG_ASIDE)).toBeGreaterThan(0.5);
    }
  });
});
