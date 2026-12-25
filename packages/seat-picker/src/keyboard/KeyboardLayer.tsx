"use client";

import { getSeatInfo, getSectionOrder, getSectionSummary, type Venue } from "@seatly/venue-core";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { InteractionStore } from "../interaction/store";
import { isRealPointerMove, type InputEvent } from "./input-mode";
import { announceSeat, announceSection } from "./announce";
import { moveSeat, nextSection, type SeatMove } from "./navigation";

export interface KeyboardLayerProps {
  venue: Venue;
  store: InteractionStore;
  getAvailability: () => Uint8Array;
  /** Same handler as the mouse: detail 1 toggles, detail 2 selects and opens the view. */
  onSeatAction: (seatIndex: number, detail: number) => void;
  /** Reports which input was used last, so the tooltip can anchor to a fixed spot. */
  onInputChange: (event: InputEvent) => void;
}

const VISUALLY_HIDDEN: CSSProperties = {
  position: "absolute",
  width: 1,
  height: 1,
  overflow: "hidden",
  clip: "rect(0 0 0 0)",
  whiteSpace: "nowrap",
};

const ARROWS: Record<string, { move: SeatMove; dir: 1 | -1 }> = {
  ArrowLeft: { move: "left", dir: -1 },
  ArrowRight: { move: "right", dir: 1 },
  ArrowUp: { move: "up", dir: -1 },
  ArrowDown: { move: "down", dir: 1 },
};

/**
 * Keyboard navigation for the focusable parent container, plus an aria-live region.
 * Focus is shown through the store's hover state, so outline and tooltip are shared with the mouse.
 */
export function KeyboardLayer({
  venue,
  store,
  getAvailability,
  onSeatAction,
  onInputChange,
}: KeyboardLayerProps) {
  const [message, setMessage] = useState("");
  const regionRef = useRef<HTMLDivElement>(null);
  const order = useMemo(() => getSectionOrder(venue), [venue]);
  const latest = useRef({ getAvailability, onSeatAction, onInputChange });
  latest.current = { getAvailability, onSeatAction, onInputChange };

  useEffect(() => {
    const container = regionRef.current?.parentElement;
    if (!container) return;

    const firstAvailable = (sectionIndex: number): number | null => {
      const availability = latest.current.getAvailability();
      const s = venue.sections[sectionIndex]!;
      for (let i = s.seatStart; i < s.seatStart + s.seatCount; i++) {
        if (availability[i] !== 0) return i;
      }
      return null;
    };
    const focusSeat = (seat: number | null) => {
      store.hoverSeat(seat);
      if (seat === null) return;
      const availability = latest.current.getAvailability();
      setMessage(
        announceSeat(
          getSeatInfo(venue, seat),
          store.getState().selected.includes(seat),
          availability[seat] !== 0,
        ),
      );
    };
    const focusSection = (index: number) => {
      store.hoverSection(index);
      setMessage(
        announceSection(getSectionSummary(venue, latest.current.getAvailability(), index)),
      );
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const onButton = e.target !== container && (e.target as HTMLElement).closest("button");
      const activation = e.key === "Enter" || e.key === " ";
      if (onButton && activation) return; // the button's own activation wins
      const state = store.getState();
      let handled = true;

      if (e.key === "Escape") {
        if (state.view.kind !== "section") return;
        const from = state.view.sectionIndex;
        store.back();
        latest.current.onInputChange("key");
        focusSection(from);
      } else if (e.key in ARROWS) {
        const { move, dir } = ARROWS[e.key]!;
        latest.current.onInputChange("key");
        if (state.view.kind === "overview") {
          focusSection(nextSection(order, state.hoveredSection, dir));
        } else {
          const cur = state.hoveredSeat ?? firstAvailable(state.view.sectionIndex);
          if (cur === null) return;
          focusSeat(
            state.hoveredSeat === null
              ? cur
              : moveSeat(venue, latest.current.getAvailability(), cur, move),
          );
        }
      } else if (activation) {
        latest.current.onInputChange("key");
        if (state.view.kind === "overview") {
          if (state.hoveredSection === null) return;
          const target = state.hoveredSection;
          store.enterSection(target);
          focusSeat(firstAvailable(target));
        } else if (state.hoveredSeat !== null) {
          latest.current.onSeatAction(state.hoveredSeat, 1);
          focusSeat(state.hoveredSeat);
        }
      } else if ((e.key === "v" || e.key === "V") && state.view.kind === "section") {
        if (state.hoveredSeat === null) return;
        latest.current.onSeatAction(state.hoveredSeat, 2);
        focusSeat(state.hoveredSeat);
      } else {
        handled = false;
      }
      if (handled) e.preventDefault();
    };
    const onFocusOut = (e: FocusEvent) => {
      if (e.relatedTarget instanceof Node && container.contains(e.relatedTarget)) return;
      store.hoverSection(null);
      store.hoverSeat(null);
      latest.current.onInputChange("blur");
      setMessage("");
    };
    let lastPointer: { x: number; y: number } | null = null;
    const onPointerMove = (e: PointerEvent) => {
      // Touch drags are camera gestures, not a switch back to mouse hover.
      if (e.pointerType === "touch") return;
      const next = { x: e.clientX, y: e.clientY };
      // Tiny or repeated moves (layout shifts under a resting mouse) do not end keyboard mode.
      if (!isRealPointerMove(lastPointer, next)) return;
      lastPointer = next;
      latest.current.onInputChange("pointermove");
    };

    container.addEventListener("keydown", onKeyDown);
    container.addEventListener("focusout", onFocusOut);
    container.addEventListener("pointermove", onPointerMove, { passive: true });
    return () => {
      container.removeEventListener("keydown", onKeyDown);
      container.removeEventListener("focusout", onFocusOut);
      container.removeEventListener("pointermove", onPointerMove);
    };
  }, [venue, store, order]);

  return (
    <div ref={regionRef} aria-live="polite" aria-atomic="true" style={VISUALLY_HIDDEN}>
      {message}
    </div>
  );
}
