import type { Venue } from "./generated-types";
import { buildMosaicMask } from "./mosaic";
import { createOutline, type Outline } from "./outline";
import { rowHeight, rowOffset } from "./rows";
import type { SunriseConfig, VenueConfig } from "./types";

const DEFAULT_SEAT = "#4a5a86";

/** Middle of the sun: on the first row of its ring. `null` for venues without one. */
export function getSunCenter(
  config: VenueConfig,
  outline: Outline,
): { x: number; y: number; z: number } | null {
  const sun = config.presentation?.sunrise;
  const tier = config.tiers.find((t) => t.id === sun?.tierId);
  if (!sun || !tier) return null;
  const p = outline.point(sun.centerU, rowOffset(tier, 0));
  return { x: p.x, y: rowHeight(tier, 0), z: p.z };
}

const parse = (hex: string): readonly [number, number, number] => [
  parseInt(hex.slice(1, 3), 16),
  parseInt(hex.slice(3, 5), 16),
  parseInt(hex.slice(5, 7), 16),
];

/** Even spread of 0 to 1 that never repeats in a visible pattern. */
function hash(a: number, b: number): number {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x7f4a7c15, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

const smooth = (t: number) => t * t * (3 - 2 * t);

/** Chairs come in a few colors: between two of them, `chance` decides which one this chair is. */
function glowColor(sun: SunriseConfig, distance: number, chance: number): string {
  let i = 0;
  while (i < sun.glow.length - 1 && distance >= sun.glow[i + 1]!.at) i++;
  const here = sun.glow[i]!;
  const next = sun.glow[i + 1];
  if (!next || distance <= here.at) return here.color;
  return chance < smooth((distance - here.at) / (next.at - here.at)) ? next.color : here.color;
}

/** Color of every chair, three sRGB bytes per seat. */
export function buildSeatColors(venue: Venue): Uint8Array {
  const out = new Uint8Array(venue.seatCount * 3);
  const look = venue.config.presentation;
  const sun = look?.sunrise;
  const outline = createOutline({ ...venue.config.pitch, cornerRadius: venue.config.cornerRadius });
  const center = getSunCenter(venue.config, outline);
  const mosaic = buildMosaicMask(venue);
  const { positions } = venue.seats;
  const n = sun ? outline.normal(sun.centerU) : { x: 0, z: 0 };

  venue.sections.forEach((section) => {
    const plain = look?.seatColors[section.tierId] ?? DEFAULT_SEAT;
    const tierIndex = venue.config.tiers.findIndex((t) => t.id === section.tierId);
    for (const row of section.rows) {
      // Light on water: every row below the sun reflects a piece of another width.
      const streak = hash(row.index, 71 + tierIndex) < 0.6 ? hash(row.index, 13 + tierIndex) : 0;
      for (let i = row.seatStart; i < row.seatStart + row.seatCount; i++) {
        let hex = plain;
        if (sun && center) {
          const dx = positions[3 * i]! - center.x;
          const dy = positions[3 * i + 1]! - center.y;
          const dz = positions[3 * i + 2]! - center.z;
          const distance = Math.hypot(dx, dy, dz);
          const chance = hash(i, 5);
          if (section.tierId === sun.tierId) {
            hex = distance < sun.radius ? sun.disc : glowColor(sun, distance, chance);
          } else {
            const lateral = Math.abs(-dx * n.z + dz * n.x);
            const sameSide = positions[3 * i]! * n.x + positions[3 * i + 2]! * n.z > 0;
            const lit = sameSide && lateral < sun.radius * streak * 0.9;
            hex = lit ? sun.disc : glowColor(sun, distance, chance);
          }
        }
        if (mosaic[i] === 1) hex = look!.mosaicColor;
        out.set(parse(hex), 3 * i);
      }
    }
  });
  return out;
}
