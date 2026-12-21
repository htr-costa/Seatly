import { describe, expect, it } from "vitest";
import {
  buildSeatColors,
  defaultSeatPalette,
  srgbBufferToLinear,
  type SeatPalette,
} from "./seat-colors";

const palette: SeatPalette = { available: [0.1, 0.2, 0.3], unavailable: [0.7, 0.8, 0.9] };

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
