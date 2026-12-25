import { auroraPark, generateVenue } from "@seatly/venue-core";
import { describe, expect, it } from "vitest";
import { buildPlan, seatOnPlan, sectionOnPlan } from "./plan";

const venue = generateVenue(auroraPark);
const plan = buildPlan(venue.config);
const [, , width, height] = plan.viewBox;

const points = (path: string) =>
  [...path.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])] as const);

describe("plan of the stadium", () => {
  it("keeps every section inside the drawing", () => {
    venue.sections.forEach((_, i) => {
      for (const [x, y] of points(sectionOnPlan(venue.config, i))) {
        expect(Math.abs(x)).toBeLessThanOrEqual(width / 2);
        expect(Math.abs(y)).toBeLessThanOrEqual(height / 2);
      }
    });
  });

  it("puts a seat inside its own section", () => {
    const index = venue.sections.findIndex((s) => s.id === "311");
    const seat = seatOnPlan(venue, venue.seatIndexById.get("311-R25-S8")!);
    const corners = points(sectionOnPlan(venue.config, index));
    const xs = corners.map((p) => p[0]);
    const ys = corners.map((p) => p[1]);
    expect(seat.x).toBeGreaterThan(Math.min(...xs));
    expect(seat.x).toBeLessThan(Math.max(...xs));
    expect(seat.y).toBeGreaterThan(Math.min(...ys));
    expect(seat.y).toBeLessThan(Math.max(...ys));
  });

  it("has the sun at the top, and left and right as seen from across the pitch", () => {
    const at = (id: string) => seatOnPlan(venue, venue.seatIndexById.get(`${id}-R25-S8`)!);
    expect(at("311").y).toBeLessThan(0);
    // Section numbers grow to the right for someone facing the stand.
    expect(at("312").x).toBeGreaterThan(at("311").x);
  });
});
