import { describe, expect, it } from "vitest";
import {
  buildSeatColors,
  defaultSeatPalette,
  srgbBufferToLinear,
  type SeatPalette,
} from "./seat-colors";

const palette: SeatPalette = {
  available: [0.1, 0.2, 0.3],
  unavailable: [0.7, 0.8, 0.9],
  selected: [0.4, 0.5, 0.6],
  accessible: [0.15, 0.25, 0.35],
};

describe("buildSeatColors", () => {
  it("returns 3 floats per seat", () => {
    const colors = buildSeatColors(new Uint8Array([1, 0, 1, 1]), 4, palette);
    expect(colors).toBeInstanceOf(Float32Array);
    expect(colors.length).toBe(12);
  });

  it("uses the available color for 1 and the unavailable color for 0", () => {
    const colors = buildSeatColors(new Uint8Array([1, 0]), 2, palette);
    expect(Array.from(colors.slice(0, 3))).toEqual(palette.available.map(Math.fround));
    expect(Array.from(colors.slice(3, 6))).toEqual(palette.unavailable.map(Math.fround));
  });

  it("treats any non-zero value as available", () => {
    const colors = buildSeatColors(new Uint8Array([7]), 1, palette);
    expect(Array.from(colors)).toEqual(palette.available.map(Math.fround));
  });

  it("handles an empty venue", () => {
    expect(buildSeatColors(new Uint8Array(0), 0).length).toBe(0);
  });

  it("throws citing both sizes when the length does not match", () => {
    expect(() => buildSeatColors(new Uint8Array(3), 5)).toThrowError(/3.*5|5.*3/);
  });

  it("uses the default palette when none is given", () => {
    const colors = buildSeatColors(new Uint8Array([1]), 1);
    expect(Array.from(colors)).toEqual(defaultSeatPalette.available.map(Math.fround));
  });
});

describe("buildSeatColors states", () => {
  const f = (c: number[]) => c.map(Math.fround);
  it("unavailable accessible seat stays gray", () => {
    const colors = buildSeatColors(new Uint8Array([0]), 1, palette, {
      accessible: new Uint8Array([1]),
    });
    expect(Array.from(colors)).toEqual(f(palette.unavailable));
  });
  it("unavailable selected seat stays gray", () => {
    const colors = buildSeatColors(new Uint8Array([0]), 1, palette, { selected: new Set([0]) });
    expect(Array.from(colors)).toEqual(f(palette.unavailable));
  });
  it("selected beats accessible", () => {
    const colors = buildSeatColors(new Uint8Array([1]), 1, palette, {
      selected: new Set([0]),
      accessible: new Uint8Array([1]),
    });
    expect(Array.from(colors)).toEqual(f(palette.selected));
  });
  it("available accessible is purple", () => {
    const colors = buildSeatColors(new Uint8Array([1]), 1, palette, {
      accessible: new Uint8Array([1]),
    });
    expect(Array.from(colors)).toEqual(f(palette.accessible));
  });
  it("selected available is blue", () => {
    const colors = buildSeatColors(new Uint8Array([1, 1]), 2, palette, {
      selected: new Set([1]),
    });
    expect(Array.from(colors.slice(0, 3))).toEqual(f(palette.available));
    expect(Array.from(colors.slice(3, 6))).toEqual(f(palette.selected));
  });
  it("opts omitted keeps old behavior", () => {
    const a = new Uint8Array([1, 0, 1]);
    expect(buildSeatColors(a, 3, palette, {})).toEqual(buildSeatColors(a, 3, palette));
  });
  it("throws when accessible length does not match", () => {
    expect(() =>
      buildSeatColors(new Uint8Array(2), 2, palette, { accessible: new Uint8Array(3) }),
    ).toThrowError(/accessible/);
  });
});

describe("defaultSeatPalette", () => {
  const to255 = (c: [number, number, number]) => c.map((v) => Math.round(v * 255));
  it("converts #34D399 and #6B7280 exactly", () => {
    expect(to255(defaultSeatPalette.available)).toEqual([0x34, 0xd3, 0x99]);
    expect(to255(defaultSeatPalette.unavailable)).toEqual([0x6b, 0x72, 0x80]);
    for (const c of [...defaultSeatPalette.available, ...defaultSeatPalette.unavailable]) {
      expect(c).toBeGreaterThanOrEqual(0);
      expect(c).toBeLessThanOrEqual(1);
    }
  });
  it("converts selected #3B82F6 and accessible #A855F7 exactly", () => {
    expect(to255(defaultSeatPalette.selected)).toEqual([0x3b, 0x82, 0xf6]);
    expect(to255(defaultSeatPalette.accessible)).toEqual([0xa8, 0x55, 0xf7]);
  });
});

describe("srgbBufferToLinear", () => {
  it("converts known sRGB values to linear", () => {
    const out = srgbBufferToLinear(new Float32Array([0, 0.5, 1, 0.02]));
    expect(out[0]).toBe(0);
    expect(out[1]).toBeCloseTo(0.214, 3);
    expect(out[2]).toBeCloseTo(1, 6);
    expect(out[3]).toBeCloseTo(0.02 / 12.92, 6);
  });

  it("returns a new buffer and leaves the input untouched", () => {
    const input = new Float32Array([0.5]);
    const out = srgbBufferToLinear(input);
    expect(out).not.toBe(input);
    expect(input[0]).toBe(0.5);
  });
});
