"use client";

import { useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import { DRAG_THRESHOLD_PX } from "./camera-focus";
import { resolveCanvasClick } from "./interaction/canvas-click";
import type { InteractionStore } from "./interaction/store";

export type SeatClickHandler = (seatIndex: number, detail: number) => void;

/**
 * Turns canvas clicks into view changes. A press that travels more than
 * DRAG_THRESHOLD_PX is a camera drag and does nothing. The section under the
 * pointer is read from the store at pointerup, so a click never uses a stale pick.
 */
export function InteractionLayer({
  store,
  onSeatClick,
}: {
  store: InteractionStore;
  onSeatClick: SeatClickHandler;
}): null {
  const gl = useThree((s) => s.gl);
  const seatClickRef = useRef(onSeatClick);
  seatClickRef.current = onSeatClick;

  useEffect(() => {
    const el = gl.domElement;
    let down: { x: number; y: number } | null = null;
    const onDown = (e: PointerEvent) => {
      down = e.button === 0 ? { x: e.clientX, y: e.clientY } : null;
    };
    const onClick = (e: MouseEvent) => {
      const start = down;
      down = null;
      if (!start || e.button !== 0) return;
      if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > DRAG_THRESHOLD_PX) return;
      const { view, hoveredSection, hoveredSeat } = store.getState();
      const action = resolveCanvasClick(view, hoveredSection, hoveredSeat);
      if (action.type === "enter") store.enterSection(action.sectionIndex);
      else if (action.type === "back") store.back();
      else if (action.type === "seat") seatClickRef.current(action.seatIndex, e.detail);
    };
    const onCancel = () => {
      down = null;
    };
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("click", onClick);
    el.addEventListener("pointercancel", onCancel);
    return () => {
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("click", onClick);
      el.removeEventListener("pointercancel", onCancel);
    };
  }, [gl, store]);

  return null;
}
