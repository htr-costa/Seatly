// Measures GPU and CPU time per frame, draw calls, triangles and texture memory of the running
// production build, per preset and view. Usage:
//   pnpm build && pnpm --filter @seatly/demo-shop start -p 3200
//   node apps/demo-shop/tools/perf.mjs [--url http://localhost:3200/dev/stadium] [--out file.json]
//        [--presets low,medium,high] [--size 1920x1080] [--dpr 1]
import { readFileSync, writeFileSync } from "node:fs";
import { chromium } from "@playwright/test";

const args = Object.fromEntries(
  process.argv
    .slice(2)
    .join(" ")
    .split("--")
    .filter(Boolean)
    .map((s) => s.trim().split(/\s+/)),
);
const url = args.url ?? "http://localhost:3200/dev/stadium";
const [width, height] = (args.size ?? "1920x1080").split("x").map(Number);
const deviceScaleFactor = Number(args.dpr ?? 1);
const presets = (args.presets ?? "low,medium,high").split(",");
const probe = readFileSync(new URL("./perf-probe.js", import.meta.url), "utf8");
/** Active time sampled per view; frames run uncapped, so this is hundreds of frames. */
const SAMPLE_MS = 2500;

const quantile = (list, q) => {
  const s = [...list].sort((a, b) => a - b);
  return s.length ? s[Math.min(s.length - 1, Math.floor(q * s.length))] : NaN;
};
const round = (x, d = 2) => Number(x.toFixed(d));

/** Drags in a small circle so the camera and the picking stay busy, and samples every frame. */
async function sample(page) {
  const cx = width / 2;
  const cy = height / 2;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.evaluate(() => {
    window.__perf.reset();
    window.__perf.on = true;
  });
  const end = Date.now() + SAMPLE_MS;
  for (let i = 0; Date.now() < end; i++) {
    await page.mouse.move(cx + Math.sin(i / 14) * 90, cy + Math.cos(i / 14) * 30 - 30);
  }
  const data = await page.evaluate(() => {
    window.__perf.on = false;
    return { frames: window.__perf.frames, bytes: window.__perf.textureBytes };
  });
  await page.mouse.up();
  const frames = data.frames.slice(5);
  const gpu = frames.map((f) => f.gpu).filter((x) => x !== null);
  return {
    frames: frames.length,
    gpuMs: round(quantile(gpu, 0.5)),
    gpuP95: round(quantile(gpu, 0.95)),
    cpuMs: round(
      quantile(
        frames.map((f) => f.cpu),
        0.5,
      ),
    ),
    cpuP95: round(
      quantile(
        frames.map((f) => f.cpu),
        0.95,
      ),
    ),
    calls: Math.round(
      quantile(
        frames.map((f) => f.calls),
        0.5,
      ),
    ),
    tris: Math.round(
      quantile(
        frames.map((f) => f.tris),
        0.5,
      ),
    ),
    textureMB: round(data.bytes / 1048576, 1),
  };
}

/** Frames drawn during two seconds without input. */
async function idleFrames(page) {
  await page.waitForTimeout(Number(args.settle ?? 9000));
  await page.evaluate(() => {
    window.__perf.reset();
    window.__perf.on = true;
  });
  await page.waitForTimeout(2000);
  return page.evaluate(() => {
    window.__perf.on = false;
    return window.__perf.frames.length;
  });
}

async function enterSection(page) {
  if (await page.evaluate(() => Boolean(window.__seatly))) {
    await page.evaluate(() => window.__seatly.enterSection("304"));
  } else {
    for (const fy of [0.3, 0.26, 0.34, 0.22, 0.4]) {
      await page.mouse.move(width / 2, height * fy, { steps: 3 });
      await page.waitForTimeout(250);
      if (await page.getByRole("tooltip").isVisible()) break;
    }
    await page.mouse.down();
    await page.mouse.up();
  }
  await page.locator("[data-view='section']").waitFor({ timeout: 10_000 });
  await page.waitForTimeout(3000);
}

const browser = await chromium.launch({
  channel: "chromium",
  args: [
    "--enable-gpu",
    "--ignore-gpu-blocklist",
    "--disable-gpu-vsync",
    "--disable-frame-rate-limit",
  ],
});
const results = [];
let renderer = "";
for (const preset of presets) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor });
  await page.addInitScript(probe);
  await page.goto(`${url}?quality=${preset}&debug=1`);
  await page.locator("canvas").waitFor();
  await page.waitForTimeout(3000);
  const row = { preset, overview: await sample(page) };
  await page.waitForTimeout(800);
  await enterSection(page);
  row.section = await sample(page);
  if (await page.evaluate(() => Boolean(window.__seatly))) {
    await page.evaluate(() => window.__seatly.enterSeat("304-R12-S8"));
    await page.locator("[data-view='seat']").waitFor();
    await page.waitForTimeout(3000);
    row.seat = await sample(page);
  }
  row.idleFramesIn2s = await idleFrames(page);
  renderer = await page.evaluate(() => window.__perf.renderer);
  results.push(row);
  await page.close();
}
await browser.close();
const report = { renderer, size: `${width}x${height}`, dpr: deviceScaleFactor, url, results };
if (args.out) writeFileSync(args.out, JSON.stringify(report, null, 2) + "\n");
console.log(renderer);
for (const r of results) {
  console.table({ overview: r.overview, section: r.section, ...(r.seat ? { seat: r.seat } : {}) });
  console.log(`${r.preset}: ${r.idleFramesIn2s} frames drawn in 2 s of idle`);
}
