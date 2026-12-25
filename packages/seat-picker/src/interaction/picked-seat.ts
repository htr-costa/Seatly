import { getSeatInfo, type Venue } from "@seatly/venue-core";

export type PickedSeat = {
  id: string;
  sectionId: string;
  row: number;
  number: number;
  priceCents: number;
  accessible: boolean;
};

export function toPickedSeat(venue: Venue, index: number): PickedSeat {
  const info = getSeatInfo(venue, index);
  return {
    id: info.id,
    sectionId: info.sectionId,
    row: info.row,
    number: info.number,
    priceCents: info.priceCents,
    accessible: info.accessible,
  };
}

/** Seats in selection order. */
export function toPickedSeats(venue: Venue, indices: readonly number[]): PickedSeat[] {
  return indices.map((i) => toPickedSeat(venue, i));
}

/** Seat ids to indices; unknown ids are ignored. */
export function selectionFromIds(venue: Venue, ids: readonly string[] | undefined): number[] {
  const out: number[] = [];
  for (const id of ids ?? []) {
    const i = venue.seatIndexById.get(id);
    if (i !== undefined) out.push(i);
  }
  return out;
}
