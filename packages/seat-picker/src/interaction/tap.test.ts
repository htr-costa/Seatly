import { describe, expect, it } from "vitest";
import type { PickResult } from "../picking/pick-result";
import { resolveTap, type TapInput } from "./tap";

const overview = { kind: "overview" } as const;
const section = { kind: "section", sectionIndex: 3 } as const;
const inSeat = { kind: "seat", sectionIndex: 3, seatIndex: 42 } as const;
const seat: PickResult = { kind: "seat", index: 42 };
const other: PickResult = { kind: "section", index: 5 };
const tap = (over: Partial<TapInput>) =>
  resolveTap({
    view: section,
    hit: null,
    available: true,
    selected: false,
    pointerType: "mouse",
    shift: false,
    ...over,
  });

describe("resolveTap", () => {
  it("enters the section under the pointer, from the overview or from another section", () => {
    expect(tap({ view: overview, hit: other })).toEqual({ type: "enter", sectionIndex: 5 });
    expect(tap({ hit: other })).toEqual({ type: "enter", sectionIndex: 5 });
    expect(tap({ hit: other, pointerType: "touch" })).toEqual({ type: "enter", sectionIndex: 5 });
  });

  it("dives into a free seat on a mouse click", () => {
    expect(tap({ hit: seat })).toEqual({ type: "dive", seatIndex: 42 });
  });

  it("removes a selected seat, and shift adds a seat without leaving the section", () => {
    expect(tap({ hit: seat, selected: true })).toEqual({ type: "toggle", seatIndex: 42 });
    expect(tap({ hit: seat, shift: true })).toEqual({ type: "toggle", seatIndex: 42 });
  });

  it("does nothing on a taken seat", () => {
    expect(tap({ hit: seat, available: false })).toEqual({ type: "none" });
    expect(tap({ hit: seat, available: false, shift: true })).toEqual({ type: "none" });
  });

  it("a touch selects first and stays: a finger can miss, and there is no hover", () => {
    const touch = { hit: seat, pointerType: "touch" };
    expect(tap(touch)).toEqual({ type: "toggle", seatIndex: 42 });
    expect(tap({ ...touch, selected: true })).toEqual({ type: "toggle", seatIndex: 42 });
    expect(tap({ ...touch, available: false })).toEqual({ type: "inspect", seatIndex: 42 });
  });

  it("goes back on the background, but not when a click falls between two seats", () => {
    expect(tap({ hit: null })).toEqual({ type: "back" });
    expect(tap({ hit: { kind: "section", index: 3 } })).toEqual({ type: "none" });
  });

  it("ignores the background for touches and in the overview", () => {
    expect(tap({ hit: null, pointerType: "touch" })).toEqual({ type: "none" });
    expect(tap({ view: overview, hit: null })).toEqual({ type: "none" });
  });

  it("does nothing in a seat, where dragging looks around", () => {
    expect(tap({ view: inSeat, hit: null })).toEqual({ type: "none" });
    expect(tap({ view: inSeat, hit: other })).toEqual({ type: "none" });
  });
});
