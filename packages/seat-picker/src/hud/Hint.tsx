import type { View } from "../interaction/store";

/** One line of help, with the color keys of the seats while they are on screen. */
export function Hint({ view, touch, empty }: { view: View; touch: boolean; empty: boolean }) {
  if (view.kind === "seat") {
    return (
      <span className="seatly-hint">
        {touch ? "Drag to look around" : "Drag or use the arrows to look around"}
      </span>
    );
  }
  if (view.kind !== "section" || !empty) return null;
  return (
    <span className="seatly-hint">
      <i className="seatly-key" style={{ background: "#34D399" }} />
      Choose a free seat
    </span>
  );
}
