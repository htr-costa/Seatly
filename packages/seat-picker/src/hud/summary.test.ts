import { describe, expect, it } from "vitest";
import type { PickedSeat } from "../interaction/picked-seat";
import { summarizeSelection } from "./summary";

const seat = (priceCents: number): PickedSeat => ({
  id: "s",
  sectionId: "a",
  row: 1,
  number: 1,
  priceCents,
  accessible: false,
});

describe("summarizeSelection", () => {
  it("uses the singular for one seat", () => {
    expect(summarizeSelection([seat(18000)])).toEqual({
      count: 1,
      totalCents: 18000,
      label: "1 seat · $180.00",
    });
  });

  it("sums the prices of several seats", () => {
    const s = summarizeSelection([seat(18000), seat(18000)]);
    expect(s.label).toBe("2 seats · $360.00");
    expect(s.totalCents).toBe(36000);
  });

  it("describes an empty selection", () => {
    expect(summarizeSelection([])).toEqual({ count: 0, totalCents: 0, label: "No seats selected" });
  });
});
