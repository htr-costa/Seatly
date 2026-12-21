import type { QualityPreset } from "@seatly/seat-picker";

/** Missing means `high`; any unknown value falls back to `medium`. */
export function parseQuality(value: string | null): QualityPreset {
  if (value === null) return "high";
  return value === "high" || value === "medium" || value === "low" ? value : "medium";
}
