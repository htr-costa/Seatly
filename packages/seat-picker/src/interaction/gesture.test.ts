import { describe, expect, it } from "vitest";
import { pinchFactor, wheelFactor } from "./gesture";

describe("wheelFactor", () => {
  it("moves closer when scrolling up and away when scrolling down", () => {
    expect(wheelFactor(-100, 0)).toBeLessThan(1);
    expect(wheelFactor(100, 0)).toBeGreaterThan(1);
    expect(wheelFactor(100, 0) * wheelFactor(-100, 0)).toBeCloseTo(1);
  });
  it("feels the same in line mode, and one event never jumps", () => {
    expect(wheelFactor(3, 1)).toBeCloseTo(wheelFactor(99, 0), 5);
    expect(wheelFactor(99999, 0)).toBeLessThan(1.4);
  });
});

describe("pinchFactor", () => {
  const other = { x: 0, y: 0 };
  it("moves closer when the fingers spread", () => {
    expect(pinchFactor({ x: 100, y: 0 }, { x: 110, y: 0 }, other)).toBeCloseTo(100 / 110);
    expect(pinchFactor({ x: 100, y: 0 }, { x: 90, y: 0 }, other)).toBeCloseTo(100 / 90);
  });
  it("survives fingers on the same spot", () => {
    expect(Number.isFinite(pinchFactor({ x: 0, y: 0 }, { x: 0, y: 0 }, other))).toBe(true);
  });
});
