import { describe, expect, it } from "vitest";
import { parseQuality } from "./quality-param";

describe("parseQuality", () => {
  it("defaults to high when absent", () => expect(parseQuality(null)).toBe("high"));
  it("accepts the three presets", () => {
    expect(parseQuality("high")).toBe("high");
    expect(parseQuality("medium")).toBe("medium");
    expect(parseQuality("low")).toBe("low");
  });
  it("falls back to medium for anything else", () => {
    expect(parseQuality("ultra")).toBe("medium");
    expect(parseQuality("")).toBe("medium");
  });
});
