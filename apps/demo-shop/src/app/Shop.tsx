"use client";

import type { PickedSeat } from "@seatly/seat-picker";
import { auroraEvent, auroraPark } from "@seatly/venue-core";
import { useState } from "react";
import { Confirmation } from "./Confirmation";
import { DemoPicker } from "./DemoPicker";

export function Shop() {
  const [bought, setBought] = useState<PickedSeat[] | null>(null);
  return (
    <main className="shop">
      <h1 style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", margin: 0 }}>
        {auroraPark.name} tickets
      </h1>
      <DemoPicker event={auroraEvent} onContinue={setBought} />
      {bought && (
        <Confirmation event={auroraEvent} seats={bought} onClose={() => setBought(null)} />
      )}
    </main>
  );
}
