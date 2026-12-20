/** Point on the ground plane. `y` is height and is not part of this type. */
export type Vec2 = { x: number; z: number };

export type PriceZone = { id: string; name: string; basePriceCents: number };

/** All lengths in meters. */
export type TierConfig = {
  id: string;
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
};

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
};
