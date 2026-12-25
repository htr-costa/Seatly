export type InputMode = "keyboard" | "pointer" | "touch";
export type InputEvent = "key" | "pointermove" | "pointerdown" | "touchdown" | "blur";

/**
 * Last input wins: keys switch to keyboard, a touch press to touch (no hover: the tapped
 * seat stays pinned), mouse activity and focus loss back to pointer.
 */
export function nextInputMode(mode: InputMode, event: InputEvent): InputMode {
  if (event === "key") return "keyboard";
  if (event === "blur" && mode === "touch") return mode;
  return event === "touchdown" ? "touch" : "pointer";
}

/**
 * Whether the pointer owns the hover. The keyboard focus and a tapped (pinned) seat survive a
 * resting mouse, camera motion and the pointer leaving the canvas.
 */
export function pointerOwnsHover(mode: InputMode): boolean {
  return mode === "pointer";
}

/** Pointer movement below this many px is treated as a synthetic move (e.g. after a layout shift). */
export const MOVE_THRESHOLD_PX = 3;

export function isRealPointerMove(
  last: { x: number; y: number } | null,
  next: { x: number; y: number },
): boolean {
  return last === null || Math.hypot(next.x - last.x, next.y - last.y) >= MOVE_THRESHOLD_PX;
}
