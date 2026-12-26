import { describe, expect, it } from "vitest";
import { parseVenueConfig, VenueConfigError } from "./config";

const valid = () => ({
  id: "test",
  name: "Test",
  sport: "football",
  pitch: { length: 105, width: 68 },
  cornerRadius: 20,
  sectionGap: 0.5,
  tiers: [
    {
      id: "lower",
      startOffset: 5,
      rowCount: 10,
      rowDepth: 0.8,
      rowRise: 0.4,
      baseHeight: 1,
      seatWidth: 0.5,
    },
  ],
  zones: [{ id: "z", name: "Zone", basePriceCents: 5000 }],
  sections: [
    {
      id: "s1",
      name: "S1",
      tierId: "lower",
      kind: "regular",
      zoneId: "z",
      span: { from: 0, to: 0.5 },
    },
  ],
});

type Cfg = Omit<ReturnType<typeof valid>, "sections"> & {
  sections: Array<
    ReturnType<typeof valid>["sections"][number] & {
      rowRange?: { from: number; to: number };
      opening?: { rowFrom: number; rowTo: number; width: number };
    }
  >;
};

function issuesOf(mutate: (c: Cfg) => void): string {
  const config: Cfg = valid();
  mutate(config);
  try {
    parseVenueConfig(config);
  } catch (error) {
    expect(error).toBeInstanceOf(VenueConfigError);
    return (error as VenueConfigError).issues.join("\n");
  }
  throw new Error("expected parseVenueConfig to throw");
}

const section = (c: Cfg, i = 0) => c.sections[i] as Cfg["sections"][number];

describe("parseVenueConfig", () => {
  it("accepts a minimal valid config", () => {
    expect(parseVenueConfig(valid()).id).toBe("test");
  });

  it("rejects non-positive pitch.length", () => {
    expect(issuesOf((c) => (c.pitch.length = 0))).toContain("pitch.length");
  });

  it("rejects negative cornerRadius", () => {
    expect(issuesOf((c) => (c.cornerRadius = -1))).toContain("cornerRadius");
  });

  it("rejects zero cornerRadius", () => {
    expect(issuesOf((c) => (c.cornerRadius = 0))).toMatch(/cornerRadius.*greater than 0/);
  });

  it("rejects cornerRadius above half the smaller pitch side", () => {
    expect(issuesOf((c) => (c.cornerRadius = 35))).toContain("cornerRadius");
  });

  it("rejects negative sectionGap", () => {
    expect(issuesOf((c) => (c.sectionGap = -0.1))).toContain("sectionGap");
  });

  it("rejects duplicate section ids", () => {
    const text = issuesOf((c) => {
      c.sections.push({ ...section(c), span: { from: 0.6, to: 0.9 } });
    });
    expect(text).toContain("sections.1.id");
    expect(text).toContain("duplicate");
  });

  it("rejects duplicate tier and zone ids", () => {
    const tiers = issuesOf((c) => {
      c.tiers.push({ ...c.tiers[0]!, startOffset: 20, baseHeight: 12 });
    });
    expect(tiers).toMatch(/tiers\.1\.id: duplicate tier id "lower"/);
    const zones = issuesOf((c) => {
      c.zones.push({ ...c.zones[0]! });
    });
    expect(zones).toMatch(/zones\.1\.id: duplicate zone id "z"/);
  });

  it("rejects a tier that hangs over the one below without head room", () => {
    const above = (startOffset: number, baseHeight: number) => (c: Cfg) => {
      c.tiers.push({ ...c.tiers[0]!, id: "upper", startOffset, baseHeight });
    };
    // The lower tier ends 12.6 m out, with its last row at 4.6 m.
    expect(issuesOf(above(10, 7))).toMatch(/tiers\.1: tier "upper" hangs over tier "lower"/);
    const parse = (change: (c: Cfg) => void) => {
      const c: Cfg = valid();
      change(c);
      return parseVenueConfig(c).tiers.length;
    };
    expect(parse(above(10, 9))).toBe(2);
    expect(parse(above(14, 5))).toBe(2);
  });

  it("rejects an opening outside the rows in use or too narrow for a door", () => {
    const opening = { rowFrom: 2, rowTo: 6, width: 2.4 };
    expect(
      issuesOf((c) => Object.assign(section(c), { opening, rowRange: { from: 0, to: 4 } })),
    ).toMatch(/sections\.0\.opening: must be within the rows in use, 0\.\.4/);
    expect(
      issuesOf((c) => Object.assign(section(c), { opening, rowRange: { from: 3, to: 9 } })),
    ).toMatch(/sections\.0\.opening: must be within the rows in use, 3\.\.9/);
    expect(
      issuesOf((c) => Object.assign(section(c), { opening: { ...opening, width: 1.5 } })),
    ).toMatch(/opening\.width.*1\.8/);
  });

  it("rejects unknown tierId", () => {
    expect(issuesOf((c) => (section(c).tierId = "nope"))).toContain("sections.0.tierId");
  });

  it("rejects unknown zoneId", () => {
    expect(issuesOf((c) => (section(c).zoneId = "nope"))).toContain("sections.0.zoneId");
  });

  it("rejects span.from >= span.to", () => {
    expect(issuesOf((c) => (section(c).span = { from: 0.5, to: 0.5 }))).toContain("span");
  });

  it("rejects span.to > 1 (crosses the origin)", () => {
    const text = issuesOf((c) => (section(c).span = { from: 0.9, to: 1.1 }));
    expect(text).toContain("span.to");
    expect(text).toContain("origin");
  });

  it("rejects from > to (crosses the origin)", () => {
    const text = issuesOf((c) => (section(c).span = { from: 0.9, to: 0.1 }));
    expect(text).toContain("span");
    expect(text).toContain("origin");
  });

  it("rejects span.from < 0", () => {
    expect(issuesOf((c) => (section(c).span = { from: -0.1, to: 0.2 }))).toContain("span.from");
  });

  it("rejects rowRange outside 0..rowCount", () => {
    expect(issuesOf((c) => (section(c).rowRange = { from: 0, to: 11 }))).toContain("rowRange");
  });

  it("rejects overlapping spans in the same tier", () => {
    const text = issuesOf((c) => {
      c.sections.push({ ...section(c), id: "s2", span: { from: 0.4, to: 0.8 } });
    });
    expect(text).toContain("overlap");
    expect(text).toContain("s2");
  });

  it("allows touching spans in the same tier", () => {
    const c: Cfg = valid();
    c.sections.push({ ...section(c), id: "s2", span: { from: 0.5, to: 1 } });
    expect(parseVenueConfig(c).sections).toHaveLength(2);
  });

  it("rejects more than 256 zones", () => {
    const c = valid();
    c.zones = Array.from({ length: 257 }, (_, i) => ({
      id: `z${i}`,
      name: `Z${i}`,
      basePriceCents: 100,
    }));
    c.sections[0]!.zoneId = "z0";
    expect(() => parseVenueConfig(c)).toThrow(/256 zones/);
  });
  it("accepts exactly 256 zones", () => {
    const c = valid();
    c.zones = Array.from({ length: 256 }, (_, i) => ({
      id: `z${i}`,
      name: `Z${i}`,
      basePriceCents: 100,
    }));
    c.sections[0]!.zoneId = "z0";
    expect(() => parseVenueConfig(c)).not.toThrow();
  });
  it("rejects more than 65535 sections", () => {
    const c = valid();
    const s = c.sections[0]!;
    c.sections = Array.from({ length: 65536 }, (_, i) => ({ ...s, id: `s${i}` }));
    expect(() => parseVenueConfig(c)).toThrow(/65535 sections/);
  });

  describe("presentation", () => {
    const look = () => ({
      seatColors: { lower: "#112233" },
      mosaicColor: "#ffffff",
      mosaic: {
        text: "TEST",
        tierId: "lower",
        centerU: 0.25,
        rows: { from: 1, to: 9 },
        letterWidth: 8,
        letterGap: 1,
        strokeWidth: 2,
      },
      sunrise: {
        tierId: "lower",
        centerU: 0.25,
        radius: 12,
        disc: "#ffb066",
        glow: [
          { color: "#ee5a43", at: 14 },
          { color: "#1c2c58", at: 60 },
        ],
      },
      harbor: { centerU: 0.25 },
      entrance: { centerU: 0.75 },
      ribbon: ["HELLO"],
      boards: [{ text: "AD", background: "#000000", color: "#ffffff" }],
      hospitality: { tierId: "lower", boxWidth: 4 },
    });
    const parse = (change: (l: ReturnType<typeof look>) => void) => {
      const l = look();
      change(l);
      return () => parseVenueConfig({ ...valid(), presentation: l });
    };

    it("accepts a complete presentation and keeps it", () => {
      expect(parse(() => {})().presentation?.mosaic?.text).toBe("TEST");
    });
    it("rejects text the mosaic cannot draw", () => {
      expect(parse((l) => (l.mosaic.text = "ÇÃO"))).toThrow(/presentation.mosaic.text/);
    });
    it("rejects unknown tiers and rows outside the tier", () => {
      expect(parse((l) => (l.mosaic.tierId = "nope"))).toThrow(/mosaic.tierId.*nope/);
      expect(parse((l) => (l.hospitality.tierId = "nope"))).toThrow(/hospitality.tierId.*nope/);
      expect(parse((l) => (l.mosaic.rows.to = 11))).toThrow(/mosaic.rows/);
      expect(parse((l) => ((l.seatColors as Record<string, string>).x = "#000000"))).toThrow(
        /seatColors.*"x"/,
      );
    });
    it("rejects a sunrise the scene cannot draw", () => {
      expect(parse((l) => (l.sunrise.tierId = "nope"))).toThrow(/sunrise.tierId.*nope/);
      expect(parse((l) => (l.sunrise.glow[1]!.at = 14))).toThrow(/grow in distance/);
      const many = Array.from({ length: 6 }, (_, i) => ({ color: "#000000", at: i }));
      expect(parse((l) => (l.sunrise.glow = many))).toThrow(/at most 5 colors/);
    });
    it("rejects a harbor off the perimeter", () => {
      expect(parse((l) => (l.harbor.centerU = 1.2))).toThrow(/harbor.centerU/);
    });
    it("rejects an entrance off the perimeter", () => {
      expect(parse(() => {})().presentation?.entrance?.centerU).toBe(0.75);
      expect(parse((l) => (l.entrance.centerU = -0.1))).toThrow(/entrance.centerU/);
    });
    it("rejects strokes thicker than the letters", () => {
      expect(parse((l) => (l.mosaic.strokeWidth = 8))).toThrow(/mosaic.strokeWidth/);
      // Two rows are less than two meters of letter height.
      expect(parse((l) => (l.mosaic.rows = { from: 1, to: 3 }))).toThrow(/mosaic.strokeWidth/);
    });
    it("rejects colors that are not #rrggbb", () => {
      expect(parse((l) => (l.mosaicColor = "red"))).toThrow(/mosaicColor.*#rrggbb/);
    });
  });

  it("rejects an opening outside the tier or with inverted rows", () => {
    const withOpening = (rowFrom: number, rowTo: number) => () => {
      const c = valid();
      return parseVenueConfig({
        ...c,
        sections: [{ ...c.sections[0]!, opening: { rowFrom, rowTo, width: 2 } }],
      });
    };
    expect(withOpening(2, 6)).not.toThrow();
    expect(withOpening(2, 11)).toThrow(/opening/);
    expect(withOpening(6, 2)).toThrow(/opening/);
  });
});
