"use client";

import { getSeatInfo, type EventInfo, type Venue } from "@seatly/venue-core";
import type { Action, Place } from "./place";
import { PlanView } from "./PlanView";

export type TicketProps = {
  venue: Venue;
  event?: EventInfo;
  place: Place;
  /** Marked on the plan. */
  section: number | null;
  seat: number | null;
  action: Action | null;
  /** Printed on the stub while there is no action. */
  nextStep: string;
  /** Seats already chosen: stubs above the ticket, each one a button that removes it. */
  selected: readonly number[];
  /** Offers the view of a tapped seat. */
  onSeeView: (() => void) | null;
  /** A tapped seat turns the ticket into its details. */
  seatDetails: boolean;
  /** One line over the ticket, for gestures nobody can see. */
  hint: string | null;
  onAction: () => void;
  onRemove: (seatIndex: number) => void;
};

function Field({ name, value }: { name: string; value: string | null }) {
  return (
    <div data-empty={value === null}>
      <dt>{name}</dt>
      <dd>{value ?? <span className="seatly-sr">not chosen</span>}</dd>
    </div>
  );
}

/**
 * The whole interface is one match ticket. It fills in as the visitor chooses a section, a row and
 * a seat, and its stub is always the next step.
 */
export function Ticket(p: TicketProps) {
  const { place, action, event } = p;
  return (
    <div className="seatly-bottom">
      {(p.selected.length > 0 || p.hint !== null) && (
        <div className="seatly-above">
          <span className="seatly-hint">{p.hint}</span>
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
                      <b>{s.sectionLabel}</b>
                      <span>
                        {s.row}/{s.number}
                      </span>
                      <svg viewBox="0 0 16 16" aria-hidden="true">
                        <path d="m4 4 8 8M12 4l-8 8" />
                      </svg>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
      <div className="seatly-ticket">
        <div className="seatly-main">
          <div className="seatly-strip">
            <strong>{p.venue.config.name}</strong>
            {event && (
              <>
                <span>
                  {event.home.name} v {event.away.name}
                </span>
                <span className="seatly-date">{event.dateLabel}</span>
              </>
            )}
          </div>
          <div
            className="seatly-place"
            {...(p.seatDetails
              ? {
                  role: "group",
                  "aria-label": `Seat details, row ${place.row}, seat ${place.seat}`,
                }
              : {})}
          >
            <PlanView venue={p.venue} section={p.section} seat={p.seat} />
            <div className="seatly-title">
              <h2>{place.title}</h2>
              <p>{place.detail}</p>
            </div>
            <dl>
              <Field name="Section" value={place.section} />
              <Field name="Row" value={place.row} />
              <Field name="Seat" value={place.seat} />
            </dl>
          </div>
        </div>
        {p.onSeeView && (
          <button type="button" className="seatly-view" onClick={p.onSeeView}>
            See the view
          </button>
        )}
        {action ? (
          <button type="button" className="seatly-stub" onClick={p.onAction}>
            <span>{action.label}</span> {action.price !== null && <strong>{action.price}</strong>}
          </button>
        ) : (
          <p className="seatly-stub" data-blank="true">
            {p.nextStep}
          </p>
        )}
      </div>
    </div>
  );
}
