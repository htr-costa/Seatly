import { expect, test } from "@playwright/test";

test("the stadium canvas renders without console or page errors", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  page.on("pageerror", (err) => errors.push(err.message));

  await page.goto("/dev/stadium?quality=low");
  await expect(page.locator("canvas")).toBeVisible();
  await expect(page.getByText("quality low")).toBeVisible();
  // Let a few frames render so late scene errors surface.
  await page.waitForTimeout(3000);

  expect(errors).toEqual([]);
});
