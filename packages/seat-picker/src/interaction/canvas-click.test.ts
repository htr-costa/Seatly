import { describe, expect, it } from "vitest";
import { resolveCanvasClick } from "./canvas-click";

const overview = { kind: "overview" } as const;
const zoomed = { kind: "section", sectionIndex: 3 } as const;

describe("resolveCanvasClick", () => {
  it("enters the section under the pointer in the overview", () => {
    expect(resolveCanvasClick(overview, 5, null)).toEqual({ type: "enter", sectionIndex: 5 });
  });
  it("does nothing on empty background in the overview", () => {
    expect(resolveCanvasClick(overview, null, null)).toEqual({ type: "none" });
  });
  it("acts on the seat under the pointer when zoomed", () => {
    expect(resolveCanvasClick(zoomed, null, 42)).toEqual({ type: "seat", seatIndex: 42 });
  });
  it("ignores a stale section hover when zoomed", () => {
    expect(resolveCanvasClick(zoomed, 5, null)).toEqual({ type: "back" });
    expect(resolveCanvasClick(zoomed, 5, 42)).toEqual({ type: "seat", seatIndex: 42 });
  });
  it("goes back on empty background when zoomed", () => {
    expect(resolveCanvasClick(zoomed, null, null)).toEqual({ type: "back" });
  });
});
