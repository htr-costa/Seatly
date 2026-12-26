import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { FIELD, hops } from "./field";
import { OpeningScreen } from "./OpeningScreen";

const render = (done: boolean) =>
  renderToStaticMarkup(createElement(OpeningScreen, { name: "Aurora Park", done }));

describe("OpeningScreen", () => {
  it("is complete in the HTML of the server, before any script runs", () => {
    const html = render(false);
    expect(html).toContain("Seatly");
    expect(html).toContain("@keyframes seatly-hop");
  });

  it("says that it is loading until it is done", () => {
    expect(render(false)).toMatch(/role="status"[^>]*>.*Opening .*Aurora Park/);
    expect(render(true)).not.toContain('role="status"');
  });

  it("ends its search on the chair in the middle", () => {
    const { x, size } = hops.at(-1)!;
    expect(x + size / 2).toBeCloseTo(FIELD.width / 2);
  });

  it("looks only at chairs a phone shows whole", () => {
    // The drawing is cut on both sides there: a 360 px screen shows 384 of its units.
    for (const { x, size } of hops) {
      expect(x).toBeGreaterThan(FIELD.width / 2 - 192);
      expect(x + size).toBeLessThan(FIELD.width / 2 + 192);
    }
  });

  it("keeps its style sheet readable for the browser", () => {
    // Escaped quotes would break the rules and the hydration.
    const css = /<style>(.*?)<\/style>/s.exec(render(false))![1]!;
    expect(css).not.toMatch(/&(quot|gt|lt|amp|#x27);/);
  });
});
