import { expect, test } from "@playwright/test";
import { picker, watchErrors } from "./helpers";

const opening = ".seatly-opening";

test.describe("before any script runs", () => {
  test.use({ javaScriptEnabled: false });
  test("the page already shows the opening screen", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator(opening)).toBeVisible();
    await expect(page.locator(opening)).toContainText("Seatly");
  });
});

test("the ticket waits for the stadium, then the opening screen leaves", async ({ page }) => {
  const errors = watchErrors(page);
  // Notes whether the ticket could ever be seen while the scene was not ready.
  await page.addInitScript(() => {
    const w = window as unknown as { early: boolean; openings: number };
    w.early = false;
    w.openings = 0;
    const look = () => {
      const root = document.querySelector(".seatly");
      const ticket = document.querySelector(".seatly-bottom");
      if (root?.getAttribute("data-ready") === "false" && ticket) {
        if (getComputedStyle(ticket).visibility !== "hidden") w.early = true;
      }
      w.openings = Math.max(w.openings, document.querySelectorAll(".seatly-opening").length);
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
  await page.goto("/");
  await expect(page.locator(opening)).toBeVisible();
  await expect(picker(page)).toHaveAttribute("data-ready", "true", { timeout: 60_000 });
  await expect(page.locator(opening)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Section list" })).toBeVisible();
  await expect(page.locator(".seatly-ticket")).toBeVisible();
  const seen = await page.evaluate(() => {
    const w = window as unknown as { early: boolean; openings: number };
    return { early: w.early, openings: w.openings };
  });
  expect(seen).toEqual({ early: false, openings: 1 });
  expect(errors).toEqual([]);
});

test("a shared link has a picture, and the tab has an icon", async ({ page, request }) => {
  await page.goto("/");
  const image = await page.locator("meta[property='og:image']").getAttribute("content");
  const icon = await page.locator("link[rel='icon']").first().getAttribute("href");
  await expect(page.locator("meta[name='twitter:card']")).toHaveAttribute(
    "content",
    "summary_large_image",
  );
  // The address of the picture is the public one; its path is served by any copy of the shop.
  const { pathname, search } = new URL(image!);
  const picture = await request.get(pathname + search);
  expect(picture.headers()["content-type"]).toBe("image/jpeg");
  // Chat apps skip large pictures.
  expect((await picture.body()).length).toBeLessThan(300_000);
  expect((await request.get(icon!)).ok()).toBe(true);
});
