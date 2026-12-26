/** Point on the ground plane. `y` is height and is not part of this type. */
export type Vec2 = { x: number; z: number };

export type PriceZone = { id: string; name: string; basePriceCents: number };

/** All lengths in meters. */
export type TierConfig = {
  id: string;
  /** Shown to people, for example "Upper Tier". */
  name?: string;
  startOffset: number;
  rowCount: number;
  rowDepth: number;
  rowRise: number;
  baseHeight: number;
  seatWidth: number;
};

export type SectionKind = "regular" | "accessible";

export type SectionConfig = {
  id: string;
  name: string;
  tierId: string;
  kind: SectionKind;
  zoneId: string;
  /**
   * Fraction of the perimeter, `0 <= from < to <= 1`. `u = 0` is the midpoint
   * of the east end (+x), growing counter-clockwise seen from above.
   */
  span: { from: number; to: number };
  /** 0-based rows, `to` exclusive. Limits the rows used. */
  rowRange?: { from: number; to: number };
  /** Short number people read on signs, for example "318". Defaults to the id. */
  label?: string;
  /** Stand the section belongs to, for example "Meridian Stand". */
  stand?: string;
  /** Entrance (vomitory) in the middle of the section: these seats do not exist. */
  opening?: SectionOpening;
};

/** Rows are 0-based and `rowTo` is exclusive; `width` is in meters along the row. */
export type SectionOpening = { rowFrom: number; rowTo: number; width: number };

export type VenueConfig = {
  id: string;
  name: string;
  sport: "football" | "basketball";
  pitch: { length: number; width: number };
  cornerRadius: number;
  sectionGap: number;
  tiers: TierConfig[];
  zones: PriceZone[];
  sections: SectionConfig[];
  presentation?: VenuePresentation;
};

/** Venue name spelled with seat colors across a stand. */
export type MosaicConfig = {
  /** A to Z, 0 to 9 and spaces. */
  text: string;
  tierId: string;
  /** Perimeter parameter at the middle of the text. */
  centerU: number;
  /** 0-based rows covered by the letters, `to` exclusive. */
  rows: { from: number; to: number };
  /** Meters. */
  letterWidth: number;
  letterGap: number;
  strokeWidth: number;
};

/**
 * A rising sun drawn with chairs: a half disc that stands on the first row of a ring, and colors
 * that spread from it around the whole bowl, mixed chair by chair. The rings below mirror it.
 */
export type SunriseConfig = {
  tierId: string;
  /** Perimeter parameter of the middle of the disc. */
  centerU: number;
  /** Meters along the stand. */
  radius: number;
  disc: string;
  /** Colors by distance from the middle of the disc, meters, nearest first. */
  glow: Array<{ color: string; at: number }>;
};

export type BoardConfig = { text: string; background: string; color: string };

/**
 * How the venue looks, kept as data so the scene has no venue-specific code (ADR 0002).
 * Colors are `#rrggbb` in sRGB.
 */
export type VenuePresentation = {
  /** Seat color per tier id. */
  seatColors: Record<string, string>;
  mosaicColor: string;
  mosaic?: MosaicConfig;
  /** Replaces the colors per tier. */
  sunrise?: SunriseConfig;
  /** Messages of the LED ribbons, repeated around the bowl. */
  ribbon: string[];
  /** Advertising boards around the pitch, repeated in order. */
  boards: BoardConfig[];
  /** Hospitality boxes under the front of this tier. */
  hospitality?: { tierId: string; boxWidth: number };
  /** Water behind the side of the bowl at this perimeter parameter. */
  harbor?: { centerU: number };
  /** Main entrance in the outer wall, with the name of the venue above it and across from it. */
  entrance?: { centerU: number };
};

export type TeamInfo = { name: string; shortName: string; color: string };

/** The match being sold. Separate from the venue, which hosts many events. */
export type EventInfo = {
  id: string;
  competition: string;
  /** Already formatted for display, in the venue's local time. */
  dateLabel: string;
  home: TeamInfo;
  away: TeamInfo;
};
