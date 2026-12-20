import type { Venue } from "./generated-types";

export class AvailabilityError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AvailabilityError";
  }
}

const DEFAULT_OCCUPANCY = 0.35;

/** Folds the 64 bits of a finite number into a uint32 (FNV-1a style). */
function seedToUint32(seed: number): number {
  const view = new DataView(new ArrayBuffer(8));
  view.setFloat64(0, seed === 0 ? 0 : seed); // normalizes -0 to 0
  let hash = 0x811c9dc5;
  for (let i = 0; i < 8; i += 1) {
    hash ^= view.getUint8(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** mulberry32: returns a function yielding floats in [0, 1). */
function mulberry32(state: number): () => number {
  let a = state;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Deterministic simulated availability: 1 = free, 0 = taken, indexed by seat.
 * `occupancy` is the taken fraction in [0, 1] (default 0.35).
 */
export function createAvailabilitySnapshot(
  venue: Venue,
  seed: number,
  options: { occupancy?: number } = {},
): Uint8Array {
  const occupancy = options.occupancy ?? DEFAULT_OCCUPANCY;
  if (!Number.isFinite(seed)) {
    throw new AvailabilityError(`seed must be a finite number, got ${seed}`);
  }
  if (!Number.isFinite(occupancy) || occupancy < 0 || occupancy > 1) {
    throw new AvailabilityError(`occupancy must be a finite number in [0, 1], got ${occupancy}`);
  }
  const random = mulberry32(seedToUint32(seed));
  const snapshot = new Uint8Array(venue.seatCount);
  for (let i = 0; i < snapshot.length; i += 1) {
    snapshot[i] = random() < occupancy ? 0 : 1;
  }
  return snapshot;
}
