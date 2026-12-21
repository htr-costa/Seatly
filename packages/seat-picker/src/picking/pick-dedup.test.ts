import { describe, expect, it } from "vitest";
import { isSamePick } from "./pick-result";

describe("isSamePick", () => {
  it("delivers the first result, even a null one", () => {
    expect(isSamePick(undefined, null)).toBe(false);
    expect(isSamePick(undefined, { kind: "seat", index: 3 })).toBe(false);
  });
  it("dedups equal results", () => {
    expect(isSamePick(null, null)).toBe(true);
    expect(isSamePick({ kind: "seat", index: 3 }, { kind: "seat", index: 3 })).toBe(true);
  });
  it("delivers changes", () => {
    expect(isSamePick({ kind: "seat", index: 3 }, { kind: "seat", index: 4 })).toBe(false);
    expect(isSamePick({ kind: "section", index: 3 }, { kind: "seat", index: 3 })).toBe(false);
    expect(isSamePick(null, { kind: "seat", index: 3 })).toBe(false);
  });
  it("re-delivers after an ignored pick invalidates the cache (prev undefined)", () => {
    // PickingLayer resets its cache to undefined when onPick rejects a result.
    expect(isSamePick(undefined, { kind: "seat", index: 3 })).toBe(false);
  });
});
