export type {
  BoardConfig,
  EventInfo,
  MosaicConfig,
  PriceZone,
  SectionConfig,
  SectionKind,
  SectionOpening,
  SunriseConfig,
  TeamInfo,
  TierConfig,
  Vec2,
  VenueConfig,
  VenuePresentation,
} from "./types";
export { MAX_GLOW, parseVenueConfig, VenueConfigError } from "./config";
export type { Outline } from "./outline";
export { createOutline } from "./outline";
export type { GeneratedRow, GeneratedSection, SeatBuffers, Venue } from "./generated-types";
export { generateVenue, getOpeningCenter, VenueGenerationError } from "./generate";
export { auroraEvent, auroraPark } from "./venues/aurora-park";
export { AvailabilityError, createAvailabilitySnapshot } from "./availability";
export type { SeatInfo, SectionSummary } from "./queries";
export {
  getAdjacentSection,
  getSeatInfo,
  getSectionOrder,
  getSectionSummary,
  getTierSummaries,
} from "./queries";
export type { TierSummary } from "./queries";
export { buildMosaicMask } from "./mosaic";
export { buildSeatColors, getSunCenter } from "./seat-colors";
export { rowHeight, rowOffset } from "./rows";
export type { Vec3 } from "./section-geometry";
export { getSectionFocus } from "./section-geometry";
