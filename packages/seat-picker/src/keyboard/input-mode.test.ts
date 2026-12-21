import { describe, expect, it } from "vitest";
import {
  isRealPointerMove,
  nextInputMode,
  shouldApplyPick,
  shouldClearOnLeave,
} from "./input-mode";

describe("input mode", () => {
  it("ignores picks while the keyboard is the last input", () => {
    expect(shouldApplyPick("keyboard")).toBe(false);
    expect(shouldApplyPick("pointer")).toBe(true);
  });
  it("last input wins", () => {
    expect(nextInputMode("pointer", "key")).toBe("keyboard");
    expect(nextInputMode("keyboard", "pointermove")).toBe("pointer");
    expect(nextInputMode("keyboard", "pointerdown")).toBe("pointer");
    expect(nextInputMode("keyboard", "blur")).toBe("pointer");
    expect(nextInputMode("keyboard", "key")).toBe("keyboard");
  });
  it("keeps keyboard focus when the pointer leaves", () => {
    expect(shouldClearOnLeave("keyboard")).toBe(false);
    expect(shouldClearOnLeave("pointer")).toBe(true);
  });
});

describe("touch input mode", () => {
  it("a touch press switches to touch and the next mouse input back to pointer", () => {
    expect(nextInputMode("pointer", "touchdown")).toBe("touch");
    expect(nextInputMode("keyboard", "touchdown")).toBe("touch");
    expect(nextInputMode("touch", "pointermove")).toBe("pointer");
    expect(nextInputMode("touch", "pointerdown")).toBe("pointer");
    expect(nextInputMode("touch", "key")).toBe("keyboard");
  });
  it("touch pins hover: picks are ignored and leaving does not clear", () => {
    expect(shouldApplyPick("touch")).toBe(false);
    expect(shouldClearOnLeave("touch")).toBe(false);
  });
});

describe("isRealPointerMove", () => {
  it("ignores synthetic moves at the same spot and accepts real ones", () => {
    expect(isRealPointerMove(null, { x: 10, y: 10 })).toBe(true);
    expect(isRealPointerMove({ x: 10, y: 10 }, { x: 11, y: 10 })).toBe(false);
    expect(isRealPointerMove({ x: 10, y: 10 }, { x: 14, y: 10 })).toBe(true);
  });
});
