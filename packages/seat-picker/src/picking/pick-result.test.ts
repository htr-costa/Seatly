import { describe, expect, it } from "vitest";
import { recordedPick, resolvePickResult, resolveSeatModeMiss } from "./pick-result";

describe("resolvePickResult", () => {
  it("returns null for id 0", () => {
    expect(resolvePickResult("section", 0)).toBeNull();
  });
  it("uses the built kind and index = id - 1", () => {
    expect(resolvePickResult("section", 5)).toEqual({ kind: "section", index: 4 });
    expect(resolvePickResult("seat", 2718)).toEqual({ kind: "seat", index: 2717 });
  });
  it("returns null when nothing has been built", () => {
    expect(resolvePickResult(null, 3)).toBeNull();
  });
});

describe("resolveSeatModeMiss", () => {
  it("reports another section", () => {
    expect(resolveSeatModeMiss(3, 6)).toEqual({ kind: "section", index: 5 });
  });
  it("reports null for the current section or the background", () => {
    expect(resolveSeatModeMiss(3, 4)).toBeNull();
    expect(resolveSeatModeMiss(3, 0)).toBeNull();
  });
});

describe("recordedPick", () => {
  it("records an accepted result, including a null leave", () => {
    expect(recordedPick(null, undefined)).toBeNull();
    expect(recordedPick(null, true)).toBeNull();
    expect(recordedPick({ kind: "seat", index: 2 }, undefined)).toEqual({ kind: "seat", index: 2 });
  });
  it("does not record a rejected result, so it is re-delivered", () => {
    expect(recordedPick(null, false)).toBeUndefined();
    expect(recordedPick({ kind: "seat", index: 2 }, false)).toBeUndefined();
  });
});
