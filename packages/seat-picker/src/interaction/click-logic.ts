export type ClickAction = "toggle" | "ensure-and-view";

/** `detail` is the click's `MouseEvent.detail`: 1 = first click, 2 = second of a double. */
export function resolveClick(detail: number): ClickAction {
  return detail >= 2 ? "ensure-and-view" : "toggle";
}
