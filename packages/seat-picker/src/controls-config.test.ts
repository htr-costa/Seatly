import { describe, expect, it } from "vitest";
import { MOUSE_BUTTONS, TOUCHES } from "./controls-config";

// camera-controls ACTION: TRUCK 2, SCREEN_PAN 4, OFFSET 8, TOUCH_TRUCK 128, TOUCH_SCREEN_PAN 256,
// TOUCH_OFFSET 512, TOUCH_DOLLY_TRUCK 4096, TOUCH_DOLLY_SCREEN_PAN 8192, TOUCH_DOLLY_OFFSET 16384.
const PAN_ACTIONS = [2, 4, 8, 128, 256, 512, 4096, 8192, 16384];

describe("camera controls config", () => {
  it("offers no pan or truck action on mouse or touch", () => {
    for (const a of [...Object.values(MOUSE_BUTTONS), ...Object.values(TOUCHES)]) {
      expect(PAN_ACTIONS).not.toContain(a);
    }
  });
  it("keeps rotate and dolly", () => {
    expect(MOUSE_BUTTONS.left).toBe(1);
    expect(MOUSE_BUTTONS.wheel).toBe(16);
    expect(TOUCHES.one).toBe(64);
    expect(TOUCHES.two).toBe(32768);
  });
});
