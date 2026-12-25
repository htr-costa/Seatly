export type QualityPreset = "high" | "medium" | "low";
/** `auto` starts from a guess about the device and follows the measured frame times. */
export type QualityOption = QualityPreset | "auto";

export type QualitySettings = {
  /** Device pixel ratio the canvas renders at. */
  dpr: number;
  /** Bloom and motion blur through a floating-point composer; off means one direct pass. */
  effects: boolean;
  bloomIntensity: number;
  /** Mip levels of the bloom: fewer are cheaper and tighter. */
  bloomLevels: number;
  /** Multisampling of the composer; the direct pass uses the canvas's own. */
  samples: number;
  /** Sections closer than this use the mid-detail chair, meters. */
  midDistance: number;
  /** Molded chairs around a seated viewer. */
  nearCount: number;
};

type Preset = Omit<QualitySettings, "dpr"> & { maxDpr: number; maxPixels: number };

const PRESETS: Record<QualityPreset, Preset> = {
  high: {
    maxDpr: 2,
    maxPixels: 6_000_000,
    effects: true,
    bloomIntensity: 0.85,
    bloomLevels: 7,
    samples: 4,
    midDistance: 95,
    nearCount: 420,
  },
  medium: {
    maxDpr: 1.5,
    maxPixels: 2_600_000,
    effects: true,
    bloomIntensity: 0.7,
    bloomLevels: 5,
    samples: 2,
    midDistance: 62,
    nearCount: 220,
  },
  low: {
    maxDpr: 1,
    maxPixels: 2_100_000,
    effects: false,
    bloomIntensity: 0,
    bloomLevels: 0,
    samples: 0,
    midDistance: 40,
    nearCount: 90,
  },
};

const MIN_DPR = 0.6;
/** From this ratio on, two samples per pixel look like four: half the memory and bandwidth. */
const DENSE_DPR = 1.5;

/** Settings of a preset for a canvas of `width` x `height` CSS pixels. */
export function getQualitySettings(
  preset: QualityPreset,
  devicePixelRatio: number,
  width = 1280,
  height = 720,
): QualitySettings {
  const { maxDpr, maxPixels, ...rest } = PRESETS[preset];
  const ratio = Number.isFinite(devicePixelRatio) && devicePixelRatio > 0 ? devicePixelRatio : 1;
  const area = Math.max(width * height, 1);
  // The pixel budget protects large and dense screens, where the ratio alone says little.
  const budget = Math.sqrt(maxPixels / area);
  const dpr = Math.max(MIN_DPR, Math.min(Math.max(ratio, 1), maxDpr, budget));
  const samples = dpr >= DENSE_DPR ? Math.min(rest.samples, 2) : rest.samples;
  return { ...rest, dpr: Math.round(dpr * 100) / 100, samples };
}

export type DeviceHints = { coarsePointer: boolean; cores: number; memoryGb: number };

/** Where `auto` starts, before anything was measured. */
export function initialPreset(d: DeviceHints): QualityPreset {
  if (d.cores <= 2 || d.memoryGb <= 2) return "low";
  if (d.coarsePointer && (d.memoryGb <= 4 || d.cores <= 6)) return "low";
  return "medium";
}

const ORDER: readonly QualityPreset[] = ["low", "medium", "high"];

/** Frames above this are pauses (a hidden tab, a debugger), not slow rendering. */
const PAUSE_MS = 2000;
/** Enough frames, or enough time on a slow device, which should not wait for so many. */
const WARMUP = { frames: 20, ms: 400, atLeast: 2 };
const WINDOW = { frames: 45, ms: 800, atLeast: 5 };
/** Slower than about 48 fps in most frames of a window. */
const SLOW_MS = 21;
/** Keeps up with a 60 Hz display. */
const FAST_MS = 18.2;
/** Unusable: one window is proof enough. */
const CRAWL_MS = 70;
const SLOW_WINDOWS = 2;
const FAST_WINDOWS = 3;

/**
 * Follows the frame times and settles. A level that turned out too slow is never tried again, so
 * the quality cannot swing back and forth: at most one climb per level, then only down.
 */
export class AutoQuality {
  private level: number;
  private ceiling = ORDER.length - 1;
  private frames: number[] = [];
  private elapsed = 0;
  private warm = false;
  private slow = 0;
  private fast = 0;

  constructor(start: QualityPreset) {
    this.level = ORDER.indexOf(start);
  }

  get preset(): QualityPreset {
    return ORDER[this.level]!;
  }

  /** Records the interval between two consecutive drawn frames; returns whether to switch. */
  sample(intervalMs: number): boolean {
    if (!(intervalMs > 0) || intervalMs > PAUSE_MS) return false;
    this.frames.push(intervalMs);
    this.elapsed += intervalMs;
    const { frames, ms, atLeast } = this.warm ? WINDOW : WARMUP;
    const count = this.frames.length;
    if (count < frames && (this.elapsed < ms || count < atLeast)) return false;
    const sorted = this.frames.sort((a, b) => a - b);
    const typical = sorted[Math.floor(sorted.length * 0.75)]!;
    this.frames = [];
    this.elapsed = 0;
    if (!this.warm) {
      // Shader compilation and new buffers make the first frames of a level slow.
      this.warm = true;
      return false;
    }
    if (typical > CRAWL_MS) this.slow = SLOW_WINDOWS;
    else this.slow = typical > SLOW_MS ? this.slow + 1 : 0;
    this.fast = typical < FAST_MS ? this.fast + 1 : 0;
    if (this.slow >= SLOW_WINDOWS && this.level > 0) {
      this.ceiling = this.level - 1;
      return this.move(-1);
    }
    if (this.fast >= FAST_WINDOWS && this.level < this.ceiling) return this.move(1);
    return false;
  }

  private move(step: 1 | -1): boolean {
    this.level += step;
    this.slow = 0;
    this.fast = 0;
    this.warm = false;
    return true;
  }
}
