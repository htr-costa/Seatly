export type ClickAction = "toggle" | "ensure-and-view";

/** `detail` is the click's `MouseEvent.detail`: 1 = first click, 2 = second of a double. */
export function resolveClick(detail: number): ClickAction {
  return detail >= 2 ? "ensure-and-view" : "toggle";
}

export type TouchTapAction = "select" | "remove" | "inspect";

/** A tap on a seat while zoomed: toggle an available seat, or only inspect an unavailable one. */
export function resolveTouchTap(seat: { available: boolean; selected: boolean }): TouchTapAction {
  if (!seat.available) return "inspect";
  return seat.selected ? "remove" : "select";
}
