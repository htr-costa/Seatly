import { describe, expect, it } from "vitest";
import { formatPrice } from "./format";

describe("formatPrice", () => {
  it("formats prices in USD, with cents only when there are any", () => {
    expect(formatPrice(6000)).toBe("$60");
    expect(formatPrice(6250)).toBe("$62.50");
    expect(formatPrice(125000)).toBe("$1,250");
    expect(formatPrice(0)).toBe("$0");
  });
});
