import {
  createOutline,
  rowHeight,
  rowOffset,
  type Outline,
  type Venue,
  type VenueConfig,
} from "@seatly/venue-core";

/** Lines of the small plan on the ticket, in meters, with the pitch center in the middle. */
export type Plan = {
  viewBox: readonly [x: number, y: number, width: number, height: number];
  building: string;
  pitch: string;
};

const cache = new WeakMap<VenueConfig, Outline>();
const outlineOf = (config: VenueConfig): Outline => {
  const known = cache.get(config);
  if (known) return known;
  const made = createOutline({ ...config.pitch, cornerRadius: config.cornerRadius });
  cache.set(config, made);
  return made;
};

const EDGE = 9;

/** Around the outline; the corners are short in the parameter but wide on paper. */
const SAMPLES = 280;

/** From the ground plane to the paper: growing z points up, as someone facing it sees it. */
const place = (p: { x: number; z: number }) => ({ x: -p.x, y: -p.z });

function path(points: Array<{ x: number; z: number }>): string {
  const at = points.map(place).map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`);
  return `M${at.join("L")}Z`;
}

/** Offsets of the front and the back of a tier. */
function depthOf(config: VenueConfig, tierId: string): readonly [number, number] {
  const tier = config.tiers.find((t) => t.id === tierId)!;
  const half = tier.rowDepth / 2;
  return [rowOffset(tier, 0) - half, rowOffset(tier, tier.rowCount - 1) + half];
}

export function buildPlan(config: VenueConfig): Plan {
  const outline = outlineOf(config);
  const top = config.tiers.reduce((a, b) => (rowHeight(b, 0) > rowHeight(a, 0) ? b : a));
  const outer = depthOf(config, top.id)[1];
  const ring = (offset: number) =>
    path(Array.from({ length: SAMPLES }, (_, i) => outline.point(i / SAMPLES, offset)));
  const width = config.pitch.length + 2 * (outer + EDGE);
  const height = config.pitch.width + 2 * (outer + EDGE);
  return {
    viewBox: [-width / 2, -height / 2, width, height],
    building: ring(outer),
    pitch: ring(0),
  };
}

export function sectionOnPlan(config: VenueConfig, sectionIndex: number): string {
  const outline = outlineOf(config);
  const { span, tierId } = config.sections[sectionIndex]!;
  const [front, back] = depthOf(config, tierId);
  const us = Array.from({ length: 7 }, (_, i) => span.from + ((span.to - span.from) * i) / 6);
  return path([
    ...us.map((u) => outline.point(u, front)),
    ...us.reverse().map((u) => outline.point(u, back)),
  ]);
}

export function seatOnPlan(venue: Venue, seatIndex: number): { x: number; y: number } {
  const p = venue.seats.positions;
  return place({ x: p[3 * seatIndex]!, z: p[3 * seatIndex + 2]! });
}
