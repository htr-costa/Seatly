"use client";

import { useThree } from "@react-three/fiber";
import { useEffect } from "react";
import { DRAG_THRESHOLD_PX } from "./camera-focus";
import type { InteractionStore } from "./interaction/store";

/**
 * Turns canvas clicks into view changes. A press that travels more than
 * DRAG_THRESHOLD_PX is a camera drag and does nothing. The section under the
 * pointer is read from the store at pointerup, so a click never uses a stale pick.
 */
export function InteractionLayer({ store }: { store: InteractionStore }): null {
  const gl = useThree((s) => s.gl);

  useEffect(() => {
    const el = gl.domElement;
    let down: { x: number; y: number } | null = null;
    const onDown = (e: PointerEvent) => {
      down = e.button === 0 ? { x: e.clientX, y: e.clientY } : null;
    };
    const onUp = (e: PointerEvent) => {
      const start = down;
      down = null;
      if (!start || e.button !== 0) return;
      if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > DRAG_THRESHOLD_PX) return;
      const { view, hoveredSection } = store.getState();
      if (view.kind === "overview") {
        if (hoveredSection !== null) store.enterSection(hoveredSection);
        return;
      }
      if (hoveredSection === null) store.back();
      else if (hoveredSection !== view.sectionIndex) store.enterSection(hoveredSection);
    };
    const onCancel = () => {
      down = null;
    };
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointercancel", onCancel);
    return () => {
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointercancel", onCancel);
    };
  }, [gl, store]);

  return null;
}
