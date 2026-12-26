/**
 * Records the whole journey (overview, section, seat, and back) with ffmpeg.
 *
 *   node apps/demo-shop/tools/record.mjs --out journey.mp4 [--url http://localhost:3200]
 *     [--size 1440x810] [--fps 60] [--frames dir] [--short]
 *
 * An `--out` that ends in .avif gives an animation that loops, like the one in the README:
 *
 *   node apps/demo-shop/tools/record.mjs --short --size 1200x676 --scale 1.5 --width 1440
 *     --out docs/images/journey.avif
 *
 * The page runs on a virtual clock that advances one frame per screenshot, so the video is smooth
 * on any machine. It shows how the motion looks; tools/perf.mjs tells how fast it runs.
 */
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { chromium } from "@playwright/test";

const { values: o } = parseArgs({
  options: {
    url: { type: "string", default: "http://localhost:3200" },
    out: { type: "string", default: "journey.mp4" },
    size: { type: "string", default: "1440x810" },
    fps: { type: "string", default: "60" },
    section: { type: "string", default: "311" },
    seat: { type: "string", default: "311-R25-S8" },
    /** Device pixels per CSS pixel: more of them give a sharper picture. */
    scale: { type: "string", default: "1" },
    /** Width of the result; the page keeps the one of `size`. */
    width: { type: "string" },
    /** AVIF quality: lower is better and heavier. */
    crf: { type: "string", default: "32" },
    /** Ends in the seat, after a single look around, with shorter pauses. */
    short: { type: "boolean", default: false },
    /** Also writes every frame here as JPEG, to inspect the transitions. */
    frames: { type: "string" },
  },
});
const [width, height] = o.size.split("x").map(Number);
const step = 1000 / Number(o.fps);
if (o.frames) mkdirSync(o.frames, { recursive: true });

const browser = await chromium.launch({
  channel: "chromium",
  args: ["--enable-gpu", "--ignore-gpu-blocklist"],
});
const page = await browser.newPage({
  viewport: { width, height },
  deviceScaleFactor: Number(o.scale),
});
await page.addInitScript(() => {
  // Until the recording starts the page runs on its own clock.
  const realNow = performance.now.bind(performance);
  const realFrame = window.requestAnimationFrame.bind(window);
  let now = null;
  let queue = [];
  performance.now = () => now ?? realNow();
  // The scene counts from the time of the frame.
  const frameTime = Object.getOwnPropertyDescriptor(AnimationTimeline.prototype, "currentTime");
  Object.defineProperty(document.timeline, "currentTime", {
    get: () => now ?? frameTime.get.call(document.timeline),
  });
  window.requestAnimationFrame = (f) => (now === null ? realFrame(f) : queue.push(f));
  window.__freeze = () => (now = realNow());
  window.__tick = (ms) => {
    now += ms;
    const callbacks = queue;
    queue = [];
    for (const f of callbacks) f(now);
  };
});
await page.goto(`${o.url}/?debug=1`);
await page.waitForFunction(() => window.__seatly, undefined, { timeout: 60_000 });
await page.locator(".seatly[data-ready=true][data-settled=true]").waitFor({ timeout: 60_000 });
// CSS runs on the real clock: start once the opening screen has left and the ticket is up.
await page.locator(".seatly-opening").waitFor({ state: "detached" });
await page.waitForFunction(
  () =>
    getComputedStyle(document.querySelector(".seatly-stage")).opacity === "1" &&
    [...document.querySelectorAll(".seatly-top, .seatly-bottom")].every(
      (el) => el.getAnimations().length === 0,
    ),
);
// A cursor for the viewer: screenshots do not include the system one.
await page.evaluate(() => {
  const cursor = document.createElement("div");
  cursor.style.cssText =
    "position:fixed;left:0;top:0;z-index:99;width:22px;height:22px;margin:-11px;border-radius:50%;" +
    "border:2px solid #fff;background:rgba(255,255,255,.25);pointer-events:none;" +
    "box-shadow:0 0 8px rgba(0,0,0,.6);transform:translate(-50px,-50px)";
  document.body.append(cursor);
  addEventListener(
    "pointermove",
    (e) => (cursor.style.transform = `translate(${e.clientX}px,${e.clientY}px)`),
    true,
  );
  addEventListener("pointerdown", () => (cursor.style.background = "rgba(255,200,87,.95)"), true);
  addEventListener("pointerup", () => (cursor.style.background = "rgba(255,255,255,.25)"), true);
  window.__freeze();
});

const animation = o.out.endsWith(".avif");
// prettier-ignore
const codec = animation
  ? ["-c:v", "libsvtav1", "-preset", "5", "-crf", o.crf, "-g", "9999", "-loop", "0",
     "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "iec61966-2-1", "-color_range", "tv"]
  : ["-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18", "-preset", "fast", "-movflags", "+faststart"];
const filters = [
  ...(o.width ? [`scale=${o.width}:-2:flags=lanczos`] : []),
  // The frames are JPEG, with other color math than video.
  ...(animation ? ["scale=out_range=tv:out_color_matrix=bt709", "format=yuv420p10le"] : []),
];
const scale = filters.length > 0 ? ["-vf", filters.join(",")] : [];
const ffmpeg = spawn(
  "ffmpeg",
  // prettier-ignore
  ["-v", "error", "-y", "-f", "image2pipe", "-c:v", "mjpeg", "-framerate", o.fps, "-i", "-",
   ...scale, ...codec, o.out],
  { stdio: ["pipe", "inherit", "inherit"] },
);
const cdp = await page.context().newCDPSession(page);
let index = 0;
async function frame() {
  await page.evaluate((ms) => window.__tick(ms), step);
  const { data } = await cdp.send("Page.captureScreenshot", { format: "jpeg", quality: 97 });
  const jpeg = Buffer.from(data, "base64");
  if (o.frames) writeFileSync(join(o.frames, `${String(index).padStart(4, "0")}.jpg`), jpeg);
  if (!ffmpeg.stdin.write(jpeg)) await once(ffmpeg.stdin, "drain");
  index++;
}
const hold = async (seconds) => {
  for (let i = 0; i < Math.round((seconds * 1000) / step); i++) await frame();
};

let at = { x: width * 0.62, y: height * 0.9 };
const ease = (t) => t * t * (3 - 2 * t);
/** Moves the mouse to a point over some time. */
async function move(to, seconds) {
  const from = at;
  const n = Math.round((seconds * 1000) / step);
  for (let i = 1; i <= n; i++) {
    const t = ease(i / n);
    at = { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
    await page.mouse.move(at.x, at.y);
    await frame();
  }
}
async function click() {
  await page.mouse.down();
  await hold(0.08);
  await page.mouse.up();
}
const centerOf = async (locator) => {
  const b = await locator.boundingBox();
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};
/** Sweeps the canvas until the picker reports the wanted id in `attribute`. */
async function find(attribute, id, area) {
  const picker = page.locator(".seatly");
  const seen = new Set();
  for (let y = area.top; y < area.bottom; y += area.step) {
    for (let x = area.left; x < area.right; x += area.step) {
      await page.mouse.move(x, y);
      // Picking happens on a frame; a tiny step keeps the clock where it is.
      await page.evaluate(() => window.__tick(0.01));
      const found = await picker.getAttribute(attribute);
      if (found === id) return { x: x + 2, y: y + 2 };
      seen.add(found);
    }
  }
  throw new Error(`${id} not found, saw ${[...seen].join(" ")}`);
}

const target = await find("data-hover-section", o.section, {
  left: width * 0.45,
  right: width * 0.7,
  top: height * 0.22,
  bottom: height * 0.45,
  step: 12,
});
await page.mouse.move(at.x, at.y);
await hold(o.short ? 0.4 : 0.8);
await move(target, 1);
await hold(o.short ? 0.6 : 0.7);
await click();
await hold(2.1);
const seat = await find("data-hover-seat", o.seat, {
  left: width * 0.4,
  right: width * 0.6,
  top: height * 0.18,
  bottom: height * 0.3,
  step: 5,
});
await page.mouse.move(at.x, at.y);
await move(seat, 0.8);
await hold(0.5);
await click();
await hold(2.4);
await move({ x: width * 0.42, y: height * 0.4 }, 0.5);
await page.mouse.down();
await move({ x: width * 0.72, y: height * 0.47 }, 1.4);
if (!o.short) {
  await hold(0.5);
  await move({ x: width * 0.2, y: height * 0.55 }, 1.9);
}
await hold(0.4);
await page.mouse.up();
if (o.short) {
  await hold(1.2);
} else {
  await move(await centerOf(page.locator(".seatly-back")), 0.8);
  await click();
  await hold(1.9);
  await move(await centerOf(page.locator(".seatly-back")), 0.3);
  await click();
  await hold(2.6);
}

ffmpeg.stdin.end();
await once(ffmpeg, "close");
await browser.close();
console.log(`${o.out}: ${index} frames, ${(index / Number(o.fps)).toFixed(1)} s`);
