import type { BoardConfig, EventInfo } from "@seatly/venue-core";
import {
  CanvasTexture,
  ClampToEdgeWrapping,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  SRGBColorSpace,
  type Texture,
} from "three";

const FONT = '"Barlow Condensed", "Arial Narrow", "Roboto Condensed", Arial, sans-serif';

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

/** Messages in a loop, white on black; the ribbon shader colors them. `meters` is one loop. */
export function ribbonTexture(messages: readonly string[]): { texture: Texture; meters: number } {
  const height = 64;
  const width = 2048;
  const ctx = canvas(width, height);
  const text = messages.map((m) => `${m}     ·     `).join("");
  let natural = text.length * 17;
  if (ctx) {
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, width, height);
    ctx.font = `600 38px ${FONT}`;
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#fff";
    natural = ctx.measureText(text).width;
    ctx.save();
    ctx.scale(width / natural, 1);
    ctx.fillText(text, 0, height / 2 + 2);
    ctx.restore();
  }
  // The band is 1.2 m tall for 64 px; wider letters read better from across the pitch.
  return { texture: toTexture(ctx, true), meters: (natural / height) * 1.2 * 1.5 };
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
    ctx.font = `700 46px ${FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(b.text, (i + 0.5) * cell, height / 2 + 3, cell - 40);
  });
  return { texture: toTexture(ctx, true), meters: boards.length * 8 };
}

/** Hanging scoreboard before kick-off: the two short names. */
export function scoreboardTexture(event: EventInfo | undefined, venueName: string): Texture {
  const ctx = canvas(1024, 384);
  if (ctx) {
    ctx.fillStyle = "#080a10";
    ctx.fillRect(0, 0, 1024, 384);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    if (event) {
      ctx.fillStyle = "#fff3e4";
      ctx.font = `700 210px ${FONT}`;
      ctx.fillText(event.home.shortName, 235, 165);
      ctx.fillText(event.away.shortName, 789, 165);
      ctx.fillStyle = "#ffb75a";
      ctx.font = `600 120px ${FONT}`;
      ctx.fillText("0 – 0", 512, 170);
      ctx.fillStyle = event.home.color;
      ctx.fillRect(110, 285, 250, 10);
      ctx.fillStyle = event.away.color;
      ctx.fillRect(664, 285, 250, 10);
    } else {
      ctx.fillStyle = "#fff3e4";
      ctx.font = `700 190px ${FONT}`;
      ctx.fillText(venueName.toUpperCase(), 512, 170, 940);
    }
    ctx.fillStyle = "#a9b1c3";
    ctx.font = `600 50px ${FONT}`;
    ctx.fillText(event ? event.competition.toUpperCase() : "", 512, 335);
  }
  return toTexture(ctx, false);
}

/** Loads the sign font when the page provides it, so textures are not drawn with a fallback. */
export async function loadSignFont(): Promise<void> {
  if (typeof document === "undefined" || !document.fonts) return;
  await Promise.all(
    ["600 50px", "700 50px"].map((f) => document.fonts.load(`${f} "Barlow Condensed"`)),
  ).catch(() => undefined);
}
