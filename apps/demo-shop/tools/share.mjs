// Draws the picture of a shared link and the icon for home screens from `icon.svg` and a
// screenshot in `docs/images`: node apps/demo-shop/tools/share.mjs
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const at = (path) => fileURLToPath(new URL(path, import.meta.url));
const require = createRequire(import.meta.url);
const data = (path, type) => `data:${type};base64,${readFileSync(path).toString("base64")}`;
const font = (name) => data(require.resolve(name), "font/woff2");

const icon = readFileSync(at("../src/app/icon.svg"), "utf8");
// Without the tile: the mark alone.
const mark = icon.replace(/<rect[^>]*>/, "").replace("0 0 64 64", "8 7 48 50");
const shot = data(at("../../../docs/images/section-hover.jpg"), "image/jpeg");

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.setContent(`<style>
  @font-face { font-family: Krona; src: url(${font("@fontsource/krona-one/files/krona-one-latin-400-normal.woff2")}); }
  @font-face { font-family: Familjen; font-weight: 400 700; src: url(${font("@fontsource-variable/familjen-grotesk/files/familjen-grotesk-latin-wght-normal.woff2")}); }
  body { margin: 0; height: 630px; overflow: hidden; background: #0B1228; color: #D9F1F5; }
  .shot { position: absolute; right: -210px; top: 0; height: 630px; }
  .shade { position: absolute; inset: 0; background: linear-gradient(90deg, #0B1228 32%, #0B1228C0 40%, #0B122800 52%); }
  .text { position: absolute; left: 72px; top: 0; height: 630px; width: 520px; display: flex; flex-direction: column; justify-content: center; }
  .text svg { width: 128px; height: 133px; }
  h1 { margin: 26px 0 14px; font: 400 76px/84px Krona; letter-spacing: -0.03em; }
  p { margin: 0; font: 500 33px/42px Familjen; }
</style>
<img class="shot" src="${shot}"><div class="shade"></div>
<div class="text">${mark}<h1>Seatly</h1><p>See the view before<br>you pick the seat</p></div>`);
await page.evaluate(() => document.fonts.ready);
await page.screenshot({
  path: at("../src/app/opengraph-image.jpg"),
  type: "jpeg",
  quality: 84,
});

// The system rounds the corners of this one.
await page.setViewportSize({ width: 180, height: 180 });
await page.setContent(
  `<style>body { margin: 0 } svg { display: block; width: 180px }</style>${icon.replace(' rx="14"', "")}`,
);
await page.screenshot({ path: at("../src/app/apple-icon.png") });
await browser.close();
