"use client";

import type { QualityPreset } from "@seatly/seat-picker";
import { auroraEvent } from "@seatly/venue-core";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { DemoPicker } from "../../DemoPicker";
import { parseQuality } from "../../quality-param";

/** Diagnostics: the picker with a fixed preset (`?quality=`) and a readout of its callbacks. */
function StadiumScene() {
  const quality = parseQuality(useSearchParams().get("quality"));
  const [count, setCount] = useState(0);
  const [viewed, setViewed] = useState("none");
  const [continued, setContinued] = useState("none");
  const [preset, setPreset] = useState<QualityPreset | null>(null);

  return (
    <main className="shop">
      <DemoPicker
        event={auroraEvent}
        quality={quality}
        onSelectionChange={(seats) => setCount(seats.length)}
        onViewSeat={(seat) => setViewed(seat.id)}
        onContinue={(seats) => setContinued(seats.map((seat) => seat.id).join(","))}
        onQualityChange={setPreset}
      />
      <p className="readout">
        quality {quality}
        {quality === "auto" && preset ? ` (${preset})` : ""}
        <br />
        selected <span data-testid="selection-count">{count}</span>
        <br />
        viewed <span data-testid="viewed-seat">{viewed}</span>
        <br />
        bought <span data-testid="continued-seats">{continued}</span>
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
