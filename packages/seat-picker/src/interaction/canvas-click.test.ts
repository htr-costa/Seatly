import { describe, expect, it } from "vitest";
import { resolveCanvasClick } from "./canvas-click";

const overview = { kind: "overview" } as const;
const zoomed = { kind: "section", sectionIndex: 3 } as const;

describe("resolveCanvasClick", () => {
  it("enters the section under the pointer in the overview", () => {
    expect(resolveCanvasClick(overview, 5)).toEqual({ type: "enter", sectionIndex: 5 });
  });
  it("does nothing on empty background in the overview", () => {
    expect(resolveCanvasClick(overview, null)).toEqual({ type: "none" });
  });
  it("switches to another section when zoomed", () => {
    expect(resolveCanvasClick(zoomed, 4)).toEqual({ type: "enter", sectionIndex: 4 });
  });
  it("does nothing on the current section when zoomed", () => {
    expect(resolveCanvasClick(zoomed, 3)).toEqual({ type: "none" });
  });
  it("goes back on empty background when zoomed", () => {
    expect(resolveCanvasClick(zoomed, null)).toEqual({ type: "back" });
  });
});
