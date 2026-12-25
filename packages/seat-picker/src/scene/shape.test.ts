import { auroraPark } from "@seatly/venue-core";
import { describe, expect, it } from "vitest";
import { EYE_HEIGHT } from "../camera/views";
import { getBowlShape, offsetAt, outlineSamples } from "./shape";

const shape = getBowlShape(auroraPark);

describe("getBowlShape", () => {
  it("hangs the scoreboards above the view from the last row to the opposite one", () => {
    const { scoreboard, roof, rings } = shape;
    expect(scoreboard.y).toBeGreaterThan(rings.at(-1)!.top + EYE_HEIGHT);
    expect(scoreboard.y + scoreboard.height).toBeLessThan(roof.innerY);
  });

  it("orders the rings from the lowest up, whatever the config order", () => {
    const reversed = getBowlShape({ ...auroraPark, tiers: [...auroraPark.tiers].reverse() });
    expect(reversed.rings.map((r) => r.tier.id)).toEqual(["lower", "club", "upper"]);
  });

  it("puts hospitality boxes under the configured ring and a concourse under the others", () => {
    expect(shape.rings.map((r) => r.gap?.kind)).toEqual([undefined, "concourse", "hospitality"]);
  });

  it("leaves head room between a ring and the one above it", () => {
    for (let i = 1; i < shape.rings.length; i++) {
      const gap = shape.rings[i]!.gap!;
      expect(gap.ceiling - gap.floor).toBeGreaterThan(1);
      expect(gap.floor).toBeGreaterThanOrEqual(shape.rings[i - 1]!.top);
    }
  });

  it("starts the space under an overhanging ring behind the rows below it", () => {
    const [low, , high] = auroraPark.tiers;
    const over = getBowlShape({
      ...auroraPark,
      tiers: [low!, { ...high!, startOffset: 17, baseHeight: 14 }],
    });
    const [below, above] = over.rings as [(typeof over.rings)[0], (typeof over.rings)[0]];
    expect(above.front).toBeLessThan(below.back);
    expect(above.gap!.front).toBeCloseTo(below.back, 6);
    expect(above.gap!.back).toBeGreaterThan(above.gap!.front + 1);
  });

  it("leaves out a space nobody fits in and closes the wall down to the ring below", () => {
    const [low, , high] = auroraPark.tiers;
    const step = getBowlShape({
      ...auroraPark,
      tiers: [low!, { ...high!, startOffset: 22, baseHeight: 9.1 }],
    });
    expect(step.rings[1]!.gap).toBeUndefined();
    expect(step.rings[1]!.fasciaBottom).toBeLessThanOrEqual(step.rings[0]!.top);
  });

  it("runs the ribbon text on the hospitality ring, else on the top one, never on the lowest", () => {
    expect(shape.textRing).toBe(2);
    const bare = { ...auroraPark, presentation: undefined };
    expect(getBowlShape({ ...bare, tiers: auroraPark.tiers.slice(0, 2) }).textRing).toBe(1);
    expect(getBowlShape({ ...bare, tiers: auroraPark.tiers.slice(0, 1) }).textRing).toBeNull();
  });

  it("keeps the advertising boards between the pitch and the first row", () => {
    expect(shape.boardOffset).toBeCloseTo(4.6, 6);
    const [low] = auroraPark.tiers;
    const tight = getBowlShape({ ...auroraPark, tiers: [{ ...low!, startOffset: 2 }] });
    expect(tight.boardOffset).toBeGreaterThan(0);
    expect(tight.boardOffset).toBeLessThan(tight.rings[0]!.front - 0.3);
  });

  it("covers the top ring with the roof and keeps people under it", () => {
    const top = shape.rings.at(-1)!;
    expect(shape.roof.inner).toBeLessThan(top.front);
    expect(shape.roof.outer).toBeGreaterThan(top.back);
    expect(shape.roof.outerY - top.top).toBeGreaterThan(4);
    expect(shape.parapet.y).toBeGreaterThan(shape.roof.outerY);
  });
});

describe("offsetAt", () => {
  it("inverts the outline: a point at an offset is that far out", () => {
    for (const u of [0, 0.07, 0.13, 0.2, 0.37, 0.5, 0.63, 0.9]) {
      for (const offset of [0, 12, 45]) {
        const p = shape.outline.point(u, offset);
        expect(offsetAt(shape, p.x, p.z), `u=${u} offset=${offset}`).toBeCloseTo(offset, 5);
      }
    }
    expect(offsetAt(shape, 0, 0)).toBeCloseTo(-34, 5);
  });
});

describe("outlineSamples", () => {
  it("goes from 0 to 1 in increasing order", () => {
    const s = outlineSamples(auroraPark, 8, 2);
    expect(s[0]).toBe(0);
    expect(s.at(-1)).toBe(1);
    for (let i = 1; i < s.length; i++) expect(s[i]!).toBeGreaterThan(s[i - 1]!);
    expect(s).toHaveLength(1 + 4 * 8 + 2 * 2 + 3 * 4);
  });

  it("puts vertices exactly where corners start and end", () => {
    const s = outlineSamples(auroraPark, 4);
    // At a corner boundary the normal is still axis-aligned.
    const n = shape.outline.normal(s[1]!);
    expect(Math.abs(n.x)).toBeCloseTo(1, 6);
  });
});
