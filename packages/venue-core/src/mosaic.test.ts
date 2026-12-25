import { describe, expect, it } from "vitest";
import { generateVenue } from "./generate";
import { buildMosaicMask, isInGlyph, isMosaicText } from "./mosaic";
import type { MosaicConfig } from "./types";
import { auroraPark } from "./venues/aurora-park";

/** Renders a glyph as text: `cols` x `rows` samples, first line at the top. */
function draw(char: string, cols = 9, rows = 12): string[] {
  const size = { width: 9, height: 12, stroke: 2.2 };
  const out: string[] = [];
  for (let r = rows - 1; r >= 0; r--) {
    let line = "";
    for (let c = 0; c < cols; c++) {
      line += isInGlyph(char, ((c + 0.5) / cols) * 9, ((r + 0.5) / rows) * 12, size) ? "#" : ".";
    }
    out.push(line);
  }
  return out;
}

describe("mosaic glyphs", () => {
  it("accepts only characters it can draw", () => {
    expect(isMosaicText("AURORA PARK 1")).toBe(true);
    expect(isMosaicText("ÁGUA")).toBe(false);
    expect(isMosaicText("")).toBe(false);
    expect(isMosaicText("   ")).toBe(false);
  });

  it("draws an O with a hole and full sides", () => {
    const o = draw("O");
    expect(o[6]).toMatch(/^##\.+##$/);
    expect(o[0]).toContain("###");
    expect(o[11]).toContain("###");
  });

  it("draws an A that is narrow at the top and has open feet", () => {
    const a = draw("A");
    expect(a[0]!.startsWith("#")).toBe(false);
    expect(a[11]).toMatch(/^#+\.+#+$/);
  });

  it("draws a U open at the top and closed at the bottom", () => {
    const u = draw("U");
    expect(u[0]).toMatch(/^##\.+##$/);
    expect(u[11]).toContain("#####");
  });

  it("gives every supported character a distinct shape", () => {
    const chars = [..."ABCDEFGHIJKLMNPQRSTUVWXYZ123456789"];
    expect(new Set(chars.map((c) => draw(c, 18, 24).join("\n"))).size).toBe(chars.length);
  });
});

describe("buildMosaicMask", () => {
  const look = auroraPark.presentation!;
  const mosaic: MosaicConfig = {
    text: "AURORA",
    tierId: "upper",
    centerU: look.sunrise!.centerU,
    rows: { from: 5, to: 22 },
    letterWidth: 12.4,
    letterGap: 2.6,
    strokeWidth: 3.5,
  };
  const venue = generateVenue({ ...auroraPark, presentation: { ...look, mosaic } });
  const mask = buildMosaicMask(venue);

  it("marks seats only in the configured tier and rows", () => {
    let marked = 0;
    for (const section of venue.sections) {
      for (const row of section.rows) {
        for (let i = row.seatStart; i < row.seatStart + row.seatCount; i++) {
          if (mask[i] === 0) continue;
          marked++;
          expect(section.tierId).toBe(mosaic.tierId);
          expect(row.index).toBeGreaterThanOrEqual(mosaic.rows.from);
          expect(row.index).toBeLessThan(mosaic.rows.to);
        }
      }
    }
    expect(marked).toBeGreaterThan(600);
  });

  it("spans several sections and is centered on centerU", () => {
    const sections = new Set<number>();
    let sum = 0;
    let n = 0;
    for (let i = 0; i < venue.seatCount; i++) {
      if (mask[i] === 0) continue;
      sections.add(venue.seats.sectionIndex[i]!);
      sum += venue.seats.positions[3 * i]!;
      n++;
    }
    expect(sections.size).toBeGreaterThanOrEqual(5);
    // The text sits on the north side (centered at x = 0). Letters differ in ink, so allow slack.
    expect(Math.abs(sum / n)).toBeLessThan(5);
  });

  it("reads left to right for someone facing the stand from the pitch", () => {
    // Facing north (+z) the viewer's right is -x. The first letter (A) starts at the left (+x).
    const xs: number[] = [];
    for (let i = 0; i < venue.seatCount; i++) {
      if (mask[i] !== 0) xs.push(venue.seats.positions[3 * i]!);
    }
    const left = Math.max(...xs);
    // Column of the leftmost ink near the top row must be empty for "A" (it is narrow there).
    const topRow = mosaic.rows.to - 1;
    let topInkNearLeft = 0;
    for (const s of venue.sections) {
      if (s.tierId !== mosaic.tierId) continue;
      const row = s.rows.find((r) => r.index === topRow);
      if (!row) continue;
      for (let i = row.seatStart; i < row.seatStart + row.seatCount; i++) {
        if (mask[i] !== 0 && venue.seats.positions[3 * i]! > left - 1.5) topInkNearLeft++;
      }
    }
    expect(topInkNearLeft).toBe(0);
  });

  it("is empty without a mosaic", () => {
    const plain = generateVenue({ ...auroraPark, presentation: undefined });
    expect(buildMosaicMask(plain).every((v) => v === 0)).toBe(true);
  });
});
