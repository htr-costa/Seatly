import { describe, expect, it } from "vitest";
import { generateVenue } from "./generate";
import { createOutline } from "./outline";
import { buildSeatColors, getSunCenter } from "./seat-colors";
import type { VenueConfig } from "./types";
import { auroraPark } from "./venues/aurora-park";

const venue = generateVenue(auroraPark);
const sunrise = auroraPark.presentation!.sunrise!;
const outline = createOutline({ ...auroraPark.pitch, cornerRadius: auroraPark.cornerRadius });
const center = getSunCenter(auroraPark, outline)!;
const colors = buildSeatColors(venue);

const hexAt = (i: number) =>
  `#${[0, 1, 2].map((k) => colors[3 * i + k]!.toString(16).padStart(2, "0")).join("")}`;
const distance = (i: number) => {
  const p = venue.seats.positions;
  return Math.hypot(p[3 * i]! - center.x, p[3 * i + 1]! - center.y, p[3 * i + 2]! - center.z);
};
const inTier = (tierId: string) =>
  venue.sections
    .filter((s) => s.tierId === tierId)
    .flatMap((s) => Array.from({ length: s.seatCount }, (_, k) => s.seatStart + k));

describe("buildSeatColors", () => {
  it("draws a solid disc in the ring of the sun", () => {
    const disc = inTier(sunrise.tierId).filter((i) => distance(i) < sunrise.radius - 0.01);
    expect(disc.length).toBeGreaterThan(500);
    expect(new Set(disc.map(hexAt))).toEqual(new Set([sunrise.disc]));
  });

  it("uses only the colors of the config, as a stadium orders chairs", () => {
    const allowed = new Set([sunrise.disc, ...sunrise.glow.map((g) => g.color)]);
    for (let i = 0; i < venue.seatCount; i++) expect(allowed.has(hexAt(i))).toBe(true);
  });

  it("mixes neighbors between two colors and settles on the last one far away", () => {
    const [a, b] = [sunrise.glow[0]!, sunrise.glow[1]!];
    const between = inTier(sunrise.tierId).filter((i) => {
      const t = (distance(i) - a.at) / (b.at - a.at);
      return t > 0.4 && t < 0.6;
    });
    const share = between.filter((i) => hexAt(i) === b.color).length / between.length;
    expect(share).toBeGreaterThan(0.3);
    expect(share).toBeLessThan(0.7);
    const last = sunrise.glow.at(-1)!;
    const far = inTier(sunrise.tierId).filter((i) => distance(i) > last.at);
    expect(far.length).toBeGreaterThan(0);
    expect(new Set(far.map(hexAt))).toEqual(new Set([last.color]));
  });

  it("mirrors the sun in the rings below it, broken into rows", () => {
    const p = venue.seats.positions;
    const below = inTier("lower").filter(
      (i) => Math.abs(p[3 * i]! - center.x) < 3 && Math.sign(p[3 * i + 2]!) === Math.sign(center.z),
    );
    expect(below.some((i) => hexAt(i) === sunrise.disc)).toBe(true);
    const opposite = inTier("lower").filter(
      (i) => Math.sign(p[3 * i + 2]!) !== Math.sign(center.z),
    );
    expect(opposite.some((i) => hexAt(i) === sunrise.disc)).toBe(false);
  });

  it("gives the same picture every time", () => {
    expect(buildSeatColors(venue)).toEqual(colors);
  });

  it("falls back to one color per ring, with the name on top", () => {
    const look = { ...auroraPark.presentation!, sunrise: undefined };
    const plain: VenueConfig = {
      ...auroraPark,
      presentation: {
        ...look,
        seatColors: { lower: "#102030", club: "#203040", upper: "#304050" },
        mosaicColor: "#ffffff",
        mosaic: {
          text: "SEAT",
          tierId: "upper",
          centerU: sunrise.centerU,
          rows: { from: 5, to: 22 },
          letterWidth: 12,
          letterGap: 2.6,
          strokeWidth: 3.5,
        },
      },
    };
    const v = generateVenue(plain);
    const rgb = buildSeatColors(v);
    const at = (i: number) => [...rgb.subarray(3 * i, 3 * i + 3)];
    expect(at(v.sections.find((s) => s.tierId === "lower")!.seatStart)).toEqual([16, 32, 48]);
    const upper = v.sections.filter((s) => s.tierId === "upper");
    const white = upper.some((s) =>
      Array.from({ length: s.seatCount }, (_, k) => at(s.seatStart + k)).some((c) => c[0] === 255),
    );
    expect(white).toBe(true);
  });
});
