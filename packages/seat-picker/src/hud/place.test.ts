import { auroraPark, generateVenue, getSectionSummary } from "@seatly/venue-core";
import { describe, expect, it } from "vitest";
import { describeAction, describeNextStep, describePlace, type PlaceInput } from "./place";

const venue = generateVenue(auroraPark);
const free = new Uint8Array(venue.seatCount).fill(1);
const section = venue.sections.findIndex((s) => s.id === "318");
const seat = venue.seatIndexById.get("318-R25-S8")!;
const input = (over: Partial<PlaceInput>): PlaceInput => ({
  venue,
  availability: free,
  view: { kind: "overview" },
  hoveredSection: null,
  detailSeat: null,
  lastSection: null,
  selected: [],
  ...over,
});

describe("describePlace", () => {
  it("invites to choose while nothing is pointed at", () => {
    const p = describePlace(input({}));
    expect([p.section, p.row, p.seat]).toEqual([null, null, null]);
    expect(p.title).toBe("Choose a section");
    expect(p.detail).toBe("41,960 seats from $38");
    expect(p.back).toBeNull();
  });

  it("names the hovered section, then the last one visited", () => {
    const s = getSectionSummary(venue, free, section);
    const hovered = describePlace(input({ hoveredSection: section, lastSection: 0 }));
    expect(hovered).toMatchObject({
      section: "318",
      row: null,
      seat: null,
      title: `${s.stand}, ${s.tierName}`,
      detail: `${s.freeCount} seats from $${s.priceCents / 100}`,
      back: null,
    });
    expect(describePlace(input({ lastSection: section })).section).toBe("318");
  });

  it("offers the way out of a section and of a seat", () => {
    const view = { kind: "section", sectionIndex: section } as const;
    expect(describePlace(input({ view, hoveredSection: 3 }))).toMatchObject({
      section: "318",
      back: "All sections",
    });
    const inSeat = { kind: "seat", sectionIndex: section, seatIndex: seat } as const;
    expect(describePlace(input({ view: inSeat }))).toMatchObject({
      section: "318",
      row: "25",
      seat: "8",
      back: "Section 318",
    });
  });

  it("describes a tapped seat with its state in words", () => {
    const view = { kind: "section", sectionIndex: section } as const;
    const tapped = describePlace(input({ view, detailSeat: seat, selected: [seat] }));
    expect(tapped).toMatchObject({ row: "25", seat: "8" });
    expect(tapped.detail).toMatch(/^Selected, \$\d+$/);
    const taken = free.slice();
    taken[seat] = 0;
    expect(describePlace(input({ view, detailSeat: seat, availability: taken })).detail).toContain(
      "Taken",
    );
  });

  it("says when a section is sold out", () => {
    const none = new Uint8Array(venue.seatCount);
    const p = describePlace(input({ hoveredSection: section, availability: none }));
    expect(p.detail).toBe("Sold out");
  });
});

describe("describeAction", () => {
  const inSeat = { kind: "seat", sectionIndex: section, seatIndex: seat } as const;
  it("buys the seat in view when it is the only one selected", () => {
    const a = describeAction(input({ view: inSeat, selected: [seat] }));
    expect(a).toMatchObject({ kind: "buy", label: "Buy this seat" });
    expect(a!.price).toMatch(/^\$\d+$/);
  });
  it("counts several seats", () => {
    const a = describeAction(input({ view: inSeat, selected: [seat, seat + 1] }));
    expect(a).toMatchObject({ kind: "buy", label: "Buy 2 seats" });
    const one = describeAction(input({ selected: [seat] }));
    expect(one).toMatchObject({ kind: "buy", label: "Buy 1 seat" });
  });
  it("offers to select the seat in view again after it was removed", () => {
    expect(describeAction(input({ view: inSeat }))).toMatchObject({
      kind: "select",
      label: "Select this seat",
    });
  });
  it("offers nothing for a seat that was taken, and says so", () => {
    const taken = free.slice();
    taken[seat] = 0;
    const now = { view: inSeat, availability: taken };
    expect(describeAction(input(now))).toBeNull();
    expect(describePlace(input(now)).detail).toContain("Taken");
    // Seats chosen elsewhere can still be bought.
    expect(describeAction(input({ ...now, selected: [seat + 1] }))).toMatchObject({
      kind: "buy",
      label: "Buy 1 seat",
    });
  });
  it("opens the section that the text next to it names", () => {
    const a = describeAction(input({ lastSection: section, hoveredSection: 3 }));
    expect(a).toMatchObject({ kind: "enter", sectionIndex: 3 });
    expect(describeAction(input({ lastSection: section }))).toMatchObject({
      sectionIndex: section,
    });
  });
  it("leads back to the last section, and is absent without a selection", () => {
    expect(describeAction(input({ lastSection: section }))).toMatchObject({
      kind: "enter",
      label: "See the seats",
    });
    expect(describeAction(input({}))).toBeNull();
    const view = { kind: "section", sectionIndex: section } as const;
    expect(describeAction(input({ view }))).toBeNull();
  });
});

describe("describeNextStep", () => {
  it("says what to do on the blank stub", () => {
    const view = { kind: "section", sectionIndex: section } as const;
    expect(describeNextStep(input({}))).toBe("Start with a section");
    expect(describeNextStep(input({ hoveredSection: section }))).toBe("Open it to pick a seat");
    expect(describeNextStep(input({ view }))).toBe("Pick a lit seat");
    const none = new Uint8Array(venue.seatCount);
    expect(describeNextStep(input({ view, availability: none }))).toBe("Try another section");
    const inSeat = { kind: "seat", sectionIndex: section, seatIndex: seat } as const;
    expect(describeNextStep(input({ view: inSeat, availability: none }))).toBe(
      "This seat is taken",
    );
  });
});
