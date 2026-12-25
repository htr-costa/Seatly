"use client";

import { formatPrice, type PickedSeat } from "@seatly/seat-picker";
import type { EventInfo } from "@seatly/venue-core";
import { useEffect, useRef } from "react";

/** End of the demo: says what would be bought. There is no checkout behind it. */
export function Confirmation({
  event,
  seats,
  onClose,
}: {
  event: EventInfo;
  seats: readonly PickedSeat[];
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    // `showModal` traps the focus, closes on Escape and returns the focus afterwards.
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);
  const total = seats.reduce((sum, s) => sum + s.priceCents, 0);
  return (
    <dialog ref={ref} className="confirm" aria-labelledby="confirm-title" onClose={onClose}>
      <div className="confirm-head">
        <h2 id="confirm-title">{seats.length === 1 ? "Your seat" : "Your seats"}</h2>
        <p>
          {event.home.name} v {event.away.name}
        </p>
        <p>{event.dateLabel}</p>
      </div>
      <ul>
        {seats.map((s) => (
          <li key={s.id}>
            <span>
              Section {s.sectionId}, row {s.row}, seat {s.number}
              {s.accessible ? " (accessible)" : ""}
            </span>
            <strong>{formatPrice(s.priceCents)}</strong>
          </li>
        ))}
      </ul>
      <div className="confirm-end">
        <p className="confirm-total">
          <span>Total</span>
          <span>{formatPrice(total)}</span>
        </p>
        <p className="confirm-note">This is a demo: nothing was reserved or charged.</p>
        <button type="button" onClick={() => ref.current?.close()}>
          Back to the stadium
        </button>
      </div>
    </dialog>
  );
}
