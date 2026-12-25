import { parseVenueConfig } from "./config";
import type { GeneratedRow, GeneratedSection, Venue } from "./generated-types";
import { createOutline, type Outline } from "./outline";
import { rowHeight, rowOffset } from "./rows";
import type { SectionConfig, VenueConfig } from "./types";

export class VenueGenerationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "VenueGenerationError";
  }
}

/**
 * Perimeter parameter of the middle of a section's entrance, or null when it has none. An entrance
 * is a straight cut: around a corner the middle of each row would drift, so all rows share this.
 */
export function getOpeningCenter(
  config: VenueConfig,
  section: SectionConfig,
  outline: Outline = createOutline({ ...config.pitch, cornerRadius: config.cornerRadius }),
): number | null {
  const tier = config.tiers.find((t) => t.id === section.tierId);
  const o = section.opening;
  if (!o || !tier) return null;
  const offset = rowOffset(tier, (o.rowFrom + o.rowTo - 1) / 2);
  const { from, to } = section.span;
  const start = outline.arcLength(0, from, offset);
  return outline.paramAtArc(start + outline.arcLength(from, to, offset) / 2, offset);
}

/** Seat places removed by an entrance, `to` exclusive. Empty when from === to. */
type Skip = { from: number; to: number };

/** `center` is where the entrance is, measured along the row from the edge of the first place. */
function openingSlots(
  section: SectionConfig,
  row: number,
  center: number,
  slots: number,
  seatWidth: number,
): Skip {
  const o = section.opening;
  if (!o || row < o.rowFrom || row >= o.rowTo) return { from: 0, to: 0 };
  // A place is removed when its seat would touch the opening.
  const first = (center - o.width / 2) / seatWidth;
  const last = (center + o.width / 2) / seatWidth;
  const from = Math.min(slots, Math.max(0, Math.floor(first + 1e-6)));
  const to = Math.max(from, Math.min(slots, Math.ceil(last - 1e-6)));
  if (to - from >= slots) {
    throw new VenueGenerationError(
      `Section "${section.id}" row ${row + 1} has no room for a seat beside its opening`,
    );
  }
  return { from, to };
}

/** Builds the seat layout described by `config`. Pure and deterministic. */
export function generateVenue(input: VenueConfig): Venue {
  const config = parseVenueConfig(input);
  const outline = createOutline({
    length: config.pitch.length,
    width: config.pitch.width,
    cornerRadius: config.cornerRadius,
  });
  const tiers = new Map(config.tiers.map((t) => [t.id, t]));
  const zoneIndexById = new Map(config.zones.map((z, i) => [z.id, i]));

  // Pass 1: count seats per row.
  // `slots` are the seat places that fit; an opening leaves `count` of them with a seat.
  // `start` is the arc length where the first place begins; the places are centered in the span.
  type Plan = {
    rowIndex: number;
    offset: number;
    y: number;
    start: number;
    slots: number;
    skip: Skip;
  };
  const plans: Plan[][] = [];
  let total = 0;
  for (const section of config.sections) {
    const tier = tiers.get(section.tierId);
    if (!tier) {
      throw new VenueGenerationError(
        `Section "${section.id}" uses unknown tier "${section.tierId}"`,
      );
    }
    const from = section.rowRange?.from ?? 0;
    const to = Math.min(section.rowRange?.to ?? tier.rowCount, tier.rowCount);
    const rows: Plan[] = [];
    const center = getOpeningCenter(config, section, outline) ?? section.span.from;
    let sectionSeats = 0;
    for (let r = from; r < to; r++) {
      const offset = rowOffset(tier, r);
      const arc = outline.arcLength(section.span.from, section.span.to, offset);
      const count = Math.floor((arc - config.sectionGap) / tier.seatWidth);
      if (count < 1) {
        throw new VenueGenerationError(
          `Section "${section.id}" row ${r + 1} has no room for a seat (arc ${arc.toFixed(2)} m)`,
        );
      }
      const margin = (arc - count * tier.seatWidth) / 2;
      const middle = outline.arcLength(section.span.from, center, offset) - margin;
      const skip = openingSlots(section, r, middle, count, tier.seatWidth);
      const start = outline.arcLength(0, section.span.from, offset) + margin;
      rows.push({ rowIndex: r, offset, y: rowHeight(tier, r), start, slots: count, skip });
      sectionSeats += count - (skip.to - skip.from);
    }
    if (sectionSeats === 0) {
      throw new VenueGenerationError(`Section "${section.id}" has no seats`);
    }
    plans.push(rows);
    total += sectionSeats;
  }

  const positions = new Float32Array(total * 3);
  const yaw = new Float32Array(total);
  const sectionIndex = new Uint16Array(total);
  const zoneIndex = new Uint8Array(total);
  const accessible = new Uint8Array(total);
  const seatIds: string[] = new Array<string>(total);
  const seatIndexById = new Map<string, number>();
  const sections: GeneratedSection[] = [];

  // Pass 2: place seats.
  let cursor = 0;
  config.sections.forEach((section, si) => {
    const tier = tiers.get(section.tierId)!;
    const zi = zoneIndexById.get(section.zoneId) ?? 0;
    const sectionStart = cursor;
    const rows: GeneratedRow[] = [];
    for (const plan of plans[si]!) {
      const rowStart = cursor;
      for (let i = 0; i < plan.slots; i++) {
        if (i >= plan.skip.from && i < plan.skip.to) continue;
        const u = outline.paramAtArc(plan.start + tier.seatWidth * (i + 0.5), plan.offset);
        const p = outline.point(u, plan.offset);
        const n = outline.normal(u);
        positions[3 * cursor] = p.x;
        positions[3 * cursor + 1] = plan.y;
        positions[3 * cursor + 2] = p.z;
        yaw[cursor] = Math.atan2(-n.x, -n.z);
        sectionIndex[cursor] = si;
        zoneIndex[cursor] = zi;
        accessible[cursor] = section.kind === "accessible" ? 1 : 0;
        const id = `${section.id}-R${plan.rowIndex + 1}-S${cursor - rowStart + 1}`;
        seatIds[cursor] = id;
        seatIndexById.set(id, cursor);
        cursor++;
      }
      rows.push({ index: plan.rowIndex, seatStart: rowStart, seatCount: cursor - rowStart });
    }
    sections.push({
      id: section.id,
      name: section.name,
      tierId: section.tierId,
      kind: section.kind,
      zoneId: section.zoneId,
      seatStart: sectionStart,
      seatCount: cursor - sectionStart,
      rows,
    });
  });

  return {
    config,
    sections,
    seatCount: total,
    seats: { positions, yaw, sectionIndex, zoneIndex, accessible },
    seatIds,
    seatIndexById,
  };
}
