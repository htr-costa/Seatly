"use client";

import { auroraPark, createAvailabilitySnapshot, generateVenue } from "@seatly/venue-core";
import dynamic from "next/dynamic";
import { useMemo } from "react";

const StadiumCanvas = dynamic(() => import("@seatly/seat-picker").then((m) => m.StadiumCanvas), {
  ssr: false,
});

export default function StadiumDevPage() {
  const venue = useMemo(() => generateVenue(auroraPark), []);
  const availability = useMemo(() => createAvailabilitySnapshot(venue, 1), [venue]);

  return (
    <main style={{ position: "relative", height: "100vh" }}>
      <StadiumCanvas venue={venue} availability={availability} />
      <p style={{ position: "absolute", top: 16, left: 16, margin: 0, color: "#A9B1C3" }}>
        {venue.config.name}: {venue.seatCount} seats
      </p>
    </main>
  );
}
