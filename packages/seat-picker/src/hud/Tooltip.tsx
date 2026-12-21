"use client";

import { useEffect, useState, type CSSProperties } from "react";

export interface TooltipProps {
  text: string | null;
  /** Keyboard focus: show at a fixed spot (top center) instead of following the pointer. */
  anchored?: boolean;
}

const OFFSET = 16;
/** Rough size used to keep the tooltip inside the window. */
const MAX_WIDTH = 280;
const HEIGHT = 40;
/** Distance from the top of the window for the keyboard-anchored tooltip. */
const ANCHOR_TOP = 72;

/** Plain DOM tooltip following the pointer; DESIGN.md translucent dark glass. */
export function Tooltip({ text, anchored = false }: TooltipProps) {
  // Pointer state lives here so moving the pointer never re-renders the 3D scene.
  const [{ x, y }, setPointer] = useState({ x: 0, y: 0 });
  useEffect(() => {
    const onMove = (e: PointerEvent) => setPointer({ x: e.clientX, y: e.clientY });
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, []);
  if (text === null) return null;
  const maxLeft = Math.max(0, window.innerWidth - MAX_WIDTH - OFFSET);
  const maxTop = Math.max(0, window.innerHeight - HEIGHT - OFFSET);
  const style: CSSProperties = {
    position: "fixed",
    left: anchored ? "50%" : Math.min(x + OFFSET, maxLeft),
    top: anchored ? ANCHOR_TOP : Math.min(y + OFFSET, maxTop),
    transform: anchored ? "translateX(-50%)" : undefined,
    maxWidth: MAX_WIDTH,
    padding: "8px 12px",
    borderRadius: 12,
    border: "1px solid #2A3550",
    background: "rgba(18, 24, 38, 0.78)",
    backdropFilter: "blur(8px)",
    color: "#F2EEE6",
    fontSize: 14,
    lineHeight: "20px",
    fontVariantNumeric: "tabular-nums",
    pointerEvents: "none",
    zIndex: 10,
  };
  return (
    <div role="tooltip" style={style}>
      {text}
    </div>
  );
}
