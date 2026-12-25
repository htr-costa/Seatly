import { auroraPark } from "@seatly/venue-core";
import { Mesh } from "three";
import { describe, expect, it } from "vitest";
import { createSharedUniforms } from "../glsl";
import { getBowlShape } from "../shape";
import { createBuilding, planBuilding } from ".";

const shape = getBowlShape(auroraPark);
const part = createBuilding(shape, createSharedUniforms(shape));
const meshes = part.group.children.filter((o) => o instanceof Mesh);

describe("createBuilding", () => {
  it("stays cheap: a few draw calls and fewer triangles than the city", () => {
    const triangles = meshes.reduce((n, m) => n + m.geometry.getIndex()!.count / 3, 0);
    expect(meshes.length).toBeLessThanOrEqual(7);
    expect(triangles).toBeLessThan(12_000);
  });

  it("gives every face a unit normal", () => {
    for (const m of meshes) {
      const n = m.geometry.getAttribute("normal");
      for (let i = 0; i < n.count; i++) {
        expect(Math.hypot(n.getX(i), n.getY(i), n.getZ(i))).toBeCloseTo(1, 3);
      }
    }
  });

  it("keeps everything on the square, clear of the ring road", () => {
    const { main, tower } = planBuilding(shape);
    for (const m of meshes) {
      m.geometry.computeBoundingBox();
      const { min, max } = m.geometry.boundingBox!;
      expect(min.y).toBeGreaterThanOrEqual(0);
      expect(max.y).toBeLessThan(tower.height + 5);
      expect(-min.z).toBeLessThan(shape.halfWidth + shape.parapet.outer + 52);
    }
    expect(main).not.toBeNull();
  });
});
