import type { VenueConfig } from "@seatly/venue-core";
import { getStadiumExtent } from "./structure/geometry";

export type CameraLimits = {
  minDistance: number;
  maxDistance: number;
  maxPolarAngle: number;
  initialPosition: [number, number, number];
  target: [number, number, number];
};

/** Initial elevation above the horizon: high enough to see both tiers on every side. */
const INITIAL_ELEVATION = (45 * Math.PI) / 180;
/** Initial distance as a multiple of the larger stadium half-size. */
const INITIAL_DISTANCE_FACTOR = 2.2;
const MIN_DISTANCE = 25;
const MAX_DISTANCE_FACTOR = 1.8;
/** Stops just above the horizon so the camera never dips below the stands. */
const MAX_POLAR_ANGLE = Math.PI / 2 - 0.05;

/** Orbit limits and the starting framing for a venue. Pure data; no three.js. */
export function getCameraLimits(config: VenueConfig): CameraLimits {
  const { halfLength, halfWidth } = getStadiumExtent(config);
  const distance = Math.max(halfLength, halfWidth) * INITIAL_DISTANCE_FACTOR;
  const target: [number, number, number] = [0, 0, 0];
  return {
    minDistance: MIN_DISTANCE,
    maxDistance: distance * MAX_DISTANCE_FACTOR,
    maxPolarAngle: MAX_POLAR_ANGLE,
    initialPosition: [
      0,
      distance * Math.sin(INITIAL_ELEVATION),
      distance * Math.cos(INITIAL_ELEVATION),
    ],
    target,
  };
}
