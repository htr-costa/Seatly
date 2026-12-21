import { Layers } from "three";
import { describe, expect, it } from "vitest";
import { OCCLUDER_LAYER, OCCLUDER_MASK } from "./occluder";

describe("occluder layer", () => {
  it("keeps objects visible in the main pass and adds the occluder layer", () => {
    const objectLayers = new Layers();
    objectLayers.mask = OCCLUDER_MASK;
    const main = new Layers();
    const pass = new Layers();
    pass.set(OCCLUDER_LAYER);
    expect(objectLayers.test(main)).toBe(true);
    expect(objectLayers.test(pass)).toBe(true);
    expect(main.test(pass)).toBe(false);
  });
});
