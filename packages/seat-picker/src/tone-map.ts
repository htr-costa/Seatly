import { Color } from "three";

type Rgb = [number, number, number];

// three.js ACESFilmicToneMapping (Stephen Hill fit), exposure 1. Matrices are row-major.
const INPUT = [
  [0.59719, 0.35458, 0.04823],
  [0.076, 0.90834, 0.01566],
  [0.0284, 0.13383, 0.83777],
];
const OUTPUT = [
  [1.60475, -0.53108, -0.07367],
  [-0.10208, 1.10813, -0.00605],
  [-0.00327, -0.07276, 1.07602],
];
const EXPOSURE_BIAS = 1 / 0.6;

const mul = (m: number[][], v: Rgb): Rgb =>
  m.map((row) => row[0]! * v[0] + row[1]! * v[1] + row[2]! * v[2]) as Rgb;

function invert3(m: number[][]): number[][] {
  const [[a, b, c], [d, e, f], [g, h, i]] = m as [number[], number[], number[]] as [
    [number, number, number],
    [number, number, number],
    [number, number, number],
  ];
  const det = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
  return [
    [(e * i - f * h) / det, (c * h - b * i) / det, (b * f - c * e) / det],
    [(f * g - d * i) / det, (a * i - c * g) / det, (c * d - a * f) / det],
    [(d * h - e * g) / det, (b * g - a * h) / det, (a * e - b * d) / det],
  ];
}

const INPUT_INV = invert3(INPUT);
const OUTPUT_INV = invert3(OUTPUT);

const fit = (x: number) =>
  (x * (x + 0.0245786) - 0.000090537) / (x * (0.983729 * x + 0.432951) + 0.238081);

function fitInverse(y: number): number {
  const a = 0.983729 * y - 1;
  const b = 0.432951 * y - 0.0245786;
  const c = 0.238081 * y + 0.000090537;
  if (Math.abs(a) < 1e-12) return Math.max(-c / b, 0);
  const disc = Math.sqrt(Math.max(b * b - 4 * a * c, 0));
  const roots = [(-b + disc) / (2 * a), (-b - disc) / (2 * a)];
  return Math.max(...roots, 0);
}

/** Linear scene color to linear display color, as the renderer or composer ACES pass does. */
export function acesFilmic(rgb: Rgb): Rgb {
  const v = mul(INPUT, [rgb[0] * EXPOSURE_BIAS, rgb[1] * EXPOSURE_BIAS, rgb[2] * EXPOSURE_BIAS]);
  const out = mul(OUTPUT, [fit(v[0]), fit(v[1]), fit(v[2])]);
  return out.map((x) => Math.min(Math.max(x, 0), 1)) as Rgb;
}

/** Linear scene color that `acesFilmic` maps back to `rgb` (for colors below the ACES ceiling). */
export function inverseAcesFilmic(rgb: Rgb): Rgb {
  const y = mul(OUTPUT_INV, rgb);
  const v = mul(INPUT_INV, [fitInverse(y[0]), fitInverse(y[1]), fitInverse(y[2])]);
  return v.map((x) => Math.max(x, 0) / EXPOSURE_BIAS) as Rgb;
}

/**
 * The renderer never tone maps the clear color, but the post-processing
 * composer does. Pre-compensate so the background looks identical either way.
 */
export function composerBackground(hex: string): Rgb {
  const c = new Color(hex);
  return inverseAcesFilmic([c.r, c.g, c.b]);
}
