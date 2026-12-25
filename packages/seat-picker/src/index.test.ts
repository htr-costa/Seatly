import { describe, expect, it } from "vitest";
import * as seatPicker from "./index";

describe("@seatly/seat-picker public API", () => {
  it("exports the picker and the few helpers a shop needs around it", () => {
    expect(Object.keys(seatPicker).sort()).toEqual([
      "MAX_SELECTED_SEATS",
      "SeatPicker",
      "formatPrice",
      "getQualitySettings",
    ]);
  });
});
