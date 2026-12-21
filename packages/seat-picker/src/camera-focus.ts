import { getSectionFocus, type Venue } from "@seatly/venue-core";

export type CameraPose = {
  position: [number, number, number];
  target: [number, number, number];
};

/** Pixels of pointer travel between down and up beyond which a press is a drag. */
export const DRAG_THRESHOLD_PX = 6;

/** Elevation of the section camera above the horizon. */
const SECTION_ELEVATION = (35 * Math.PI) / 180;
/** Extra room around the section so it does not touch the screen edges. */
const MARGIN = 1.15;
/** Closest the user may dolly in while zoomed on a section. */
const MIN_DISTANCE_FACTOR = 0.3;

/**
 * Camera pose that frames one section from the pitch side. Pure data; no three.js.
 * The distance makes the section's bounding radius fit the vertical field of view.
 */
export function getSectionCamera(
  venue: Venue,
  sectionIndex: number,
  fovDeg = 45,
): CameraPose & { minDistance: number } {
  const { center, outward, radius } = getSectionFocus(venue, sectionIndex);
  const distance = (radius / Math.tan((fovDeg * Math.PI) / 360)) * MARGIN;
  const horizontal = distance * Math.cos(SECTION_ELEVATION);
  return {
    target: [center.x, center.y, center.z],
    position: [
      center.x - outward.x * horizontal,
      center.y + distance * Math.sin(SECTION_ELEVATION),
      center.z - outward.z * horizontal,
    ],
    minDistance: distance * MIN_DISTANCE_FACTOR,
  };
}
