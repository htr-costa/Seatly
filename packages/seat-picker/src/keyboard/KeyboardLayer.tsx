"use client";

import {
  getAdjacentSection,
  getSeatInfo,
  getSectionOrder,
  getSectionSummary,
  type Venue,
} from "@seatly/venue-core";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { InteractionStore } from "../interaction/store";
import { announceSeat, announceSection } from "./announce";
import { isRealPointerMove, type InputEvent } from "./input-mode";
import { moveSeat, nextSection, type SeatMove } from "./navigation";

export interface KeyboardLayerProps {
  venue: Venue;
  store: InteractionStore;
  getAvailability: () => Uint8Array;
  onToggleSeat: (seatIndex: number) => void;
  /** Selects the seat and sits in it. */
  onDive: (seatIndex: number) => void;
  /** Turns the head in a seat, radians. */
  onLook: (yaw: number, pitch: number) => void;
  onZoom: (factor: number) => void;
  /** Reports which input was used last. */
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

const ARROWS: Record<string, { move: SeatMove; x: number; y: number }> = {
  ArrowLeft: { move: "left", x: -1, y: 0 },
  ArrowRight: { move: "right", x: 1, y: 0 },
  ArrowUp: { move: "up", x: 0, y: 1 },
  ArrowDown: { move: "down", x: 0, y: -1 },
};
/** Head turn per key press, radians. */
const LOOK_STEP = 0.16;
const ZOOM_STEP = 1.18;

/**
 * Keyboard navigation for the focusable parent container, plus an aria-live region.
 * Focus is shown through the store's hover state, so highlight and tag are shared with the mouse.
 */
export function KeyboardLayer(props: KeyboardLayerProps) {
  const { venue, store } = props;
  const [message, setMessage] = useState("");
  const regionRef = useRef<HTMLDivElement>(null);
  const order = useMemo(() => getSectionOrder(venue), [venue]);
  const latest = useRef(props);
  latest.current = props;

  useEffect(() => {
    const container = regionRef.current?.parentElement;
    if (!container) return;

    const firstAvailable = (sectionIndex: number): number | null => {
      const availability = latest.current.getAvailability();
      const s = venue.sections[sectionIndex]!;
      // Start in the middle of the section, where the camera looks.
      const row = s.rows[Math.floor(s.rows.length / 2)]!;
      const middle = row.seatStart + Math.floor(row.seatCount / 2);
      for (let step = 0; step < s.seatCount; step++) {
        for (const i of [middle + step, middle - step]) {
          if (i < s.seatStart || i >= s.seatStart + s.seatCount) continue;
          if (availability[i] !== 0) return i;
        }
      }
      return null;
    };
    const describeSeat = (seat: number) =>
      announceSeat(
        getSeatInfo(venue, seat),
        store.getState().selected.includes(seat),
        latest.current.getAvailability()[seat] !== 0,
      );
    const focusSeat = (seat: number | null) => {
      store.hoverSection(null);
      store.hoverSeat(seat);
      if (seat !== null) setMessage(describeSeat(seat));
    };
    const focusSection = (index: number) => {
      store.hoverSection(index);
      setMessage(
        announceSection(getSectionSummary(venue, latest.current.getAvailability(), index)),
      );
    };

    /** Returns whether the key did something. */
    const press = (key: string): boolean => {
      const { view, hoveredSection, hoveredSeat, selected } = store.getState();
      const used = () => latest.current.onInputChange("key");
      const arrow = ARROWS[key];
      const activation = key === "Enter" || key === " ";

      if (key === "+" || key === "=" || key === "-") {
        latest.current.onZoom(key === "-" ? ZOOM_STEP : 1 / ZOOM_STEP);
        return true;
      }
      if (key === "Escape") {
        if (view.kind === "overview") return false;
        store.back();
        used();
        if (view.kind === "seat") focusSeat(view.seatIndex);
        else focusSection(view.sectionIndex);
        return true;
      }

      if (view.kind === "overview") {
        if (arrow) {
          used();
          if (hoveredSection === null || arrow.x !== 0) {
            focusSection(
              nextSection(sameRing(hoveredSection), hoveredSection, arrow.x < 0 ? -1 : 1),
            );
          } else {
            focusSection(getAdjacentSection(venue, hoveredSection, arrow.y > 0 ? 1 : -1));
          }
          return true;
        }
        if (activation && hoveredSection !== null) {
          used();
          store.enterSection(hoveredSection);
          focusSeat(firstAvailable(hoveredSection));
          return true;
        }
        return false;
      }

      if (view.kind === "section") {
        if (arrow) {
          used();
          const seat = hoveredSeat ?? firstAvailable(view.sectionIndex);
          if (seat === null) return true;
          const availability = latest.current.getAvailability();
          focusSeat(hoveredSeat === null ? seat : moveSeat(venue, availability, seat, arrow.move));
          return true;
        }
        if (hoveredSeat === null) return false;
        if (key === " ") {
          used();
          latest.current.onToggleSeat(hoveredSeat);
          focusSeat(hoveredSeat);
          return true;
        }
        if (key === "Enter" || key === "v" || key === "V") {
          used();
          latest.current.onDive(hoveredSeat);
          setMessage(`View from seat. ${describeSeat(hoveredSeat)}`);
          return true;
        }
        return false;
      }

      if (arrow) {
        // Yaw grows to the left of the picture.
        latest.current.onLook(-arrow.x * LOOK_STEP, arrow.y * LOOK_STEP * 0.7);
        return true;
      }
      if (key === " ") {
        latest.current.onToggleSeat(view.seatIndex);
        const now = store.getState().selected !== selected;
        if (now) setMessage(describeSeat(view.seatIndex));
        return true;
      }
      return false;
    };
    /** Left and right walk around the ring of the focused section. */
    const sameRing = (current: number | null): number[] => {
      const tierId = venue.sections[current ?? order[0]!]!.tierId;
      return order.filter((i) => venue.sections[i]!.tierId === tierId);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const target = e.target as HTMLElement;
      // An open list handles its own keys.
      if (target.closest("[role='dialog']")) return;
      const activation = e.key === "Enter" || e.key === " ";
      // The button's own activation wins.
      if (activation && target !== container && target.closest("button")) return;
      // Holding the key that opened a section must not pick a seat in it.
      if (e.repeat && (activation || e.key === "v" || e.key === "V")) {
        e.preventDefault();
        return;
      }
      const { view } = store.getState();
      if (!press(e.key)) return;
      e.preventDefault();
      // The control in focus may belong to the view that was left.
      if (store.getState().view !== view) container.focus({ preventScroll: true });
    };
    // Changes made with a pointer, the list or the footer are announced, too. The keys above say
    // more, after the change, and replace these texts.
    let last = store.getState();
    const unsubscribe = store.subscribe(() => {
      const previous = last;
      last = store.getState();
      const { view, selected } = last;
      if (view !== previous.view) {
        if (view.kind === "overview") setMessage("All sections");
        else if (view.kind === "seat")
          setMessage(`View from seat. ${describeSeat(view.seatIndex)}`);
        else {
          setMessage(
            announceSection(
              getSectionSummary(venue, latest.current.getAvailability(), view.sectionIndex),
            ),
          );
        }
      } else if (selected !== previous.selected) {
        const changed =
          selected.find((i) => !previous.selected.includes(i)) ??
          previous.selected.find((i) => !selected.includes(i));
        if (changed !== undefined) setMessage(describeSeat(changed));
      }
    });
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
      unsubscribe();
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
