import { expect, test, type Page } from "@playwright/test";

/** Sweeps the pointer across the stadium until a section tooltip shows up. */
async function hoverSomeSection(page: Page): Promise<void> {
  const box = (await page.locator("canvas").boundingBox())!;
  const tooltip = page.getByRole("tooltip");
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  for (let attempt = 0; attempt < 12; attempt++) {
    for (const [fx, fy] of [
      [0, 0.28],
      [0, 0.38],
      [0.2, 0.3],
      [-0.2, 0.3],
      [0, -0.2],
    ] as const) {
      await page.mouse.move(cx + fx * box.width, cy + fy * box.height, { steps: 4 });
      await page.waitForTimeout(600);
      if (await tooltip.isVisible()) return;
    }
  }
}

for (const [label, url] of [
  ["low", "/dev/stadium?quality=low"],
  ["high", "/dev/stadium"],
] as const) {
  test(`hovering a section shows its tooltip (${label})`, async ({ page }) => {
    await page.goto(url);
    await expect(page.locator("canvas")).toBeVisible();
    await expect(page.locator("[data-view='overview']")).toBeVisible();
    await page.waitForTimeout(4000);

    await hoverSomeSection(page);
    await expect(page.getByRole("tooltip")).toContainText("free", { timeout: 30_000 });

    // A real leave: the canvas fills the viewport, so moving inside it never leaves.
    await page.locator("canvas").dispatchEvent("pointerleave");
    await expect(page.getByRole("tooltip")).toBeHidden({ timeout: 30_000 });
  });
}
