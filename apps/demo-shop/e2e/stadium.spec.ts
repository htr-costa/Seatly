import { expect, test, type Page } from "@playwright/test";

/** Opens `url` and returns the console and page errors seen after a few frames. */
async function collectErrors(page: Page, url: string, label: string): Promise<string[]> {
  const errors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  page.on("pageerror", (err) => errors.push(err.message));

  await page.goto(url);
  await expect(page.locator("canvas")).toBeVisible();
  await expect(page.getByText(label)).toBeVisible();
  // Let a few frames render so late scene errors surface.
  await page.waitForTimeout(3000);
  return errors;
}

test("the low preset renders without console or page errors", async ({ page }) => {
  expect(await collectErrors(page, "/dev/stadium?quality=low", "quality low")).toEqual([]);
});

test("the default high preset (EffectComposer) renders without errors", async ({ page }) => {
  expect(await collectErrors(page, "/dev/stadium", "quality high")).toEqual([]);
});
