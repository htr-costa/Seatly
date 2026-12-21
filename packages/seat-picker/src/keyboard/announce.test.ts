import { auroraPark, generateVenue, getSeatInfo, getSectionSummary } from "@seatly/venue-core";
import { describe, expect, it } from "vitest";
import { announceSeat, announceSection } from "./announce";

const venue = generateVenue(auroraPark);
const free = new Uint8Array(venue.seatCount).fill(1);

describe("announceSection", () => {
  it("contains name, price and free count", () => {
    const s = getSectionSummary(venue, free, 0);
    const text = announceSection(s);
    expect(text).toContain(s.name);
    expect(text).toMatch(/\$\d+\.\d{2}/);
    expect(text).toContain(`${s.freeCount} free`);
  });
});

describe("announceSeat", () => {
  const info = getSeatInfo(venue, 10);
  it("says available, selected and unavailable", () => {
    expect(announceSeat(info, false, true)).toMatch(/^Row \d+, seat \d+, \$\d+\.\d{2}, available/);
    expect(announceSeat(info, true, true)).toContain("selected");
    expect(announceSeat(info, false, false)).toContain("unavailable");
  });
  it("mentions accessible seats", () => {
    expect(announceSeat({ ...info, accessible: true }, false, true)).toContain("accessible");
  });
});
