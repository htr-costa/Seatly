import { describe, expect, it } from "vitest";
import { isRealPointerMove, nextInputMode, pointerOwnsHover } from "./input-mode";

describe("input mode", () => {
  it("keeps the keyboard focus while the mouse rests or leaves", () => {
    expect(pointerOwnsHover("keyboard")).toBe(false);
    expect(pointerOwnsHover("pointer")).toBe(true);
  });
  it("last input wins", () => {
    expect(nextInputMode("pointer", "key")).toBe("keyboard");
    expect(nextInputMode("keyboard", "pointermove")).toBe("pointer");
    expect(nextInputMode("keyboard", "pointerdown")).toBe("pointer");
    expect(nextInputMode("keyboard", "blur")).toBe("pointer");
    expect(nextInputMode("keyboard", "key")).toBe("keyboard");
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
  it("stays in touch when the tapped control disappears and the focus goes nowhere", () => {
    expect(nextInputMode("touch", "blur")).toBe("touch");
  });
  it("pins the tapped seat", () => {
    expect(pointerOwnsHover("touch")).toBe(false);
  });
});

describe("isRealPointerMove", () => {
  it("ignores synthetic moves at the same spot and accepts real ones", () => {
    expect(isRealPointerMove(null, { x: 10, y: 10 })).toBe(true);
    expect(isRealPointerMove({ x: 10, y: 10 }, { x: 11, y: 10 })).toBe(false);
    expect(isRealPointerMove({ x: 10, y: 10 }, { x: 14, y: 10 })).toBe(true);
  });
});
