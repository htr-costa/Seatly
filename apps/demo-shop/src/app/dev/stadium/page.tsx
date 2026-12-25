"use client";

import { auroraPark, createAvailabilitySnapshot, generateVenue } from "@seatly/venue-core";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { parseQuality } from "./quality-param";

const SeatPicker = dynamic(() => import("@seatly/seat-picker").then((m) => m.SeatPicker), {
  ssr: false,
});

function StadiumScene() {
  const quality = parseQuality(useSearchParams().get("quality"));
  const venue = useMemo(() => generateVenue(auroraPark), []);
  const availability = useMemo(() => createAvailabilitySnapshot(venue, 1), [venue]);

  const [count, setCount] = useState(0);
  const [viewed, setViewed] = useState("none");
  const [continued, setContinued] = useState("none");

  return (
    <main style={{ position: "relative", height: "100vh" }}>
      <SeatPicker
        venue={venue}
        availability={availability}
        quality={quality}
        onSelectionChange={(seats) => setCount(seats.length)}
        onViewSeat={(seat) => setViewed(seat.id)}
        onContinue={(seats) => setContinued(seats.map((seat) => seat.id).join(","))}
      />
      <p
        style={{ position: "absolute", top: 40, left: 16, margin: 0, color: "#A9B1C3" }}
        data-testid="selection-count"
      >
        {count}
      </p>
      <p
        style={{ position: "absolute", top: 64, left: 16, margin: 0, color: "#A9B1C3" }}
        data-testid="viewed-seat"
      >
        {viewed}
      </p>
      <p
        style={{ position: "absolute", top: 88, left: 16, margin: 0, color: "#A9B1C3" }}
        data-testid="continued-seats"
      >
        {continued}
      </p>
      <p style={{ position: "absolute", top: 16, left: 16, margin: 0, color: "#A9B1C3" }}>
        {venue.config.name}: {venue.seatCount} seats, quality {quality}
      </p>
    </main>
  );
}

export default function StadiumDevPage() {
  return (
    <Suspense fallback={null}>
      <StadiumScene />
    </Suspense>
  );
}
