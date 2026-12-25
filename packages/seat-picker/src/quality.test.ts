import { describe, expect, it } from "vitest";
import { AutoQuality, getQualitySettings, initialPreset } from "./quality";

describe("getQualitySettings", () => {
  it("caps dpr per preset", () => {
    expect(getQualitySettings("high", 3).dpr).toBe(2);
    expect(getQualitySettings("medium", 3).dpr).toBe(1.5);
    expect(getQualitySettings("low", 3).dpr).toBe(1);
  });

  it("treats bad ratios as 1", () => {
    for (const preset of ["high", "medium", "low"] as const) {
      for (const ratio of [0, -1, Number.NaN, 0.5]) {
        expect(getQualitySettings(preset, ratio).dpr).toBe(1);
      }
    }
  });

  it("keeps large screens inside a pixel budget, smaller for lower presets", () => {
    const pixels = (preset: "high" | "medium" | "low") => {
      const { dpr } = getQualitySettings(preset, 2, 3840, 2160);
      return dpr * dpr * 3840 * 2160;
    };
    expect(pixels("high")).toBeLessThan(6.2e6);
    expect(pixels("medium")).toBeLessThan(pixels("high") * 0.6);
    // The smallest ratio still reads as sharp enough text on signs.
    expect(getQualitySettings("low", 2, 3840, 2160).dpr).toBeGreaterThanOrEqual(0.5);
  });

  it("takes fewer samples per pixel on dense screens, where pixels are already small", () => {
    expect(getQualitySettings("high", 1, 1920, 1080).samples).toBe(4);
    expect(getQualitySettings("high", 2, 1440, 900).samples).toBe(2);
  });

  it("makes each preset cheaper in every dimension that costs time", () => {
    const [low, medium, high] = (["low", "medium", "high"] as const).map((p) =>
      getQualitySettings(p, 2, 1920, 1080),
    );
    for (const [a, b] of [
      [low!, medium!],
      [medium!, high!],
    ] as const) {
      expect(a.dpr).toBeLessThan(b.dpr);
      expect(a.dpr ** 2 * a.samples).toBeLessThan(b.dpr ** 2 * b.samples);
      expect(a.midDistance).toBeLessThan(b.midDistance);
      expect(a.nearCount).toBeLessThan(b.nearCount);
      expect(a.bloomLevels).toBeLessThan(b.bloomLevels);
    }
    expect(low!.effects).toBe(false);
    expect(medium!.effects).toBe(true);
  });
});

describe("initialPreset", () => {
  it("starts low on small phones and medium elsewhere", () => {
    expect(initialPreset({ coarsePointer: true, cores: 8, memoryGb: 4 })).toBe("low");
    expect(initialPreset({ coarsePointer: false, cores: 2, memoryGb: 8 })).toBe("low");
    expect(initialPreset({ coarsePointer: true, cores: 8, memoryGb: 8 })).toBe("medium");
    expect(initialPreset({ coarsePointer: false, cores: 16, memoryGb: 8 })).toBe("medium");
  });
});

describe("AutoQuality", () => {
  /** Runs a device whose frame time depends on the preset; returns the presets it went through. */
  function run(cost: Record<string, number>, start: "low" | "medium" | "high", frames = 6000) {
    const auto = new AutoQuality(start);
    const seen = [auto.preset];
    for (let i = 0; i < frames; i++) {
      // A 60 Hz display never reports less than one refresh; add a little jitter.
      const jitter = ((i * 7919) % 10) / 20;
      if (auto.sample(Math.max(16.7, cost[auto.preset]!) + jitter)) seen.push(auto.preset);
    }
    return seen;
  }

  it("climbs to high on a fast machine and stays", () => {
    expect(run({ low: 2, medium: 4, high: 8 }, "medium")).toEqual(["medium", "high"]);
  });

  it("drops to low on a slow machine and stays", () => {
    expect(run({ low: 18, medium: 30, high: 60 }, "medium")).toEqual(["medium", "low"]);
  });

  it("rescues a device that only manages a few frames per second within seconds", () => {
    for (const frame of [100, 400, 900]) {
      const auto = new AutoQuality("medium");
      let elapsed = 0;
      while (auto.preset === "medium" && elapsed < 60_000) {
        auto.sample(frame);
        elapsed += frame;
      }
      expect(auto.preset).toBe("low");
      expect(elapsed).toBeLessThanOrEqual(Math.max(2500, 12 * frame));
    }
  });

  it("tries a level once, steps back and never swings", () => {
    expect(run({ low: 8, medium: 14, high: 28 }, "medium", 20000)).toEqual([
      "medium",
      "high",
      "medium",
    ]);
    expect(run({ low: 14, medium: 28, high: 50 }, "low", 20000)).toEqual(["low", "medium", "low"]);
  });

  it("ignores pauses and single spikes", () => {
    const auto = new AutoQuality("high");
    for (let i = 0; i < 2000; i++) {
      expect(auto.sample(i % 30 === 0 ? 5000 : i % 11 === 0 ? 45 : 16.7)).toBe(false);
    }
    expect(auto.preset).toBe("high");
  });
});
