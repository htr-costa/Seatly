import type { Venue } from "./generated-types";
import { createOutline } from "./outline";
import { rowHeight, rowOffset } from "./rows";

export type Vec3 = { x: number; y: number; z: number };

/**
 * Closed outline of a section at seat level, counter-clockwise seen from above,
 * without repeating the first point. Follows the first row along the span,
 * then returns along the last row. `samples` points per edge.
 */
export function getSectionPolygon(venue: Venue, sectionIndex: number, samples = 12): Vec3[] {
  const generated = venue.sections[sectionIndex];
  const section = venue.config.sections[sectionIndex];
  if (!generated || !section) {
    throw new RangeError(`Section index ${sectionIndex} is out of range`);
  }
  const { config } = venue;
  const tier = config.tiers.find((t) => t.id === section.tierId)!;
  const outline = createOutline({
    length: config.pitch.length,
    width: config.pitch.width,
    cornerRadius: config.cornerRadius,
  });
  const first = generated.rows[0]!.index;
  const last = generated.rows[generated.rows.length - 1]!.index;
  const n = Math.max(1, Math.floor(samples));
  const { from, to } = section.span;

  const edge = (row: number, reverse: boolean): Vec3[] => {
    const offset = rowOffset(tier, row);
    const y = rowHeight(tier, row);
    const pts: Vec3[] = [];
    for (let i = 0; i <= n; i++) {
      const t = reverse ? 1 - i / n : i / n;
      const p = outline.point(from + (to - from) * t, offset);
      pts.push({ x: p.x, y, z: p.z });
    }
    return pts;
  };

  const ring = [...edge(first, false), ...edge(last, true)];
  let area = 0;
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i]!;
    const q = ring[(i + 1) % ring.length]!;
    area += p.x * -q.z - q.x * -p.z;
  }
  return area < 0 ? ring.reverse() : ring;
}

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
