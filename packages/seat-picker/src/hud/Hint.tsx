import type { View } from "../interaction/store";

/** One line of help, with the color key of the free seats while they are on screen. */
export function Hint({ view, empty }: { view: View; empty: boolean }) {
  if (view.kind === "seat") return <span className="seatly-hint">Drag to look around</span>;
  if (view.kind !== "section" || !empty) return null;
  return (
    <span className="seatly-hint">
      <i className="seatly-key" style={{ background: "#34D399" }} />
      Choose a free seat
    </span>
  );
}
