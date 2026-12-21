import type { TierConfig } from "./types";

/** Meters outward from the pitch outline for 0-based `row` of `tier`. */
export function rowOffset(tier: TierConfig, row: number): number {
  return tier.startOffset + row * tier.rowDepth;
}

/** Height in meters of the seats in 0-based `row` of `tier`. */
export function rowHeight(tier: TierConfig, row: number): number {
  return tier.baseHeight + row * tier.rowRise;
}
