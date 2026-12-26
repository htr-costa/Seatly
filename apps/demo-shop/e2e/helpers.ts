import { expect, type Page } from "@playwright/test";
import { auroraPark, createAvailabilitySnapshot, generateVenue } from "@seatly/venue-core";
import { projectToScreen } from "../../../packages/seat-picker/src/camera/pose";

/** The same venue and availability the page builds. */
export const venue = generateVenue(auroraPark);
export const availability = createAvailabilitySnapshot(venue, 1);

export const picker = (page: Page) => page.locator(".seatly");
export const count = (page: Page) => page.getByTestId("selection-count");

export async function settled(page: Page): Promise<void> {
  await expect(picker(page)).toHaveAttribute("data-settled", "true", { timeout: 20_000 });
}

export async function open(page: Page, url = "/dev/stadium?quality=low&debug=1"): Promise<void> {
  await page.goto(url);
  await expect(picker(page)).toHaveAttribute("data-ready", "true", { timeout: 60_000 });
  // The opening screen leaves and the ticket comes up; nothing is in its place before that.
  await expect(page.locator(".seatly-opening")).toHaveCount(0);
  await page.waitForFunction(() =>
    [...document.querySelectorAll(".seatly-top, .seatly-bottom")].every(
      (el) => el.getAnimations().length === 0,
    ),
  );
  await settled(page);
}

/** Collects console and page errors from now on. */
export function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("console", (m) => {
    // The favicon is not part of the demo.
    if (m.type() === "error" && !m.location().url.endsWith("favicon.ico")) errors.push(m.text());
  });
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}

/** Goes straight to a section through the debug handle and waits for the camera. */
export async function openSection(page: Page, id: string): Promise<void> {
  await page.evaluate((s) => window.__seatly!.showSection(s), id);
  await expect(picker(page)).toHaveAttribute("data-section", id);
  await settled(page);
}

type Point = { x: number; y: number };

async function project(page: Page, at: [number, number, number]): Promise<Point> {
  const pose = await page.evaluate(() => window.__seatly!.getPose());
  const box = (await page.locator(".seatly canvas").boundingBox())!;
  const p = projectToScreen(pose!, at, box.width, box.height);
  if (!p) throw new Error("the point is behind the camera");
  return { x: box.x + p.x, y: box.y + p.y };
}

/** Where the middle of a seat's backrest is on the page. */
export function seatPoint(page: Page, id: string): Promise<Point> {
  const i = venue.seatIndexById.get(id)!;
  const { positions: p, yaw } = venue.seats;
  return project(page, [
    p[3 * i]! - Math.sin(yaw[i]!) * 0.24,
    p[3 * i + 1]! + 0.66,
    p[3 * i + 2]! - Math.cos(yaw[i]!) * 0.24,
  ]);
}

/** Where a seat a third of the way up a section is on the page: clear of its entrance. */
export function sectionPoint(page: Page, id: string): Promise<Point> {
  const s = venue.sections.find((x) => x.id === id)!;
  const row = s.rows[Math.floor(s.rows.length / 4)]!;
  return seatPoint(page, venue.seatIds[row.seatStart + Math.floor(row.seatCount / 2)]!);
}

/** The first `n` seats of a section with this availability, from the middle rows on. */
export function seatsOf(sectionId: string, free: boolean, n: number): string[] {
  const s = venue.sections.find((x) => x.id === sectionId)!;
  const out: string[] = [];
  for (const row of s.rows.slice(Math.floor(s.rows.length / 2))) {
    for (let i = row.seatStart + 1; i < row.seatStart + row.seatCount - 1; i++) {
      if ((availability[i] !== 0) === free) out.push(venue.seatIds[i]!);
      if (out.length === n) return out;
    }
  }
  return out;
}
