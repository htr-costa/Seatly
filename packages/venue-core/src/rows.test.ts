import { describe, expect, it } from "vitest";
import { rowHeight, rowOffset } from "./rows";
import type { TierConfig } from "./types";

const tier: TierConfig = {
  id: "t",
  startOffset: 5,
  rowCount: 10,
  rowDepth: 0.8,
  rowRise: 0.4,
  baseHeight: 1,
  seatWidth: 0.5,
};

describe("row helpers", () => {
  it("places row 0 at the tier start", () => {
    expect(rowOffset(tier, 0)).toBe(5);
    expect(rowHeight(tier, 0)).toBe(1);
  });
  it("steps by rowDepth and rowRise per row", () => {
    expect(rowOffset(tier, 3)).toBeCloseTo(5 + 3 * 0.8, 12);
    expect(rowHeight(tier, 3)).toBeCloseTo(1 + 3 * 0.4, 12);
  });
});
