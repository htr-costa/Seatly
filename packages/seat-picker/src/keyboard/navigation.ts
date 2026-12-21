import type { Venue } from "@seatly/venue-core";

/** Circular step through `order`; `null` starts at the first (dir 1) or last (dir -1). */
export function nextSection(order: readonly number[], current: number | null, dir: 1 | -1): number {
  const at = current === null ? -1 : order.indexOf(current);
  if (at < 0) return dir === 1 ? order[0]! : order[order.length - 1]!;
  return order[(at + dir + order.length) % order.length]!;
}

export type SeatMove = "left" | "right" | "up" | "down";

/**
 * Moves the focused seat inside its section, skipping unavailable seats.
 * "right" is the camera-right of someone facing the section from the pitch side:
 * direction (cos yaw, 0, -sin yaw). "up" is the next row back. No target: `current`.
 */
export function moveSeat(
  venue: Venue,
  availability: Uint8Array,
  current: number,
  move: SeatMove,
): number {
  const section = venue.sections[venue.seats.sectionIndex[current]!]!;
  const rowAt = section.rows.findIndex(
    (r) => current >= r.seatStart && current < r.seatStart + r.seatCount,
  );
  const row = section.rows[rowAt]!;
  const p = venue.seats.positions;

  if (move === "left" || move === "right") {
    if (row.seatCount < 2) return current;
    const yaw = venue.seats.yaw[current]!;
    const rx = Math.cos(yaw);
    const rz = -Math.sin(yaw);
    const probe = current + 1 < row.seatStart + row.seatCount ? current + 1 : current - 1;
    const alongRight =
      (p[probe * 3]! - p[current * 3]!) * rx + (p[probe * 3 + 2]! - p[current * 3 + 2]!) * rz;
    // step = index delta that moves toward the camera-right.
    const rightStep = (probe > current ? 1 : -1) * (alongRight >= 0 ? 1 : -1);
    const step = move === "right" ? rightStep : -rightStep;
    for (
      let i = current + step;
      i >= row.seatStart && i < row.seatStart + row.seatCount;
      i += step
    ) {
      if (availability[i] !== 0) return i;
    }
    return current;
  }

  const dir = move === "up" ? 1 : -1;
  for (let r = rowAt + dir; r >= 0 && r < section.rows.length; r += dir) {
    const target = section.rows[r]!;
    let best = -1;
    let bestD = Infinity;
    for (let i = target.seatStart; i < target.seatStart + target.seatCount; i++) {
      if (availability[i] === 0) continue;
      const dx = p[i * 3]! - p[current * 3]!;
      const dy = p[i * 3 + 1]! - p[current * 3 + 1]!;
      const dz = p[i * 3 + 2]! - p[current * 3 + 2]!;
      const d = dx * dx + dy * dy + dz * dz;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    if (best >= 0) return best;
  }
  return current;
}
