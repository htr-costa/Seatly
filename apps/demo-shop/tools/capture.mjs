/**
 * Captures the reference poses of the seat picker as PNG files.
 *
 *   node apps/demo-shop/tools/capture.mjs --out <dir> [--url http://localhost:3100]
 *     [--shots overview,hover,section,...] [--size 1440x900] [--dpr 1] [--quality high] [--clean]
 *     [--still]
 *
 * It drives the picker through `window.__seatly` (`?debug=1`) on the real GPU.
 */
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";

const { values: o } = parseArgs({
  options: {
    url: { type: "string", default: "http://localhost:3100" },
    out: { type: "string", default: "captures" },
    shots: { type: "string", default: "overview,hover,section,seat,side,sky,dive,leave" },
    size: { type: "string", default: "1440x900" },
    dpr: { type: "string", default: "1" },
    quality: { type: "string", default: "high" },
    section: { type: "string", default: "311" },
    seat: { type: "string", default: "311-R25-S8" },
    /** Hides the interface. */
    clean: { type: "boolean", default: false },
    /** Nothing moves on its own, so two runs give the same picture. Flights become cuts, too. */
    still: { type: "boolean", default: false },
  },
});
const [width, height] = o.size.split("x").map(Number);
const deg = Math.PI / 180;

mkdirSync(o.out, { recursive: true });
const browser = await chromium.launch({
  channel: "chromium",
  args: ["--enable-gpu", "--ignore-gpu-blocklist"],
});
const page = await browser.newPage({
  viewport: { width, height },
  deviceScaleFactor: Number(o.dpr),
  isMobile: width < 600,
  hasTouch: width < 600,
  reducedMotion: o.still ? "reduce" : "no-preference",
});
page.on("console", (m) => {
  if (m.type() === "error" || m.type() === "warning") console.log(`[${m.type()}]`, m.text());
});
page.on("pageerror", (e) => console.log("[pageerror]", e.message));
await page.goto(`${o.url}/dev/stadium?quality=${o.quality}&debug=1`);
await page.waitForFunction(() => window.__seatly, undefined, { timeout: 60_000 });
await page.addStyleTag({
  content: `.readout, nextjs-portal, .seatly::after { display: none !important }${
    o.clean ? ".seatly-top, .seatly-bottom, .seatly-shade { display: none !important }" : ""
  }`,
});

await page.mouse.move(width / 2, 1);
await page.locator(".seatly-opening").waitFor({ state: "detached" });
// The scene fades in once it is ready.
await page.waitForFunction(
  () => getComputedStyle(document.querySelector(".seatly-stage")).opacity === "1",
  undefined,
  { timeout: 20_000 },
);
const settled = () =>
  page.waitForFunction(
    () => document.querySelector(".seatly")?.getAttribute("data-settled") === "true",
    undefined,
    { timeout: 20_000 },
  );
const call = (name, ...args) => page.evaluate(([n, a]) => window.__seatly[n](...a), [name, args]);
const shot = async (name) => {
  await page.waitForTimeout(350);
  await page.screenshot({ path: join(o.out, `${name}.png`) });
  console.log(name);
};
/** Runs a flight and freezes it `at` seconds after the start. */
const freeze = async (start, at) => {
  await call("setTimeScale", 0.25);
  await start();
  await page.waitForTimeout((at / 0.25) * 1000);
  await call("setTimeScale", 0.04);
};

const steps = {
  async overview() {
    await call("showOverview");
    await page.mouse.move(width / 2, 1);
  },
  async hover() {
    await call("showOverview");
    await settled();
    await page.focus(".seatly");
    // The keyboard reaches a known section: walk the upper ring until it is in focus.
    for (let i = 0; i < 60; i++) {
      const at = await page.getAttribute(".seatly", "data-hover-section");
      if (at === o.section) break;
      await page.keyboard.press(at && at[0] !== o.section[0] ? "ArrowUp" : "ArrowRight");
    }
  },
  section: () => call("showSection", o.section),
  seat: () => call("showSeat", o.seat),
  async side() {
    await call("showSeat", o.seat);
    await settled();
    await call("look", -78 * deg, -4 * deg);
  },
  async sky() {
    await call("showSeat", o.seat);
    await settled();
    await call("look", 24 * deg, 20 * deg);
  },
};
const frozen = {
  dive: ["section", () => call("showSeat", o.seat), 0.72],
  leave: ["section", () => call("showOverview"), 0.75],
  enter: ["overview", () => call("showSection", o.section), 0.75],
};

for (const name of o.shots.split(",")) {
  if (steps[name]) {
    await steps[name]();
    await page.waitForTimeout(100);
    await settled();
    await shot(name);
    continue;
  }
  const [from, start, at] = frozen[name];
  await steps[from]();
  await page.waitForTimeout(100);
  await settled();
  await freeze(start, at);
  await shot(name);
  await call("setTimeScale", 1);
  await settled();
}
await browser.close();
