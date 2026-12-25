import type { View } from "./store";

export type CanvasClickAction =
  { type: "enter"; sectionIndex: number } | { type: "back" } | { type: "none" };

/** What a click on the canvas does, given the view and the section under the pointer. */
export function resolveCanvasClick(view: View, hoveredSection: number | null): CanvasClickAction {
  if (view.kind === "overview") {
    return hoveredSection === null
      ? { type: "none" }
      : { type: "enter", sectionIndex: hoveredSection };
  }
  if (hoveredSection === null) return { type: "back" };
  if (hoveredSection === view.sectionIndex) return { type: "none" };
  return { type: "enter", sectionIndex: hoveredSection };
}
