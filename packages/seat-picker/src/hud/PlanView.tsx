import type { Venue } from "@seatly/venue-core";
import { useMemo } from "react";
import { buildPlan, seatOnPlan, sectionOnPlan } from "./plan";

/** Where the section is in the stadium and, for a seat, the line to the center spot. */
export function PlanView({
  venue,
  section,
  seat,
}: {
  venue: Venue;
  section: number | null;
  seat: number | null;
}) {
  const plan = useMemo(() => buildPlan(venue.config), [venue]);
  const at = seat === null ? null : seatOnPlan(venue, seat);
  return (
    <svg className="seatly-plan" viewBox={plan.viewBox.join(" ")} aria-hidden="true">
      <path d={plan.building} className="seatly-plan-stand" />
      <path d={plan.pitch} className="seatly-plan-pitch" />
      {section !== null && (
        <path d={sectionOnPlan(venue.config, section)} className="seatly-plan-section" />
      )}
      {at && (
        <>
          <line x1={at.x} y1={at.y} x2={0} y2={0} className="seatly-plan-sight" />
          <circle cx={at.x} cy={at.y} r={7} className="seatly-plan-seat" />
        </>
      )}
    </svg>
  );
}
