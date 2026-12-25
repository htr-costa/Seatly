import type { Venue } from "./generated-types";

export type Vec3 = { x: number; y: number; z: number };

/** Seat centroid, outward horizontal unit normal and the radius covering all seats. */
export function getSectionFocus(
  venue: Venue,
  sectionIndex: number,
): { center: Vec3; outward: { x: number; z: number }; radius: number } {
  const section = venue.sections[sectionIndex];
  if (!section) throw new RangeError(`Section index ${sectionIndex} is out of range`);
  const { positions, yaw } = venue.seats;
  const end = section.seatStart + section.seatCount;
  let cx = 0;
  let cy = 0;
  let cz = 0;
  let ox = 0;
  let oz = 0;
  for (let i = section.seatStart; i < end; i++) {
    cx += positions[3 * i]!;
    cy += positions[3 * i + 1]!;
    cz += positions[3 * i + 2]!;
    ox += -Math.sin(yaw[i]!);
    oz += -Math.cos(yaw[i]!);
  }
  const count = section.seatCount;
  const center = { x: cx / count, y: cy / count, z: cz / count };
  const len = Math.hypot(ox, oz) || 1;
  let radius = 0;
  for (let i = section.seatStart; i < end; i++) {
    radius = Math.max(
      radius,
      Math.hypot(
        positions[3 * i]! - center.x,
        positions[3 * i + 1]! - center.y,
        positions[3 * i + 2]! - center.z,
      ),
    );
  }
  return { center, outward: { x: ox / len, z: oz / len }, radius };
}
