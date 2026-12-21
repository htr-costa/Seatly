import { describe, expect, it } from "vitest";
import { resolveClick, resolveTouchTap } from "./click-logic";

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

describe("resolveTouchTap", () => {
  it("selects an available seat that is not selected", () => {
    expect(resolveTouchTap({ available: true, selected: false })).toBe("select");
  });
  it("removes a selected seat and hides the card", () => {
    expect(resolveTouchTap({ available: true, selected: true })).toBe("remove");
  });
  it("only shows the card of an unavailable seat", () => {
    expect(resolveTouchTap({ available: false, selected: false })).toBe("inspect");
  });
});
