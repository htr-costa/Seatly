export type Quality = "high" | "medium" | "low";

/** Missing means `high`; any unknown value falls back to `medium`. */
export function parseQuality(value: string | null): Quality {
  if (value === null) return "high";
  return value === "high" || value === "medium" || value === "low" ? value : "medium";
}
