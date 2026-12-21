import type { View } from "./store";

export type CanvasClickAction =
  | { type: "enter"; sectionIndex: number }
  | { type: "seat"; seatIndex: number }
  | { type: "back" }
  | { type: "none" };

/**
 * What a click on the canvas does. In the overview the hovered section is entered.
 * When zoomed only seats of the current section are pickable (section hover is
 * stale and ignored): a seat is acted on, the background goes back to the
 * overview, from where another section can be picked.
 */
export function resolveCanvasClick(
  view: View,
  hoveredSection: number | null,
  hoveredSeat: number | null,
): CanvasClickAction {
  if (view.kind === "overview") {
    return hoveredSection === null
      ? { type: "none" }
      : { type: "enter", sectionIndex: hoveredSection };
  }
  return hoveredSeat === null ? { type: "back" } : { type: "seat", seatIndex: hoveredSeat };
}
