import type { EventInfo } from "@seatly/venue-core";

/** Venue name on the left, the match on the right. Plain text over the scene. */
export function Header({ venueName, event }: { venueName: string; event?: EventInfo }) {
  return (
    <div className="seatly-top">
      <p className="seatly-brand">{venueName}</p>
      {event && (
        <div className="seatly-event">
          <div className="seatly-teams">
            <span className="seatly-team">
              <i style={{ background: event.home.color }} />
              {event.home.name}
            </span>
            v
            <span className="seatly-team">
              <i style={{ background: event.away.color }} />
              {event.away.name}
            </span>
          </div>
          <p>
            <span>{event.dateLabel}</span>
            <span className="seatly-dot"> · </span>
            <span>{event.competition}</span>
          </p>
        </div>
      )}
    </div>
  );
}
