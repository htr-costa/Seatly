import { auroraPark, generateVenue, type VenueConfig } from "@seatly/venue-core";
import type { BufferGeometry } from "three";
import { describe, expect, it } from "vitest";
import { getBowlShape } from "./shape";
import { entranceGeometry, layoutEntrances, stairWidth } from "./stands";

const venue = generateVenue(auroraPark);
const shape = getBowlShape(auroraPark);

/** Corners and stored normal of every triangle. */
function triangles(g: BufferGeometry) {
  const p = g.getAttribute("position");
  const n = g.getAttribute("normal");
  const index = g.getIndex()!;
  return Array.from({ length: index.count / 3 }, (_, t) => {
    const ids = [0, 1, 2].map((k) => index.getX(3 * t + k));
    return {
      corners: ids.map((i) => [p.getX(i), p.getY(i), p.getZ(i)] as const),
      normal: [n.getX(ids[0]!), n.getY(ids[0]!), n.getZ(ids[0]!)] as const,
    };
  });
}

describe("layoutEntrances", () => {
  it("goes around each ring in order, whatever the order of the sections", () => {
    const shuffled: VenueConfig = { ...auroraPark, sections: [...auroraPark.sections].reverse() };
    const expected = layoutEntrances(venue, shape);
    const got = layoutEntrances(generateVenue(shuffled), getBowlShape(shuffled));
    expect(got.map((e) => [e.tier.id, e.from])).toEqual(expected.map((e) => [e.tier.id, e.from]));
    for (let i = 1; i < got.length; i++) {
      if (got[i]!.tier !== got[i - 1]!.tier) continue;
      expect(got[i]!.from).toBeGreaterThan(got[i - 1]!.to);
    }
  });

  it("leaves the seats outside the walls of their entrance", () => {
    const entrances = layoutEntrances(venue, shape);
    const { positions } = venue.seats;
    venue.config.sections.forEach((section, si) => {
      const e = entrances.find(
        (x) => x.tier.id === section.tierId && x.from > section.span.from && x.to < section.span.to,
      );
      if (!e) return;
      const n = shape.outline.normal(e.middle);
      const m = shape.outline.point(e.middle, 0);
      for (const row of venue.sections[si]!.rows) {
        if (row.index < e.rowFrom || row.index >= e.rowTo) continue;
        for (let i = row.seatStart; i < row.seatStart + row.seatCount; i++) {
          const along = (positions[3 * i]! - m.x) * -n.z + (positions[3 * i + 2]! - m.z) * n.x;
          expect(Math.abs(along), venue.seatIds[i]).toBeGreaterThan(e.width / 2 + 0.2);
        }
      }
    });
  });
});

describe("entranceGeometry", () => {
  it("turns the tops up and the inner faces toward the middle of the entrance", () => {
    for (const e of layoutEntrances(venue, shape).slice(0, 12)) {
      const n = shape.outline.normal(e.middle);
      const m = shape.outline.point(e.middle, 0);
      const across = (x: number, z: number) => x * -n.z + z * n.x;
      let inner = 0;
      for (const { corners, normal } of triangles(entranceGeometry(shape, [e]).walls)) {
        // Every face along the sides: up on top, inward on the inside, outward on the outside.
        const lateral = corners.map(([x, , z]) => across(x - m.x, z - m.z));
        const side = Math.sign(lateral[0]!);
        const flat = lateral.every((l) => Math.abs(l - lateral[0]!) < 1e-3);
        const slanted = Math.abs(normal[1]) > 0.5 && !flat;
        // The box over the door has its own, tested winding; its faces span the whole width.
        if (lateral.some((l) => Math.sign(l) !== side)) continue;
        if (slanted) expect(normal[1]).toBeGreaterThan(0);
        if (flat && Math.abs(Math.abs(lateral[0]!) - (e.width / 2 - 0.2)) < 1e-3) {
          inner++;
          expect(across(normal[0], normal[2]) * side).toBeLessThan(-0.9);
        }
      }
      expect(inner).toBe(4);
    }
  });
});

describe("stairWidth", () => {
  it("fits the aisle and disappears when there is none", () => {
    expect(stairWidth({ ...auroraPark, sectionGap: 1.2 })).toBeCloseTo(1.05, 5);
    expect(stairWidth({ ...auroraPark, sectionGap: 0.9 })).toBeLessThan(0.9);
    expect(stairWidth({ ...auroraPark, sectionGap: 3 })).toBeCloseTo(1.05, 5);
    expect(stairWidth({ ...auroraPark, sectionGap: 0.4 })).toBe(0);
  });
});
