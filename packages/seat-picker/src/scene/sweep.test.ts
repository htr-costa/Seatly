import { auroraPark } from "@seatly/venue-core";
import type { BufferGeometry } from "three";
import { describe, expect, it } from "vitest";
import { SEAT_BOX } from "../picking/raycast";
import { buildSeatGeometry } from "./seat-geometry";
import { getBowlShape, outlineSamples } from "./shape";
import { MeshBuilder } from "./sweep";

const shape = getBowlShape(auroraPark);

/** Largest disagreement between the triangle winding and the stored normals. */
function worstWinding(g: BufferGeometry): number {
  const p = g.getAttribute("position");
  const n = g.getAttribute("normal");
  const index = g.getIndex()!;
  let worst = 1;
  for (let t = 0; t < index.count; t += 3) {
    const [a, b, c] = [index.getX(t), index.getX(t + 1), index.getX(t + 2)];
    const e1 = [p.getX(b) - p.getX(a), p.getY(b) - p.getY(a), p.getZ(b) - p.getZ(a)];
    const e2 = [p.getX(c) - p.getX(a), p.getY(c) - p.getY(a), p.getZ(c) - p.getZ(a)];
    const f = [
      e1[1]! * e2[2]! - e1[2]! * e2[1]!,
      e1[2]! * e2[0]! - e1[0]! * e2[2]!,
      e1[0]! * e2[1]! - e1[1]! * e2[0]!,
    ];
    const l = Math.hypot(...f);
    if (l < 1e-9) continue;
    worst = Math.min(worst, (f[0]! * n.getX(a) + f[1]! * n.getY(a) + f[2]! * n.getZ(a)) / l);
  }
  return worst;
}

describe("MeshBuilder", () => {
  const samples = outlineSamples(auroraPark, 6);

  it("sweeps floors facing up, walls facing the pitch, ceilings facing down", () => {
    const build = (profile: Array<[number, number]>) =>
      new MeshBuilder().sweep(shape.outline, samples, profile).build();
    const floor = build([
      [5, 1],
      [8, 1],
    ]);
    expect(floor.getAttribute("normal").getY(0)).toBeCloseTo(1);
    const wall = build([
      [5, 1],
      [5, 4],
    ]);
    // First sample is the east side: facing the pitch is -x.
    expect(wall.getAttribute("normal").getX(0)).toBeCloseTo(-1);
    const ceiling = build([
      [8, 4],
      [5, 4],
    ]);
    expect(ceiling.getAttribute("normal").getY(0)).toBeCloseTo(-1);
    for (const g of [floor, wall, ceiling]) expect(worstWinding(g)).toBeGreaterThan(0.95);
  });

  it("measures uv in meters: the whole perimeter along x", () => {
    const g = new MeshBuilder()
      .sweep(shape.outline, samples, [
        [10, 0],
        [10, 2],
      ])
      .build();
    const uv = g.getAttribute("uv");
    expect(uv.getX(uv.count - 1)).toBeCloseTo(shape.outline.perimeter(10), 3);
    expect(uv.getY(uv.count - 1)).toBeCloseTo(2, 5);
  });

  it("can measure along one offset, so cells line up across the segments of a profile", () => {
    const profile: Array<[number, number]> = [
      [10, 0],
      [14, 0],
      [14, 3],
    ];
    const uv = new MeshBuilder()
      .sweep(shape.outline, samples, profile, 10)
      .build()
      .getAttribute("uv");
    const perSegment = uv.count / 2;
    for (let i = 0; i < perSegment; i++) {
      expect(uv.getX(i)).toBeCloseTo(uv.getX(i + perSegment), 4);
    }
    expect(uv.getX(uv.count - 1)).toBeCloseTo(shape.outline.perimeter(10), 3);
  });

  it("builds boxes and bars with outward faces", () => {
    const b = new MeshBuilder().box([1, 0, 2], [2, 3, 1], 0.7).bar([0, 0, 0], [1, 4, 2], 0.1);
    expect(b.triangleCount).toBe(12 + 8);
    expect(worstWinding(b.build())).toBeGreaterThan(0.99);
  });
});

describe("buildSeatGeometry", () => {
  const count = (d: "far" | "mid" | "near") => buildSeatGeometry(d).getIndex()!.count / 3;

  it("spends triangles only near the camera", () => {
    expect(count("far")).toBe(4);
    expect(count("mid")).toBeLessThanOrEqual(48);
    expect(count("near")).toBeLessThanOrEqual(320);
  });

  it.each(["far", "mid", "near"] as const)("%s has outward faces and fits the pick box", (d) => {
    const g = buildSeatGeometry(d);
    if (d !== "far") expect(worstWinding(g)).toBeGreaterThan(0);
    g.computeBoundingBox();
    const { min, max } = g.boundingBox!;
    expect(max.y).toBeLessThanOrEqual(SEAT_BOX.top + 0.02);
    expect(max.y).toBeGreaterThan(SEAT_BOX.top - 0.05);
    expect(min.z).toBeGreaterThanOrEqual(SEAT_BOX.back - 0.06);
    expect(max.z).toBeLessThanOrEqual(SEAT_BOX.front + 0.03);
    expect(max.x).toBeLessThanOrEqual(0.25);
  });
});

describe("MeshBuilder.quad", () => {
  const square = [
    [0, 0, 0],
    [1, 0, 0],
    [1, 1, 0],
    [0, 1, 0],
  ] as const;
  const uvs = square.map(([x, y]) => [x, y] as const);

  it.each([1, -1])("turns its front toward the given direction (%s)", (z) => {
    const g = new MeshBuilder().quad(square, uvs, [0, 0, z]).build();
    expect(g.getAttribute("normal").getZ(0)).toBe(z);
    expect(worstWinding(g)).toBeGreaterThan(0.99);
  });
});
