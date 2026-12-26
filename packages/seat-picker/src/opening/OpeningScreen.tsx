"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { FIELD, hops, rows, type Place } from "./field";
import { OPENING_CSS, OPENING_LEAVE_MS } from "./styles";

export type OpeningScreenProps = {
  /** Name of the venue that is being opened. */
  name: string;
  /** The picker is there: the screen dissolves and removes itself. */
  done: boolean;
};

/** The mark of Seatly, 64 units wide: a chair whose back is a ticket with a perforation. */
function Chair({ back, seat, holes }: { back: string; seat: string; holes?: string }) {
  return (
    <>
      <path
        fill={back}
        d="M21 6h22a6 6 0 0 1 6 6v7a4 4 0 0 0 0 8v10H15V27a4 4 0 0 0 0-8v-7a6 6 0 0 1 6-6z"
      />
      {holes && (
        <path stroke={holes} strokeWidth="3" strokeDasharray="3.5 3.5" d="M21.750 23h20.500" />
      )}
      <path
        fill={seat}
        d="M9.500 29a2.500 2.500 0 0 1 2.500 2.500V41h40v-9.500a2.500 2.500 0 0 1 5 0V52a6 6 0 0 1-6 6H13a6 6 0 0 1-6-6V31.500A2.500 2.500 0 0 1 9.500 29z"
      />
    </>
  );
}

/** Places a chair over the one that is drawn in the field. */
function over({ x, y, size }: Place): CSSProperties {
  return {
    left: `${(100 * x) / FIELD.width}%`,
    top: `${(100 * y) / FIELD.height}%`,
    width: `${(100 * size) / FIELD.width}%`,
  };
}

/**
 * Covers the picker while it loads: a light goes from chair to chair, as a buyer does, and stays
 * on one. It needs neither three.js nor a script to show, so a host can put it into its HTML.
 * Everything that moves is an opacity on an element of its own, which keeps going while the page
 * is busy building the stadium.
 */
export function OpeningScreen({ name, done }: OpeningScreenProps) {
  const [gone, setGone] = useState(false);
  useEffect(() => {
    if (!done) return;
    const timer = setTimeout(() => setGone(true), OPENING_LEAVE_MS);
    return () => clearTimeout(timer);
  }, [done]);

  if (gone) return null;
  return (
    <div className="seatly-opening" data-done={done}>
      {/* As HTML: React would escape the quotes on the server and not in the browser. */}
      <style dangerouslySetInnerHTML={{ __html: OPENING_CSS }} />
      <div className="seatly-opening-field" aria-hidden="true">
        <svg viewBox={`0 0 ${FIELD.width} ${FIELD.height}`}>
          {rows.map((row, r) =>
            row.places.map(({ x, y, size }) => (
              <g key={`${r} ${x}`} transform={`translate(${x} ${y}) scale(${size / 64})`}>
                <Chair back={row.back} seat={row.seat} />
              </g>
            )),
          )}
        </svg>
        {hops.map((place, i) => (
          <svg
            key={i}
            className="seatly-opening-hop"
            data-last={i === hops.length - 1}
            viewBox="0 0 64 64"
            style={over(place)}
          >
            {i === hops.length - 1 ? (
              <Chair back="#D9F1F5" seat="#FF5D45" holes="#0B1228" />
            ) : (
              <Chair back="#7FE3F5" seat="#4FA9C4" />
            )}
          </svg>
        ))}
      </div>
      <p className="seatly-opening-brand">Seatly</p>
      <p className="seatly-opening-line">See the view before you pick the seat</p>
      {!done && (
        <p className="seatly-opening-status" role="status">
          <span>Opening {name}</span>
          <span className="seatly-opening-late">
            This is taking long. Reload the page to try again.
          </span>
        </p>
      )}
    </div>
  );
}
