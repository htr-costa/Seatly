import type { QualityOption } from "@seatly/seat-picker";

/** A preset by name; missing or unknown values let the picker choose. */
export function parseQuality(value: string | null): QualityOption {
  return value === "high" || value === "medium" || value === "low" ? value : "auto";
}
