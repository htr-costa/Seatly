import type { Venue } from "./generated-types";
import { createOutline } from "./outline";

/**
 * Stroke font for names spelled with seats. Glyphs are polylines in a unit box (x to the right,
 * y up); a seat belongs to the letter when it is within half a stroke of a line. Strokes stay
 * even at any size, which a scaled bitmap font would not.
 */
type Point = readonly [x: number, y: number];
type Glyph = readonly (readonly Point[])[];

/** Rounded corner from `a` to `b` bulging toward `corner`, as a quadratic curve. */
function bend(a: Point, corner: Point, b: Point): Point[] {
  const out: Point[] = [];
  for (let i = 0; i <= 5; i++) {
    const t = i / 5;
    const k = 1 - t;
    out.push([
      k * k * a[0] + 2 * k * t * corner[0] + t * t * b[0],
      k * k * a[1] + 2 * k * t * corner[1] + t * t * b[1],
    ]);
  }
  return out;
}

/** Closed rounded box; `r` is the corner size as a fraction of the box. */
function ring(x0: number, y0: number, x1: number, y1: number, r = 0.3): Point[] {
  const rx = (x1 - x0) * r;
  const ry = (y1 - y0) * r;
  return [
    ...bend([x0, y0 + ry], [x0, y0], [x0 + rx, y0]),
    ...bend([x1 - rx, y0], [x1, y0], [x1, y0 + ry]),
    ...bend([x1, y1 - ry], [x1, y1], [x1 - rx, y1]),
    ...bend([x0 + rx, y1], [x0, y1], [x0, y1 - ry]),
    [x0, y0 + ry],
  ];
}

/** "D"-shaped bowl attached to the left stem, between two heights. */
const bowl = (y0: number, y1: number, x = 1): Point[] => [
  [0, y1],
  [x - 0.35, y1],
  ...bend([x - 0.35, y1], [x, y1], [x, (y0 + y1) / 2]),
  ...bend([x, (y0 + y1) / 2], [x, y0], [x - 0.35, y0]),
  [0, y0],
];

const stem: Point[] = [
  [0, 0],
  [0, 1],
];

const GLYPHS: Record<string, Glyph> = {
  A: [
    [
      [0, 0],
      [0.42, 1],
      [0.58, 1],
      [1, 0],
    ],
    [
      [0.15, 0.3],
      [0.85, 0.3],
    ],
  ],
  B: [stem, bowl(0.52, 1, 0.92), bowl(0, 0.52)],
  C: [
    [
      [1, 0.74],
      ...bend([1, 0.74], [1, 1], [0.65, 1]),
      [0.35, 1],
      ...bend([0.35, 1], [0, 1], [0, 0.7]),
      [0, 0.3],
      ...bend([0, 0.3], [0, 0], [0.35, 0]),
      [0.65, 0],
      ...bend([0.65, 0], [1, 0], [1, 0.26]),
    ],
  ],
  D: [stem, bowl(0, 1)],
  E: [
    [
      [1, 1],
      [0, 1],
      [0, 0],
      [1, 0],
    ],
    [
      [0, 0.52],
      [0.8, 0.52],
    ],
  ],
  F: [
    [
      [1, 1],
      [0, 1],
      [0, 0],
    ],
    [
      [0, 0.52],
      [0.8, 0.52],
    ],
  ],
  G: [
    [
      [1, 0.76],
      ...bend([1, 0.76], [1, 1], [0.65, 1]),
      [0.35, 1],
      ...bend([0.35, 1], [0, 1], [0, 0.7]),
      [0, 0.3],
      ...bend([0, 0.3], [0, 0], [0.35, 0]),
      [0.65, 0],
      ...bend([0.65, 0], [1, 0], [1, 0.28]),
      [1, 0.48],
      [0.55, 0.48],
    ],
  ],
  H: [
    stem,
    [
      [1, 0],
      [1, 1],
    ],
    [
      [0, 0.5],
      [1, 0.5],
    ],
  ],
  I: [
    [
      [0.5, 0],
      [0.5, 1],
    ],
  ],
  J: [
    [
      [1, 1],
      [1, 0.3],
      ...bend([1, 0.3], [1, 0], [0.6, 0]),
      [0.4, 0],
      ...bend([0.4, 0], [0, 0], [0, 0.3]),
    ],
  ],
  K: [
    stem,
    [
      [1, 1],
      [0.05, 0.42],
    ],
    [
      [0.35, 0.6],
      [1, 0],
    ],
  ],
  L: [
    [
      [0, 1],
      [0, 0],
      [1, 0],
    ],
  ],
  M: [
    [
      [0, 0],
      [0, 1],
      [0.5, 0.4],
      [1, 1],
      [1, 0],
    ],
  ],
  N: [
    [
      [0, 0],
      [0, 1],
      [1, 0],
      [1, 1],
    ],
  ],
  O: [ring(0, 0, 1, 1)],
  P: [stem, bowl(0.42, 1)],
  Q: [
    ring(0, 0, 1, 1),
    [
      [0.55, 0.35],
      [1, -0.02],
    ],
  ],
  R: [
    stem,
    bowl(0.44, 1),
    [
      [0.5, 0.44],
      [1, 0],
    ],
  ],
  S: [
    [
      [1, 0.8],
      ...bend([1, 0.8], [0.95, 1], [0.6, 1]),
      [0.4, 1],
      ...bend([0.4, 1], [0, 1], [0, 0.76]),
      ...bend([0, 0.76], [0, 0.54], [0.45, 0.52]),
      ...bend([0.55, 0.5], [1, 0.48], [1, 0.25]),
      ...bend([1, 0.25], [1, 0], [0.6, 0]),
      [0.4, 0],
      ...bend([0.4, 0], [0.05, 0], [0, 0.2]),
    ],
  ],
  T: [
    [
      [0, 1],
      [1, 1],
    ],
    [
      [0.5, 1],
      [0.5, 0],
    ],
  ],
  U: [
    [
      [0, 1],
      [0, 0.3],
      ...bend([0, 0.3], [0, 0], [0.35, 0]),
      [0.65, 0],
      ...bend([0.65, 0], [1, 0], [1, 0.3]),
      [1, 1],
    ],
  ],
  V: [
    [
      [0, 1],
      [0.45, 0],
      [0.55, 0],
      [1, 1],
    ],
  ],
  W: [
    [
      [0, 1],
      [0.2, 0],
      [0.5, 0.65],
      [0.8, 0],
      [1, 1],
    ],
  ],
  X: [
    [
      [0, 0],
      [1, 1],
    ],
    [
      [0, 1],
      [1, 0],
    ],
  ],
  Y: [
    [
      [0, 1],
      [0.5, 0.48],
      [1, 1],
    ],
    [
      [0.5, 0.48],
      [0.5, 0],
    ],
  ],
  Z: [
    [
      [0, 1],
      [1, 1],
      [0, 0],
      [1, 0],
    ],
  ],
  "0": [ring(0.05, 0, 0.95, 1)],
  "1": [
    [
      [0.15, 0.78],
      [0.55, 1],
      [0.55, 0],
    ],
  ],
  "2": [
    [
      [0, 0.78],
      ...bend([0, 0.78], [0.05, 1], [0.5, 1]),
      ...bend([0.5, 1], [1, 1], [1, 0.72]),
      [0, 0],
      [1, 0],
    ],
  ],
  "3": [bowl(0.52, 1, 0.92), bowl(0, 0.52)],
  "4": [
    [
      [0.8, 0],
      [0.8, 1],
      [0, 0.3],
      [1, 0.3],
    ],
  ],
  "5": [
    [
      [0.95, 1],
      [0.05, 1],
      [0.02, 0.58],
      [0.5, 0.6],
      ...bend([0.5, 0.6], [1, 0.6], [1, 0.3]),
      ...bend([1, 0.3], [1, 0], [0.5, 0]),
      [0, 0.04],
    ],
  ],
  "6": [[[0.85, 1], ...bend([0.6, 1], [0, 0.9], [0, 0.35])], ring(0, 0, 1, 0.58)],
  "7": [
    [
      [0, 1],
      [1, 1],
      [0.35, 0],
    ],
  ],
  "8": [ring(0.06, 0.52, 0.94, 1), ring(0, 0, 1, 0.52)],
  "9": [[[0.15, 0], ...bend([0.4, 0], [1, 0.1], [1, 0.65])], ring(0, 0.42, 1, 1)],
};

/** True when every character has a glyph (or is a space) and there is something to draw. */
export function isMosaicText(text: string): boolean {
  return text.trim().length > 0 && [...text].every((c) => c === " " || c in GLYPHS);
}

export type GlyphSize = { width: number; height: number; stroke: number };

/** Whether the point (meters from the letter's lower left corner) is inside the letter's ink. */
export function isInGlyph(char: string, x: number, y: number, size: GlyphSize): boolean {
  const glyph = GLYPHS[char];
  if (!glyph) return false;
  const half = size.stroke / 2;
  const w = size.width - size.stroke;
  const h = size.height - size.stroke;
  if (y < 0 || y > size.height) return false;
  for (const line of glyph) {
    for (let i = 0; i < line.length - 1; i++) {
      const ax = half + line[i]![0] * w;
      const ay = half + line[i]![1] * h;
      const bx = half + line[i + 1]![0] * w;
      const by = half + line[i + 1]![1] * h;
      const dx = bx - ax;
      const dy = by - ay;
      const len2 = dx * dx + dy * dy;
      const t = len2 === 0 ? 0 : Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / len2));
      const ex = Math.abs(x - ax - t * dx);
      const ey = Math.abs(y - ay - t * dy);
      // Square ends for axis-aligned strokes, so stems reach the full height of the letter.
      const straight = dx === 0 || dy === 0;
      if (straight ? Math.max(ex, ey) <= half : Math.hypot(ex, ey) <= half) return true;
    }
  }
  return false;
}

/** 1 for seats that spell the venue's mosaic text, 0 otherwise. Indexed by seat. */
export function buildMosaicMask(venue: Venue): Uint8Array {
  const mask = new Uint8Array(venue.seatCount);
  const mosaic = venue.config.presentation?.mosaic;
  if (!mosaic) return mask;
  const tier = venue.config.tiers.find((t) => t.id === mosaic.tierId);
  if (!tier) return mask;
  const outline = createOutline({
    ...venue.config.pitch,
    cornerRadius: venue.config.cornerRadius,
  });
  const center = outline.point(mosaic.centerU, 0);
  const n = outline.normal(mosaic.centerU);
  // Direction of growing u: left to right for someone facing the stand from the pitch.
  const along = { x: -n.z, z: n.x };
  const rowPitch = Math.hypot(tier.rowDepth, tier.rowRise);
  const size: GlyphSize = {
    width: mosaic.letterWidth,
    height: (mosaic.rows.to - mosaic.rows.from) * rowPitch,
    stroke: mosaic.strokeWidth,
  };
  const step = mosaic.letterWidth + mosaic.letterGap;
  const total = mosaic.text.length * step - mosaic.letterGap;
  const { positions } = venue.seats;
  for (const section of venue.sections) {
    if (section.tierId !== mosaic.tierId) continue;
    for (const row of section.rows) {
      if (row.index < mosaic.rows.from || row.index >= mosaic.rows.to) continue;
      const y = (row.index - mosaic.rows.from + 0.5) * rowPitch;
      for (let i = row.seatStart; i < row.seatStart + row.seatCount; i++) {
        const dx = positions[3 * i]! - center.x;
        const dz = positions[3 * i + 2]! - center.z;
        // Same side of the bowl only.
        if (dx * n.x + dz * n.z <= 0) continue;
        const x = dx * along.x + dz * along.z + total / 2;
        const letter = Math.floor(x / step);
        const char = mosaic.text[letter];
        if (char && isInGlyph(char, x - letter * step, y, size)) mask[i] = 1;
      }
    }
  }
  return mask;
}
