export type InputMode = "keyboard" | "pointer";
export type InputEvent = "key" | "pointermove" | "pointerdown" | "blur";

/** Last input wins: keys switch to keyboard, pointer activity and focus loss back to pointer. */
export function nextInputMode(_mode: InputMode, event: InputEvent): InputMode {
  return event === "key" ? "keyboard" : "pointer";
}

/** GPU pick results (also re-picks caused by camera motion) only write hover in pointer mode. */
export function shouldApplyPick(mode: InputMode): boolean {
  return mode === "pointer";
}

/** Leaving the canvas must not clear keyboard focus. */
export function shouldClearOnLeave(mode: InputMode): boolean {
  return mode === "pointer";
}
