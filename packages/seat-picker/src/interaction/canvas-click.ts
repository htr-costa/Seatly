import type { View } from "./store";

export type CanvasClickAction =
  | { type: "enter"; sectionIndex: number }
  | { type: "seat"; seatIndex: number }
  | { type: "back" }
  | { type: "none" };

/**
 * What a click on the canvas does. A hovered seat is acted on first (only seats of
 * the current section are pickable). Otherwise a hovered section (other than the
 * current one when zoomed) is entered, animating the zoom; anything else, the
 * background, goes back to the overview (and does nothing in the overview).
 */
export function resolveCanvasClick(
  view: View,
  hoveredSection: number | null,
  hoveredSeat: number | null,
  pointerType = "mouse",
): CanvasClickAction {
  if (view.kind === "section" && hoveredSeat !== null) {
    return { type: "seat", seatIndex: hoveredSeat };
  }
  if (
    hoveredSection !== null &&
    !(view.kind === "section" && hoveredSection === view.sectionIndex)
  ) {
    return { type: "enter", sectionIndex: hoveredSection };
  }
  // Seats are smaller than a finger: a touch that misses them must not close the section.
  if (view.kind === "overview" || pointerType === "touch") return { type: "none" };
  return { type: "back" };
}
