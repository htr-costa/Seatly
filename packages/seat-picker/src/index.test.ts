import { describe, expect, it } from "vitest";
import * as seatPicker from "./index";

describe("@seatly/seat-picker public API", () => {
  it("exports StadiumCanvas", () => {
    expect(typeof seatPicker.StadiumCanvas).toBe("function");
  });
});
