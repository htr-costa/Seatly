import { describe, expect, it } from "vitest";
import { getQualitySettings } from "./quality";

describe("getQualitySettings", () => {
  it("caps dpr at 2", () => {
    expect(getQualitySettings("high", 3).dpr).toBeLessThanOrEqual(2);
    expect(getQualitySettings("medium", 4).dpr).toBe(2);
  });

  it("never goes below 1, even for bad input", () => {
    for (const preset of ["high", "medium", "low"] as const) {
      expect(getQualitySettings(preset, 0.5).dpr).toBeGreaterThanOrEqual(1);
      expect(getQualitySettings(preset, 0).dpr).toBe(1);
      expect(getQualitySettings(preset, Number.NaN).dpr).toBe(1);
    }
  });

  it("low disables bloom and shadows; low always renders at dpr 1", () => {
    const low = getQualitySettings("low", 1);
    expect(low.bloom).toBe(false);
    expect(low.shadows).toBe(false);
    expect(getQualitySettings("low", 3).dpr).toBe(1);
  });

  it("high and medium enable bloom, high stronger", () => {
    const high = getQualitySettings("high", 1);
    const medium = getQualitySettings("medium", 1);
    expect(high.bloom).toBe(true);
    expect(medium.bloom).toBe(true);
    expect(high.bloomIntensity).toBeGreaterThan(medium.bloomIntensity);
  });
});
