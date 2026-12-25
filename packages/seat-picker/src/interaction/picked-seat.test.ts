import { generateVenue, auroraPark } from "@seatly/venue-core";
import { describe, expect, it } from "vitest";
import { selectionFromIds, toPickedSeats } from "./picked-seat";

const venue = generateVenue(auroraPark);

describe("picked seats", () => {
  it("maps ids to indices, ignoring unknown ids", () => {
    const id = (i: number) => venue.seatIds[i]!;
    expect(selectionFromIds(venue, [id(5), "nope", id(2)])).toEqual([5, 2]);
    expect(selectionFromIds(venue, undefined)).toEqual([]);
  });
  it("maps indices to PickedSeat in selection order", () => {
    const seats = toPickedSeats(venue, [9, 3]);
    expect(seats.map((s) => s.id)).toEqual([venue.seatIds[9], venue.seatIds[3]]);
    expect(Object.keys(seats[0]!).sort()).toEqual(
      ["accessible", "id", "number", "priceCents", "row", "sectionId"].sort(),
    );
  });
});
