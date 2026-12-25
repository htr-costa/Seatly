import type { PickResult } from "../picking/pick-result";
import type { View } from "./store";

export type TapInput = {
  view: View;
  hit: PickResult;
  /** State of the seat under the pointer, when `hit` is one. */
  available: boolean;
  selected: boolean;
  pointerType: string;
  shift: boolean;
};

export type TapAction =
  | { type: "enter"; sectionIndex: number }
  /** Select the seat and sit in it. */
  | { type: "dive"; seatIndex: number }
  | { type: "toggle"; seatIndex: number }
  /** Show the details of a taken seat. */
  | { type: "inspect"; seatIndex: number }
  | { type: "back" }
  | { type: "none" };

/** What a click or tap on the canvas does. */
export function resolveTap({
  view,
  hit,
  available,
  selected,
  pointerType,
  shift,
}: TapInput): TapAction {
  const touch = pointerType === "touch";
  if (view.kind === "seat") return { type: "none" };
  if (hit === null) return view.kind === "overview" || touch ? { type: "none" } : { type: "back" };
  if (hit.kind === "section") {
    const same = view.kind === "section" && hit.index === view.sectionIndex;
    return same ? { type: "none" } : { type: "enter", sectionIndex: hit.index };
  }
  const seatIndex = hit.index;
  if (!available) return touch ? { type: "inspect", seatIndex } : { type: "none" };
  if (selected || shift || touch) return { type: "toggle", seatIndex };
  return { type: "dive", seatIndex };
}
