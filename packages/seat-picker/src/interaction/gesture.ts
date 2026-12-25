/** Pixels of pointer travel between down and up beyond which a press is a drag. */
export const DRAG_THRESHOLD_PX = 6;

type Point = { x: number; y: number };

/** Zoom factor of a wheel event: below 1 moves closer. One notch is about 12%. */
export function wheelFactor(deltaY: number, deltaMode: number): number {
  // Line and page modes report small numbers; a line is about 33 pixels here.
  const pixels = deltaY * (deltaMode === 0 ? 1 : deltaMode === 1 ? 33 : 400);
  return Math.exp(Math.min(240, Math.max(-240, pixels)) * 0.0012);
}

/** Zoom factor when one finger moves from `last` to `next` while `other` stays. */
export function pinchFactor(last: Point, next: Point, other: Point): number {
  const before = Math.hypot(last.x - other.x, last.y - other.y);
  const after = Math.hypot(next.x - other.x, next.y - other.y);
  return Math.min(1.25, Math.max(0.8, before / Math.max(after, 1)));
}
