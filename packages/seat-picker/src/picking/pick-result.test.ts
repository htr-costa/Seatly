import { describe, expect, it } from "vitest";
import { resolvePickResult } from "./pick-result";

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
