/**
 * Aurora Park: fictional football stadium, about 20,000 seats in two rings.
 *
 * Section ids, numbered by increasing `u` (counter-clockwise from above, `u = 0`
 * at the midpoint of the east end):
 * - `L-` lower ring, `U-` upper ring. Accessible sections carry the `A-` marker after
 *   the tier prefix (lower ring only), so their ids are `L-A-...`.
 * - Ends: `E1`/`E2` (east, `E1` is the north half, `E2` ends at `u = 1`) and
 *   `W1`/`W2` (west, `W1` is the north half).
 * - Laterals: `N1`..`N3` (north, east to west) and `S1`..`S3` (south, west to east).
 * - Corners: `NE`, `NW`, `SW`, `SE`.
 * - Accessible: `L-A-N1` and `L-A-N2` sit between the north sections, `L-A-S1` and `L-A-S2`
 *   between the south ones. Example: `L-N2` is lower, north, central (premium);
 *   `U-NE` is upper, north-east corner.
 *
 * Spans are derived from the rounded-rectangle outline pieces (the u parameter is
 * proportional to arc length at offset 0), so sections follow the straights and
 * quarter circles. The exported config is plain, serializable data.
 */
import { createOutline } from "../outline";
import type { SectionConfig, TierConfig, VenueConfig } from "../types";

const PITCH = { length: 105, width: 68 };
const CORNER_RADIUS = 6;
const SECTION_GAP = 0.4;

const outline = createOutline({ ...PITCH, cornerRadius: CORNER_RADIUS });
const total = outline.perimeter(0);

/** Offset-0 arc lengths of the outline pieces, counter-clockwise from u = 0. */
const END_HALF = (PITCH.width - 2 * CORNER_RADIUS) / 2;
const CORNER = (CORNER_RADIUS * Math.PI) / 2;
const LATERAL = PITCH.length - 2 * CORNER_RADIUS;
const END_FULL = 2 * END_HALF;

/** Converts an offset-0 arc length (meters from u = 0) to the u parameter. */
const u = (s: number): number => s / total;

const tiers: TierConfig[] = [
  {
    id: "lower",
    startOffset: 6,
    rowCount: 13,
    rowDepth: 0.85,
    rowRise: 0.45,
    baseHeight: 1,
    seatWidth: 0.5,
  },
  {
    id: "upper",
    startOffset: 20,
    rowCount: 11,
    rowDepth: 0.85,
    rowRise: 0.55,
    baseHeight: 9,
    seatWidth: 0.5,
  },
];

type Reach = {
  /** Fraction of each corner arc taken by the adjacent end section. */
  end: number;
  /** Fraction of each corner arc taken by the adjacent lateral section. */
  lateral: number;
};

/**
 * Ring boundaries as offset-0 arc positions. Piece starts: east-north half end,
 * NE corner, north lateral, NW corner, west end, SW corner, south lateral,
 * SE corner, east-south half end.
 */
function pieceStarts() {
  const ne = END_HALF;
  const northLat = ne + CORNER;
  const nw = northLat + LATERAL;
  const westEnd = nw + CORNER;
  const sw = westEnd + END_FULL;
  const southLat = sw + CORNER;
  const se = southLat + LATERAL;
  const eastSouth = se + CORNER;
  return { ne, northLat, nw, westEnd, sw, southLat, se, eastSouth };
}

function ringSections(
  prefix: string,
  tierId: string,
  reach: Reach,
  zones: { end: string; corner: string; lateral: (centre: boolean) => string },
  accessibleWidth: number,
): SectionConfig[] {
  const p = pieceStarts();
  const e = reach.end * CORNER;
  const l = reach.lateral * CORNER;
  const sec = (
    id: string,
    name: string,
    zoneId: string,
    from: number,
    to: number,
    kind: "regular" | "accessible" = "regular",
    rows?: { from: number; to: number },
  ): SectionConfig => ({
    id: `${prefix}-${id}`,
    name,
    tierId,
    kind,
    zoneId,
    span: { from: u(from), to: u(to) },
    ...(rows ? { rowRange: rows } : {}),
  });

  /** Three lateral sections (and optional accessible slivers) over [a, b]. */
  const lateral = (side: "N" | "S", label: string, a: number, b: number): SectionConfig[] => {
    const slivers = accessibleWidth > 0 ? 2 : 0;
    const width = (b - a - slivers * accessibleWidth) / 3;
    const out: SectionConfig[] = [];
    let cursor = a;
    for (let i = 1; i <= 3; i++) {
      out.push(sec(`${side}${i}`, `${label} ${i}`, zones.lateral(i === 2), cursor, cursor + width));
      cursor += width;
      if (slivers && i < 3) {
        out.push(
          sec(
            `A-${side}${i}`,
            `${label} accessible ${i}`,
            "accessible",
            cursor,
            cursor + accessibleWidth,
            "accessible",
            { from: 0, to: 4 },
          ),
        );
        cursor += accessibleWidth;
      }
    }
    return out;
  };

  return [
    sec("E1", "East end 1", zones.end, 0, p.ne + e),
    sec("NE", "North-east corner", zones.corner, p.ne + e, p.northLat - l),
    ...lateral("N", "North", p.northLat - l, p.nw + l),
    sec("NW", "North-west corner", zones.corner, p.nw + l, p.westEnd - e),
    sec("W1", "West end 1", zones.end, p.westEnd - e, p.westEnd + END_HALF),
    sec("W2", "West end 2", zones.end, p.westEnd + END_HALF, p.sw + e),
    sec("SW", "South-west corner", zones.corner, p.sw + e, p.southLat - l),
    ...lateral("S", "South", p.southLat - l, p.se + l),
    sec("SE", "South-east corner", zones.corner, p.se + l, p.eastSouth - e),
    sec("E2", "East end 2", zones.end, p.eastSouth - e, total),
  ];
}

const lowerSections = ringSections(
  "L",
  "lower",
  { end: 0, lateral: 0 },
  { end: "end", corner: "corner-upper", lateral: (c) => (c ? "premium" : "lateral") },
  6.5,
);
const upperSections = ringSections(
  "U",
  "upper",
  { end: 0.15, lateral: 0.13 },
  { end: "corner-upper", corner: "corner-upper", lateral: () => "corner-upper" },
  0,
);

export const auroraPark: VenueConfig = {
  id: "aurora-park",
  name: "Aurora Park",
  sport: "football",
  pitch: PITCH,
  cornerRadius: CORNER_RADIUS,
  sectionGap: SECTION_GAP,
  tiers,
  zones: [
    { id: "premium", name: "Premium", basePriceCents: 18000 },
    { id: "lateral", name: "Lateral", basePriceCents: 11000 },
    { id: "corner-upper", name: "Corner and upper", basePriceCents: 7000 },
    { id: "end", name: "End", basePriceCents: 4500 },
    { id: "accessible", name: "Accessible", basePriceCents: 7000 },
  ],
  sections: [...lowerSections, ...upperSections],
};
