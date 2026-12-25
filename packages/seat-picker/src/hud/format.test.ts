import type { SectionSummary } from "@seatly/venue-core";
import { describe, expect, it } from "vitest";
import { formatPrice, formatSeatTooltip, formatSectionTooltip } from "./format";

const base: SectionSummary = {
  index: 0,
  id: "LN2",
  name: "Lower North 2",
  label: "102",
  stand: "North Stand",
  tierId: "lower",
  tierName: "Lower Tier",
  zoneName: "Gold",
  priceCents: 18000,
  seatCount: 400,
  freeCount: 312,
  accessible: false,
};

describe("format", () => {
  it("formats prices in USD", () => {
    expect(formatPrice(18000)).toBe("$180.00");
    expect(formatPrice(0)).toBe("$0.00");
  });

  it("formats the section tooltip", () => {
    expect(formatSectionTooltip(base)).toBe("Lower North 2 · $180.00 · 312 free");
  });

  it("says sold out when nothing is free", () => {
    expect(formatSectionTooltip({ ...base, freeCount: 0 })).toBe(
      "Lower North 2 · $180.00 · sold out",
    );
  });
});

describe("formatSeatTooltip", () => {
  const seat = { row: 8, number: 14, priceCents: 18000 };
  it("formats row, seat and price", () => {
    expect(formatSeatTooltip({ ...seat, accessible: false }, true)).toBe(
      "Row 8 · Seat 14 · $180.00",
    );
  });
  it("adds Accessible", () => {
    expect(formatSeatTooltip({ ...seat, accessible: true }, true)).toBe(
      "Row 8 · Seat 14 · $180.00 · Accessible",
    );
  });
  it("adds Unavailable last", () => {
    expect(formatSeatTooltip({ ...seat, accessible: true }, false)).toBe(
      "Row 8 · Seat 14 · $180.00 · Accessible · Unavailable",
    );
    expect(formatSeatTooltip({ ...seat, accessible: false }, false)).toBe(
      "Row 8 · Seat 14 · $180.00 · Unavailable",
    );
  });
});
