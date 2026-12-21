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

const LOW = "/dev/stadium?quality=low";
const SLOW = { timeout: 60_000 };

async function openLow(page: Page): Promise<void> {
  await page.goto(LOW);
  await expect(page.locator("[data-view='overview']")).toBeVisible();
  await page.waitForTimeout(4000);
}

test("clicking a section zooms in and Escape returns", async ({ page }) => {
  await openLow(page);
  await hoverSomeSection(page);
  await expect(page.getByRole("tooltip")).toBeVisible(SLOW);
  await page.mouse.down();
  await page.mouse.up();
  await expect(page.locator("[data-view='section']")).toBeVisible(SLOW);
  await page.waitForTimeout(3000);
  await page.keyboard.press("Escape");
  await expect(page.locator("[data-view='overview']")).toBeVisible(SLOW);
});

test("dragging the camera does not enter a section", async ({ page }) => {
  await openLow(page);
  await hoverSomeSection(page);
  await expect(page.getByRole("tooltip")).toBeVisible(SLOW);
  await page.mouse.down();
  await page.mouse.move(0, 0, { steps: 1 });
  await page.mouse.move(60, 40, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(2000);
  await expect(page.locator("[data-view='overview']")).toBeVisible();
});

test("clicking empty background in the overview does nothing", async ({ page }) => {
  await openLow(page);
  const box = (await page.locator("canvas").boundingBox())!;
  // The sky corner of the canvas is known to be empty (no stadium geometry there).
  await page.mouse.move(box.x + box.width * 0.5, box.y + 12, { steps: 3 });
  await expect(page.getByRole("tooltip")).toBeHidden();
  await page.mouse.down();
  await page.mouse.up();
  await expect(page.locator("[data-view='overview']")).toBeVisible();
  await page.waitForTimeout(1000);
  await expect(page.locator("[data-view='overview']")).toBeVisible();
});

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

/** Last pointer position, tracked by the sweep helper. */
const lastPointer = new WeakMap<Page, [number, number]>();
async function pointerPosition(page: Page): Promise<[number, number]> {
  return lastPointer.get(page)!;
}

/** Enters a section, keeps the pointer still, then wiggles it until a seat tooltip shows. */
async function enterSectionAndFindSeat(
  page: Page,
  want: "any" | "available" | "unavailable",
): Promise<void> {
  await openLow(page);
  await hoverSomeSection(page);
  await expect(page.getByRole("tooltip")).toContainText("free", SLOW);
  await page.mouse.down();
  await page.mouse.up();
  await expect(page.locator("[data-view='section']")).toBeVisible(SLOW);
  await page.waitForTimeout(3500);
  // Stale section data must not show while zoomed (the pointer has not moved yet).
  await expect(page.getByRole("tooltip")).toBeHidden();
  const box = (await page.locator("canvas").boundingBox())!;
  const tooltip = page.getByRole("tooltip");
  for (let attempt = 0; attempt < 6; attempt++) {
    for (let fy = 0.3; fy <= 0.8; fy += 0.05) {
      for (let fx = 0.3; fx <= 0.7; fx += 0.04) {
        const pos: [number, number] = [box.x + box.width * fx, box.y + box.height * fy];
        await page.mouse.move(...pos);
        lastPointer.set(page, pos);
        await page.waitForTimeout(120);
        if (!(await tooltip.isVisible())) continue;
        const text = (await tooltip.textContent()) ?? "";
        expect(text).not.toContain("free");
        if (want === "any") return;
        if (want === "unavailable" ? text.includes("Unavailable") : !text.includes("Unavailable"))
          return;
      }
    }
  }
}

test("hovering a seat shows row, seat and price", async ({ page }) => {
  await enterSectionAndFindSeat(page, "any");
  await expect(page.getByRole("tooltip")).toHaveText(/^Row \d+ · Seat \d+ · \$\d+\.\d{2}/);
});

test("single click selects and second click removes", async ({ page }) => {
  await enterSectionAndFindSeat(page, "available");
  await expect(page.getByRole("tooltip")).toHaveText(/Row \d+/);
  await page.mouse.down();
  await page.mouse.up();
  await expect(page.getByTestId("selection-count")).toHaveText("1", SLOW);
  await page.waitForTimeout(600);
  await page.mouse.down();
  await page.mouse.up();
  await expect(page.getByTestId("selection-count")).toHaveText("0", SLOW);
});

test("double click selects and fires view", async ({ page }) => {
  await enterSectionAndFindSeat(page, "available");
  await page.mouse.dblclick(...(await pointerPosition(page)));
  await expect(page.getByTestId("selection-count")).toHaveText("1", SLOW);
  await expect(page.getByTestId("viewed-seat")).not.toHaveText("none");
});

test("double click on an unavailable seat does nothing", async ({ page }) => {
  await enterSectionAndFindSeat(page, "unavailable");
  await expect(page.getByRole("tooltip")).toContainText("Unavailable");
  await page.mouse.dblclick(...(await pointerPosition(page)));
  await page.waitForTimeout(800);
  await expect(page.getByTestId("selection-count")).toHaveText("0");
  await expect(page.getByTestId("viewed-seat")).toHaveText("none");
});
