"use client";

import type { Venue } from "@seatly/venue-core";
import { useEffect, useMemo, useRef } from "react";
import { groupSections } from "../fallback/list-model";
import { formatPrice } from "./format";

export type SectionListProps = {
  venue: Venue;
  availability: Uint8Array;
  onFocusSection: (index: number | null) => void;
  onChoose: (index: number) => void;
  onClose: () => void;
};

/** All sections as text: a second way in that needs no aiming. Focus lights them in the scene. */
export function SectionList({
  venue,
  availability,
  onFocusSection,
  onChoose,
  onClose,
}: SectionListProps) {
  const groups = useMemo(() => groupSections(venue, availability), [venue, availability]);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // The first section takes the focus, and closing gives it back to where it was.
    const before = document.activeElement;
    ref.current?.querySelector<HTMLElement>(".seatly-item")?.focus();
    return () => {
      if (before instanceof HTMLElement && before.isConnected) before.focus();
    };
  }, []);
  return (
    <div
      ref={ref}
      className="seatly-panel"
      role="dialog"
      aria-label="Section list"
      onKeyDown={(e) => {
        // The panel handles its own keys: the scene behind it must not react to them.
        e.nativeEvent.stopPropagation();
        if (e.key === "Escape") onClose();
        const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
        if (step === 0) return;
        e.preventDefault();
        const items = [...ref.current!.querySelectorAll<HTMLElement>(".seatly-item")];
        const at = items.indexOf(document.activeElement as HTMLElement);
        items[Math.min(items.length - 1, Math.max(0, at + step))]?.focus();
      }}
    >
      <header>
        <h2>Section list</h2>
        <button
          type="button"
          className="seatly-link"
          style={{ margin: 0, justifyContent: "center" }}
          aria-label="Close"
          onClick={onClose}
        >
          ×
        </button>
      </header>
      <div className="seatly-panel-body" onPointerLeave={() => onFocusSection(null)}>
        {groups.map((g) => (
          <section key={g.title} aria-label={g.title}>
            <h3>{g.title}</h3>
            <ul>
              {g.sections.map((s) => (
                <li key={s.index}>
                  <button
                    type="button"
                    className="seatly-item"
                    data-empty={s.freeCount === 0}
                    onFocus={() => onFocusSection(s.index)}
                    onPointerEnter={() => onFocusSection(s.index)}
                    onClick={() => onChoose(s.index)}
                  >
                    <b>{s.number}</b>
                    <small>
                      {s.freeCount === 0
                        ? "Sold out"
                        : `${s.freeCount} free${s.accessible ? " · Accessible" : ""}`}
                    </small>
                    <span>{formatPrice(s.priceCents)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
