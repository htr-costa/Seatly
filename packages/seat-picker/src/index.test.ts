import { describe, expect, it } from "vitest";
import * as seatPicker from "./index";

describe("@seatly/seat-picker public API", () => {
  it("exports StadiumCanvas", () => {
    expect(typeof seatPicker.StadiumCanvas).toBe("function");
  });

  it("exports the seat rendering API", () => {
    expect(typeof seatPicker.SeatField).toBe("function");
    expect(typeof seatPicker.buildSeatColors).toBe("function");
    expect(seatPicker.defaultSeatPalette.available).toHaveLength(3);
    expect(seatPicker.defaultSeatPalette.unavailable).toHaveLength(3);
  });

  it("exports the stadium structure API", () => {
    expect(typeof seatPicker.StadiumStructure).toBe("function");
    expect(typeof seatPicker.Pitch).toBe("function");
    expect(typeof seatPicker.Floodlights).toBe("function");
    expect(typeof seatPicker.buildBowlShellGeometry).toBe("function");
    expect(typeof seatPicker.buildRoofGeometry).toBe("function");
    expect(typeof seatPicker.buildPitchLines).toBe("function");
    expect(typeof seatPicker.getFloodlightPositions).toBe("function");
  });
});
