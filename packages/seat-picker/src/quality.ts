export type QualityPreset = "high" | "medium" | "low";

export type QualitySettings = {
  /** Device pixel ratio the canvas renders at, between 1 and 2. */
  dpr: number;
  bloom: boolean;
  bloomIntensity: number;
  shadows: boolean;
};

const MAX_DPR = 2;

const PRESETS: Record<QualityPreset, Omit<QualitySettings, "dpr"> & { maxDpr: number }> = {
  high: { maxDpr: MAX_DPR, bloom: true, bloomIntensity: 1.1, shadows: false },
  medium: { maxDpr: MAX_DPR, bloom: true, bloomIntensity: 0.7, shadows: false },
  low: { maxDpr: 1, bloom: false, bloomIntensity: 0, shadows: false },
};

/** Settings for a preset. `dpr` is clamped to [1, 2] and to 1 for `low`. */
export function getQualitySettings(
  preset: QualityPreset,
  devicePixelRatio: number,
): QualitySettings {
  const { maxDpr, ...rest } = PRESETS[preset];
  const ratio = Number.isFinite(devicePixelRatio) ? devicePixelRatio : 1;
  return { dpr: Math.min(Math.max(ratio, 1), maxDpr), ...rest };
}
