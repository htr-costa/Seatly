import { DRAG_THRESHOLD_PX, pinchFactor, wheelFactor } from "./gesture";

export type PointerHandlers = {
  /** A pointer rests or moves over the canvas without dragging; canvas pixels. */
  onHover(x: number, y: number, pointerType: string): void;
  onLeave(): void;
  /** `at` is where the pointer is now. */
  onDrag(dx: number, dy: number, at: { x: number; y: number }, pointerType: string): void;
  onZoom(factor: number): void;
  /** A press released without travelling. */
  onTap(x: number, y: number, pointerType: string, shift: boolean): void;
};

/** Turns raw pointer and wheel events of the canvas into hovers, drags, zooms and taps. */
export function attachPointerInput(el: HTMLElement, h: PointerHandlers): () => void {
  const active = new Map<number, { x: number; y: number }>();
  let start: { x: number; y: number } | null = null;
  let dragging = false;

  const local = (e: PointerEvent) => {
    const r = el.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const onDown = (e: PointerEvent) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    active.set(e.pointerId, local(e));
    if (active.size === 1) {
      start = local(e);
      dragging = false;
    } else {
      // A second finger turns the gesture into a pinch: no tap when it ends.
      dragging = true;
    }
    // Synthetic events have no active pointer to capture.
    try {
      el.setPointerCapture(e.pointerId);
    } catch {
      // Dragging still works while the pointer stays over the canvas.
    }
  };
  const onMove = (e: PointerEvent) => {
    const p = local(e);
    const last = active.get(e.pointerId);
    if (!last) {
      h.onHover(p.x, p.y, e.pointerType);
      return;
    }
    if (active.size >= 2) {
      const other = [...active].find(([id]) => id !== e.pointerId)![1];
      h.onZoom(pinchFactor(last, p, other));
      active.set(e.pointerId, p);
      return;
    }
    if (!dragging && start && Math.hypot(p.x - start.x, p.y - start.y) > DRAG_THRESHOLD_PX) {
      dragging = true;
    }
    if (dragging) h.onDrag(p.x - last.x, p.y - last.y, p, e.pointerType);
    active.set(e.pointerId, p);
  };
  const onUp = (e: PointerEvent) => {
    if (!active.delete(e.pointerId)) return;
    if (active.size === 0 && !dragging && start) {
      const p = local(e);
      h.onTap(p.x, p.y, e.pointerType, e.shiftKey);
    }
    if (active.size === 0) start = null;
  };
  const onCancel = (e: PointerEvent) => {
    active.delete(e.pointerId);
    start = null;
    dragging = false;
  };
  const onLeave = (e: PointerEvent) => {
    if (e.pointerType !== "touch" && active.size === 0) h.onLeave();
  };
  const onWheel = (e: WheelEvent) => {
    e.preventDefault();
    h.onZoom(wheelFactor(e.deltaY, e.deltaMode));
  };
  el.addEventListener("pointerdown", onDown);
  el.addEventListener("pointermove", onMove);
  el.addEventListener("pointerup", onUp);
  el.addEventListener("pointercancel", onCancel);
  el.addEventListener("pointerleave", onLeave);
  el.addEventListener("wheel", onWheel, { passive: false });
  return () => {
    el.removeEventListener("pointerdown", onDown);
    el.removeEventListener("pointermove", onMove);
    el.removeEventListener("pointerup", onUp);
    el.removeEventListener("pointercancel", onCancel);
    el.removeEventListener("pointerleave", onLeave);
    el.removeEventListener("wheel", onWheel);
  };
}
