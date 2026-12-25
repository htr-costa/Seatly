"use client";

import { getSeatInfo, type Venue } from "@seatly/venue-core";
import type { ReactNode, Ref } from "react";
import type { Action, Place } from "./place";

export type FooterProps = {
  venue: Venue;
  place: Place;
  action: Action | null;
  /** Seats shown as removable chips. */
  selected: readonly number[];
  /** Short instructions and color keys. */
  hint: ReactNode;
  /** Offers the view of a tapped seat. */
  onSeeView: (() => void) | null;
  /** A tapped seat turns the texts on the left into its details. */
  seatDetails: boolean;
  onBack: () => void;
  onAction: () => void;
  onRemove: (seatIndex: number) => void;
  onOpenList: (() => void) | null;
  /** The list is on screen; its button stays, so the focus can return to it. */
  listOpen: boolean;
  listButtonRef: Ref<HTMLButtonElement>;
};

/** Where you are on the left, what you can do on the right. */
export function Footer(p: FooterProps) {
  const { place, action } = p;
  return (
    <div className="seatly-bottom">
      <div
        className="seatly-place"
        {...(p.seatDetails ? { role: "group", "aria-label": `Seat details, ${place.title}` } : {})}
      >
        {place.back !== null && (
          <button type="button" className="seatly-link" onClick={p.onBack}>
            <span aria-hidden="true">‹</span>
            {place.back}
          </button>
        )}
        {place.number !== null && <span className="seatly-number">{place.number}</span>}
        <div>
          <h2>{place.title}</h2>
          <p>{place.detail}</p>
        </div>
      </div>
      <div className="seatly-actions">
        {p.selected.length > 0 && (
          <ul className="seatly-chips" aria-label="Selected seats">
            {p.selected.map((i) => {
              const s = getSeatInfo(p.venue, i);
              return (
                <li key={i}>
                  <button
                    type="button"
                    className="seatly-chip"
                    onClick={() => p.onRemove(i)}
                    aria-label={`Remove section ${s.sectionLabel}, row ${s.row}, seat ${s.number}`}
                  >
                    {s.sectionLabel} · {s.row} · {s.number}
                    <span aria-hidden="true">×</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        <div className="seatly-row">
          {p.hint}
          {p.onOpenList && (
            <button
              ref={p.listButtonRef}
              type="button"
              className="seatly-link"
              aria-haspopup="dialog"
              aria-expanded={p.listOpen}
              onClick={p.onOpenList}
            >
              <span aria-hidden="true">≡</span>
              Section list
            </button>
          )}
          {p.onSeeView && (
            <button type="button" className="seatly-link" onClick={p.onSeeView}>
              See the view
            </button>
          )}
          {action && (
            <button type="button" className="seatly-buy" onClick={p.onAction}>
              <span>{action.label}</span>
              {action.price !== null && <span>{action.price}</span>}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
