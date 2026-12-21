"use client";

import { auroraPark, createAvailabilitySnapshot, generateVenue } from "@seatly/venue-core";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { Suspense, useMemo } from "react";
import { parseQuality } from "./quality-param";

const StadiumCanvas = dynamic(() => import("@seatly/seat-picker").then((m) => m.StadiumCanvas), {
  ssr: false,
});

function StadiumScene() {
  const quality = parseQuality(useSearchParams().get("quality"));
  const venue = useMemo(() => generateVenue(auroraPark), []);
  const availability = useMemo(() => createAvailabilitySnapshot(venue, 1), [venue]);

  return (
    <main style={{ position: "relative", height: "100vh" }}>
      <StadiumCanvas venue={venue} availability={availability} quality={quality} />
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
