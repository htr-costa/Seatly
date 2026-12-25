/**
 * Aurora Park: fictional football stadium, about 42,000 seats in three rings.
 *
 * Section ids are the numbers on the signs: 1xx lower tier, 2xx club level, 3xx upper tier,
 * counted by increasing `u` (counter-clockwise from above, `u = 0` at the midpoint of the east
 * end). `A1` to `A4` are the accessible areas, between lower sections of the two long sides.
 * Seat ids follow as `<section>-R<row>-S<seat>`, for example `318-R25-S8`.
 *
 * Every ring uses the same cuts on the straights, so aisles line up from the pitch to the roof.
 * Spans come from the rounded-rectangle outline pieces (the u parameter is proportional to arc
 * length at offset 0). The exported config is plain, serializable data.
 */
import { createOutline } from "../outline";
import type { EventInfo, SectionConfig, TierConfig, VenueConfig } from "../types";

const PITCH = { length: 105, width: 68 };
const CORNER_RADIUS = 6;
/** Width of the stairs between sections. */
const SECTION_GAP = 1.2;

const outline = createOutline({ ...PITCH, cornerRadius: CORNER_RADIUS });
const total = outline.perimeter(0);

/** Offset-0 arc lengths of the outline pieces, counter-clockwise from u = 0. */
const END_HALF = (PITCH.width - 2 * CORNER_RADIUS) / 2;
const CORNER = (CORNER_RADIUS * Math.PI) / 2;
const LATERAL = PITCH.length - 2 * CORNER_RADIUS;

const LATERAL_SECTIONS = 8;
const HALF_END_SECTIONS = 2;
const ACCESSIBLE_WIDTH = 6.5;

const tiers: TierConfig[] = [
  {
    id: "lower",
    name: "Lower Tier",
    startOffset: 8.5,
    rowCount: 16,
    rowDepth: 0.8,
    rowRise: 0.42,
    baseHeight: 1.2,
    seatWidth: 0.5,
  },
  {
    id: "club",
    name: "Club Level",
    startOffset: 21.8,
    rowCount: 7,
    rowDepth: 0.9,
    rowRise: 0.5,
    baseHeight: 10.4,
    seatWidth: 0.56,
  },
  {
    id: "upper",
    name: "Upper Tier",
    startOffset: 29.2,
    rowCount: 26,
    rowDepth: 0.8,
    rowRise: 0.58,
    baseHeight: 18.6,
    seatWidth: 0.5,
  },
];

const STANDS = {
  east: "Harbour End",
  north: "Meridian Stand",
  west: "Lantern End",
  south: "Foundry Stand",
};
type Side = keyof typeof STANDS;

type RingOptions = {
  tierId: string;
  tierName: string;
  /** Number before the first section, for example 300. */
  base: number;
  cornerSections: number;
  zone: (side: Side, isCorner: boolean, fromCenter: number) => string;
  opening?: { rowFrom: number; rowTo: number; width: number };
  accessible?: boolean;
};

function ringSections(o: RingOptions): SectionConfig[] {
  const out: SectionConfig[] = [];
  let cursor = 0;
  let number = o.base;

  const push = (side: Side, length: number, zoneId: string) => {
    number++;
    const id = String(number);
    out.push({
      id,
      label: id,
      name: `${o.tierName} ${id}`,
      stand: STANDS[side],
      tierId: o.tierId,
      kind: "regular",
      zoneId,
      span: { from: cursor / total, to: Math.min(1, (cursor + length) / total) },
      ...(o.opening ? { opening: o.opening } : {}),
    });
    cursor += length;
  };

  let accessibleCount = 0;
  const pushAccessible = (side: Side) => {
    accessibleCount++;
    const id = `A${accessibleCount}`;
    out.push({
      id,
      label: id,
      name: `Accessible area ${id}`,
      stand: STANDS[side],
      tierId: o.tierId,
      kind: "accessible",
      zoneId: "accessible",
      span: { from: cursor / total, to: (cursor + ACCESSIBLE_WIDTH) / total },
      rowRange: { from: 0, to: 4 },
    });
    cursor += ACCESSIBLE_WIDTH;
  };

  const halfEnd = (side: Side) => {
    for (let i = 0; i < HALF_END_SECTIONS; i++) {
      push(side, END_HALF / HALF_END_SECTIONS, o.zone(side, false, 0));
    }
  };
  const corner = (side: Side) => {
    for (let i = 0; i < o.cornerSections; i++) {
      push(side, CORNER / o.cornerSections, o.zone(side, true, 1));
    }
  };
  const lateral = (side: Side) => {
    // The accessible areas sit at a quarter and three quarters of the long side.
    const taken = o.accessible ? 2 * ACCESSIBLE_WIDTH : 0;
    const width = (LATERAL - taken) / LATERAL_SECTIONS;
    for (let i = 0; i < LATERAL_SECTIONS; i++) {
      if (o.accessible && (i === 2 || i === 6)) pushAccessible(side);
      const fromCenter = Math.abs(i - (LATERAL_SECTIONS - 1) / 2) / ((LATERAL_SECTIONS - 1) / 2);
      push(side, width, o.zone(side, false, fromCenter));
    }
  };

  halfEnd("east");
  corner("east");
  lateral("north");
  corner("west");
  halfEnd("west");
  halfEnd("west");
  corner("west");
  lateral("south");
  corner("east");
  halfEnd("east");
  // Rounding must not leave a sliver at the origin.
  out[out.length - 1]!.span.to = 1;
  for (let i = 1; i < out.length; i++) out[i]!.span.from = out[i - 1]!.span.to;
  return out;
}

const isLong = (side: Side) => side === "north" || side === "south";

const lower = ringSections({
  tierId: "lower",
  tierName: "Lower Tier",
  base: 100,
  cornerSections: 2,
  zone: (side, isCorner, c) =>
    !isLong(side) || isCorner ? "lower-end" : c < 0.5 ? "lower-center" : "lower-side",
  opening: { rowFrom: 7, rowTo: 12, width: 2.4 },
  accessible: true,
});
const club = ringSections({
  tierId: "club",
  tierName: "Club Level",
  base: 200,
  cornerSections: 2,
  zone: () => "club",
});
const upper = ringSections({
  tierId: "upper",
  tierName: "Upper Tier",
  base: 300,
  cornerSections: 4,
  zone: (side, isCorner) => (isLong(side) && !isCorner ? "upper-side" : "upper-end"),
  opening: { rowFrom: 8, rowTo: 13, width: 2.6 },
});

/** Middle of the north side, where the sun rises. */
const NORTH_CENTER = (END_HALF + CORNER + LATERAL / 2) / total;

export const auroraPark: VenueConfig = {
  id: "aurora-park",
  name: "Aurora Park",
  sport: "football",
  pitch: PITCH,
  cornerRadius: CORNER_RADIUS,
  sectionGap: SECTION_GAP,
  tiers,
  zones: [
    { id: "lower-center", name: "Lower Center", basePriceCents: 12000 },
    { id: "lower-side", name: "Lower Side", basePriceCents: 8800 },
    { id: "lower-end", name: "Lower End", basePriceCents: 5400 },
    { id: "club", name: "Club", basePriceCents: 19000 },
    { id: "upper-side", name: "Upper Side", basePriceCents: 6000 },
    { id: "upper-end", name: "Upper End", basePriceCents: 3800 },
    { id: "accessible", name: "Accessible", basePriceCents: 5400 },
  ],
  sections: [...lower, ...club, ...upper],
  presentation: {
    seatColors: {},
    mosaicColor: "#ffffff",
    // Aurora is the dawn: the sun comes up in the Meridian Stand and the night starts across it.
    sunrise: {
      tierId: "upper",
      centerU: NORTH_CENTER,
      radius: 20,
      disc: "#ffb066",
      glow: [
        { color: "#ee5a43", at: 22 },
        { color: "#a83048", at: 44 },
        { color: "#3c4a7c", at: 78 },
        { color: "#1c2c58", at: 112 },
      ],
    },
    ribbon: ["Aurora FC", "Port Halden", "Kick-off 20:00", "Northern League", "Matchday 31"],
    boards: [
      { text: "Aurora Park", background: "#16213f", color: "#d9f1f5" },
      { text: "Seatly", background: "#ff5d45", color: "#16213f" },
      { text: "Harbour Line", background: "#d9f1f5", color: "#16213f" },
      { text: "Northern League", background: "#8c2c45", color: "#ffd9b5" },
      { text: "Foundry Coffee", background: "#ffb066", color: "#3a1626" },
    ],
    hospitality: { tierId: "upper", boxWidth: 3.6 },
    harbor: { centerU: NORTH_CENTER },
    // Toward the city, on the axis of the sun.
    entrance: { centerU: NORTH_CENTER + 0.5 },
  },
};

/** The match sold by the demo shop. */
export const auroraEvent: EventInfo = {
  id: "aurora-fc-port-halden",
  competition: "Northern League",
  dateLabel: "Saturday 20 March 2027, 20:00",
  home: { name: "Aurora FC", shortName: "AUR", color: "#ff5d45" },
  away: { name: "Port Halden", shortName: "HAL", color: "#5f8fd6" },
};
