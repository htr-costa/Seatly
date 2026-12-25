import type { BoardConfig, EventInfo } from "@seatly/venue-core";
import {
  CanvasTexture,
  ClampToEdgeWrapping,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  NoColorSpace,
  RepeatWrapping,
  SRGBColorSpace,
  type Texture,
} from "three";

const FONT = '"Krona One", "Arial Black", Arial, sans-serif';
const INK = "#16213f";
const ICE = "#d9f1f5";
const CORAL = "#ff5d45";
const SUN = "#ffb066";

function canvas(width: number, height: number): CanvasRenderingContext2D | null {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = width;
  c.height = height;
  return c.getContext("2d");
}

function toTexture(ctx: CanvasRenderingContext2D | null, repeat: boolean): Texture {
  // Without a DOM (unit tests) a 1x1 texture keeps the scene buildable.
  if (!ctx) return new DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  const t = new CanvasTexture(ctx.canvas);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = repeat ? RepeatWrapping : ClampToEdgeWrapping;
  t.minFilter = LinearMipmapLinearFilter;
  t.magFilter = LinearFilter;
  t.anisotropy = 8;
  return t;
}

/** The half sun of the house style, standing on `y`. */
function halfSun(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, Math.PI, 0);
  ctx.fill();
}

/**
 * Messages in a loop, each on its own block of color with a half sun in between. `meters` is the
 * length of one loop.
 */
export function ribbonTexture(messages: readonly string[]): { texture: Texture; meters: number } {
  const height = 64;
  const width = 4096;
  const pad = 46;
  const blocks = [
    { background: "#0d1530", color: ICE },
    { background: CORAL, color: INK },
    { background: "#0d1530", color: SUN },
    { background: ICE, color: INK },
  ];
  // The loop closes without two equal blocks side by side.
  const list = messages.length % 2 === 0 ? messages : [...messages, ...messages];
  const ctx = canvas(width, height);
  const font = `400 30px ${FONT}`;
  if (ctx) ctx.font = font;
  const widths = list.map((m) => (ctx ? ctx.measureText(m).width : m.length * 24) + 2 * pad + 60);
  const natural = widths.reduce((sum, w) => sum + w, 0);
  if (ctx) {
    ctx.scale(width / natural, 1);
    ctx.textBaseline = "middle";
    let x = 0;
    list.forEach((m, i) => {
      const block = blocks[i % blocks.length]!;
      ctx.fillStyle = block.background;
      ctx.fillRect(x, 0, widths[i]! + 1, height);
      halfSun(ctx, x + pad + 12, height * 0.68, 19, block.color);
      ctx.fillStyle = block.color;
      ctx.font = font;
      ctx.fillText(m, x + pad + 52, height / 2 + 2);
      x += widths[i]!;
    });
  }
  // The band is 1.2 m tall for 64 px.
  return { texture: toTexture(ctx, true), meters: (natural / height) * 1.2 };
}

/** Advertising boards side by side, each 8 m by 1 m. */
export function boardsTexture(boards: readonly BoardConfig[]): {
  texture: Texture;
  meters: number;
} {
  const cell = 512;
  const height = 64;
  const ctx = canvas(cell * boards.length, height);
  boards.forEach((b, i) => {
    if (!ctx) return;
    ctx.fillStyle = b.background;
    ctx.fillRect(i * cell, 0, cell, height);
    ctx.fillStyle = b.color;
    ctx.font = `400 34px ${FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(b.text, (i + 0.5) * cell, height / 2 + 1, cell - 40);
  });
  return { texture: toTexture(ctx, true), meters: boards.length * 8 };
}

/** Hanging scoreboard before kick-off: the two short names on either side of the rising sun. */
export function scoreboardTexture(event: EventInfo | undefined, venueName: string): Texture {
  const ctx = canvas(1024, 384);
  if (ctx) {
    ctx.fillStyle = "#0b1228";
    ctx.fillRect(0, 0, 1024, 384);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const horizon = 262;
    halfSun(ctx, 512, horizon, 118, SUN);
    ctx.fillStyle = CORAL;
    ctx.fillRect(0, horizon, 1024, 8);
    ctx.fillStyle = ICE;
    if (event) {
      ctx.font = `400 104px ${FONT}`;
      ctx.fillText(event.home.shortName, 196, 190, 330);
      ctx.fillText(event.away.shortName, 828, 190, 330);
      ctx.fillStyle = INK;
      ctx.font = `400 60px ${FONT}`;
      ctx.fillText("0-0", 512, 216);
      ctx.fillStyle = ICE;
      ctx.font = `400 34px ${FONT}`;
      ctx.fillText(event.competition, 512, 328, 960);
    } else {
      ctx.font = `400 60px ${FONT}`;
      ctx.fillText(venueName, 512, 328, 960);
    }
  }
  return toTexture(ctx, false);
}

/**
 * The name on the outer wall: the letters in red and their glow in green. `aspect` is width by
 * height of the picture, `fill` the share of its width the letters take.
 */
export function nameTexture(name: string): { texture: Texture; aspect: number; fill: number } {
  const [width, height, margin] = [2048, 384, 110];
  const ctx = canvas(width, height);
  if (ctx) {
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, width, height);
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    const room = width - 2 * margin;
    ctx.font = `400 200px ${FONT}`;
    const size = Math.min(210, (200 * room) / ctx.measureText(name).width);
    ctx.font = `400 ${size}px ${FONT}`;
    const base = height / 2 + size * 0.36;
    ctx.globalCompositeOperation = "lighter";
    ctx.fillStyle = "#00ff00";
    ctx.shadowColor = "#00ff00";
    for (const blur of [70, 34]) {
      ctx.shadowBlur = blur;
      ctx.fillText(name, width / 2, base);
    }
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#ff0000";
    ctx.fillText(name, width / 2, base);
  }
  const texture = toTexture(ctx, false);
  // Coverage, not a color.
  texture.colorSpace = NoColorSpace;
  return { texture, aspect: width / height, fill: (width - 2 * margin) / width };
}

/** The letters of the gates side by side, each on a ticket stub with bitten edges. */
export function gateTexture(labels: readonly string[]): Texture {
  const [w, h] = [160, 192];
  const ctx = canvas(w * labels.length, h);
  labels.forEach((label, i) => {
    if (!ctx) return;
    const x = i * w;
    ctx.fillStyle = ICE;
    ctx.beginPath();
    ctx.roundRect(x + 10, 6, w - 20, h - 12, 14);
    ctx.fill();
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = INK;
    ctx.font = `400 24px ${FONT}`;
    ctx.fillText("Gate", x + w / 2, 40);
    ctx.font = `400 104px ${FONT}`;
    ctx.fillText(label, x + w / 2, 160, w - 44);
    ctx.globalCompositeOperation = "destination-out";
    for (const side of [10, w - 10]) {
      ctx.beginPath();
      ctx.arc(x + side, 56, 11, 0, 2 * Math.PI);
      ctx.fill();
    }
    ctx.globalCompositeOperation = "source-over";
  });
  return toTexture(ctx, false);
}

/** Loads the sign font when the page provides it, so textures are not drawn with a fallback. */
export async function loadSignFont(): Promise<void> {
  if (typeof document === "undefined" || !document.fonts) return;
  await document.fonts.load('400 50px "Krona One"').catch(() => undefined);
}
