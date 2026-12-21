import { describe, expect, it } from "vitest";
import { resolveClick } from "./click-logic";

describe("resolveClick", () => {
  it("toggles on a single click", () => {
    expect(resolveClick(1)).toBe("toggle");
  });
  it("ensures and views on the second click of a double click", () => {
    expect(resolveClick(2)).toBe("ensure-and-view");
  });
  it("treats triple clicks like double clicks", () => {
    expect(resolveClick(3)).toBe("ensure-and-view");
    expect(resolveClick(7)).toBe("ensure-and-view");
  });
  it("treats a missing detail as a single click", () => {
    expect(resolveClick(0)).toBe("toggle");
  });
});
