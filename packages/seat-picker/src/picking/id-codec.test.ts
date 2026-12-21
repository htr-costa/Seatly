import { describe, expect, it } from "vitest";
import { decodeId, encodeId, fillIdColors, MAX_PICK_ID } from "./id-codec";

describe("id codec", () => {
  it.each([0, 1, 255, 256, 20364, MAX_PICK_ID])("round-trips %i", (id) => {
    const [r, g, b] = encodeId(id);
    expect(decodeId(r, g, b)).toBe(id);
  });

  it.each([-1, 1.5, MAX_PICK_ID + 1, Number.NaN])("rejects %s", (id) => {
    expect(() => encodeId(id)).toThrow(RangeError);
  });

  it("fills normalized colors", () => {
    const out = new Float32Array(6);
    fillIdColors([0x010203, 0xff0000], out);
    expect(Array.from(out)).toEqual([
      Math.fround(1 / 255),
      Math.fround(2 / 255),
      Math.fround(3 / 255),
      1,
      0,
      0,
    ]);
  });
});
