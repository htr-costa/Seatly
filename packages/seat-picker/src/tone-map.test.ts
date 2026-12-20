import { Color } from "three";
import { describe, expect, it } from "vitest";
import { acesFilmic, composerBackground } from "./tone-map";

describe("composerBackground", () => {
  it("round-trips through ACES to the intended night color", () => {
    const target = new Color("#0B0F1A");
    const out = acesFilmic(composerBackground("#0B0F1A"));
    expect(out[0]).toBeCloseTo(target.r, 4);
    expect(out[1]).toBeCloseTo(target.g, 4);
    expect(out[2]).toBeCloseTo(target.b, 4);
  });
  it("is brighter than the plain color", () => {
    const plain = new Color("#0B0F1A");
    expect(composerBackground("#0B0F1A")[2]).toBeGreaterThan(plain.b);
  });
});
