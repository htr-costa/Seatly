import { describe, expect, it } from "vitest";
import { nextInputMode, shouldApplyPick, shouldClearOnLeave } from "./input-mode";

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
