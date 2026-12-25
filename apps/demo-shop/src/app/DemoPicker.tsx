"use client";

import type { SeatPickerHandle, SeatPickerProps } from "@seatly/seat-picker";
import { auroraPark, createAvailabilitySnapshot, generateVenue } from "@seatly/venue-core";
import dynamic from "next/dynamic";
import { useEffect, useMemo, useState } from "react";
import { parseQuality } from "./quality-param";

const SeatPicker = dynamic(() => import("@seatly/seat-picker").then((m) => m.SeatPicker), {
  ssr: false,
});

declare global {
  interface Window {
    /** Set with `?debug=1`: drives the picker from scripts (captures and measurements). */
    __seatly?: SeatPickerHandle;
  }
}

/** The picker with the venue and availability of the demo. */
export function DemoPicker(props: Omit<SeatPickerProps, "venue" | "availability">) {
  const venue = useMemo(() => generateVenue(auroraPark), []);
  const availability = useMemo(() => createAvailabilitySnapshot(venue, 1), [venue]);
  // The picker needs the browser; rendering it after mount also keeps the HTML small.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;
  const params = new URLSearchParams(window.location.search);
  return (
    <SeatPicker
      quality={parseQuality(params.get("quality"))}
      {...props}
      venue={venue}
      availability={availability}
      onReady={(handle) => {
        if (params.get("debug") === "1") window.__seatly = handle;
        props.onReady?.(handle);
      }}
    />
  );
}
