import { describe, expect, it } from "vitest";
import { parseQuality } from "./quality-param";

describe("parseQuality", () => {
  it("accepts the three presets", () => {
    expect(parseQuality("high")).toBe("high");
    expect(parseQuality("medium")).toBe("medium");
    expect(parseQuality("low")).toBe("low");
  });
  it("is automatic when absent or unknown", () => {
    expect(parseQuality(null)).toBe("auto");
    expect(parseQuality("auto")).toBe("auto");
    expect(parseQuality("ultra")).toBe("auto");
    expect(parseQuality("")).toBe("auto");
  });
});
