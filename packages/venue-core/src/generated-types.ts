import type { SectionKind, VenueConfig } from "./types";

export type GeneratedRow = { index: number; seatStart: number; seatCount: number };

export type GeneratedSection = {
  id: string;
  name: string;
  tierId: string;
  kind: SectionKind;
  zoneId: string;
  seatStart: number;
  seatCount: number;
  rows: GeneratedRow[];
};

/** Flat per-seat arrays, all indexed by seat index. */
export type SeatBuffers = {
  /** 3 floats (x, y, z) per seat. */
  positions: Float32Array;
  /** Rotation about +y; the seat faces (sin yaw, 0, cos yaw), toward the pitch. */
  yaw: Float32Array;
  /** Index into `Venue.sections`. */
  sectionIndex: Uint16Array;
  /** Index into `config.zones`. */
  zoneIndex: Uint8Array;
  /** 1 for seats in an accessible section. */
  accessible: Uint8Array;
};

export type Venue = {
  config: VenueConfig;
  sections: GeneratedSection[];
  seatCount: number;
  seats: SeatBuffers;
  seatIds: string[];
  seatIndexById: Map<string, number>;
};
