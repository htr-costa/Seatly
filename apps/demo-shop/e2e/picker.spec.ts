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
let lastPointer: [number, number] = [0, 0];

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
        lastPointer = pos;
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
  throw new Error(`seat sweep found no ${want} seat tooltip in the zoomed section`);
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
  await page.mouse.dblclick(...lastPointer);
  await expect(page.getByTestId("selection-count")).toHaveText("1", SLOW);
  await expect(page.getByTestId("viewed-seat")).not.toHaveText("none");
});

test("double click on an unavailable seat does nothing", async ({ page }) => {
  await enterSectionAndFindSeat(page, "unavailable");
  await expect(page.getByRole("tooltip")).toContainText("Unavailable");
  await page.mouse.dblclick(...lastPointer);
  await page.waitForTimeout(800);
  await expect(page.getByTestId("selection-count")).toHaveText("0");
  await expect(page.getByTestId("viewed-seat")).toHaveText("none");
});

test("clicking another section while zoomed switches; the background goes back", async ({
  page,
}) => {
  await openLow(page);
  await hoverSomeSection(page);
  await page.mouse.down();
  await page.mouse.up();
  const root = page.locator("[data-view='section']");
  await expect(root).toBeVisible(SLOW);
  const first = await root.getAttribute("data-section");
  await page.waitForTimeout(3500);
  const box = (await page.locator("canvas").boundingBox())!;
  let found = false;
  for (let fy = 0.02; fy <= 0.98 && !found; fy += 0.04) {
    for (let fx = 0.02; fx <= 0.98 && !found; fx += 0.04) {
      await page.mouse.move(box.x + box.width * fx, box.y + box.height * fy);
      await page.waitForTimeout(100);
      const hover = await root.getAttribute("data-hover-section");
      if (hover && hover !== first) {
        found = true;
        await page.mouse.down();
        await page.mouse.up();
        await expect(root).toHaveAttribute("data-section", hover, SLOW);
        await expect(page.getByRole("tooltip")).toBeHidden();
      }
    }
  }
  if (!found) throw new Error("no other section found under the pointer while zoomed");
  await page.waitForTimeout(3500);
  // The top-center canvas edge is sky: empty background goes back.
  await page.mouse.move(box.x + box.width * 0.5, box.y + 4, { steps: 3 });
  await page.waitForTimeout(500);
  await page.mouse.down();
  await page.mouse.up();
  await expect(page.locator("[data-view='overview']")).toBeVisible(SLOW);
});

/** Selects up to `n` distinct available seats by sweeping the zoomed section with single clicks. */
async function selectSeats(page: Page, n: number): Promise<void> {
  const box = (await page.locator("canvas").boundingBox())!;
  const tooltip = page.getByRole("tooltip");
  const count = page.getByTestId("selection-count");
  const seen = new Set<string>();
  for (let fy = 0.3; fy <= 0.85; fy += 0.04) {
    for (let fx = 0.25; fx <= 0.75; fx += 0.03) {
      if (Number(await count.textContent()) >= n) return;
      if (n > 8 && (await page.getByRole("status").textContent())) return;
      await page.mouse.move(box.x + box.width * fx, box.y + box.height * fy);
      await page.waitForTimeout(100);
      if (!(await tooltip.isVisible())) continue;
      const text = (await tooltip.textContent()) ?? "";
      if (text.includes("Unavailable") || seen.has(text)) continue;
      seen.add(text);
      await page.mouse.down();
      await page.mouse.up();
      await page.waitForTimeout(450);
    }
  }
}

test("summary shows count and total", async ({ page }) => {
  await enterSectionAndFindSeat(page, "available");
  await expect(page.getByRole("button", { name: "Continue" })).toBeDisabled();
  await expect(page.getByText("No seats selected")).toBeVisible();
  await selectSeats(page, 2);
  await expect(page.getByTestId("selection-count")).toHaveText("2", SLOW);
  await expect(page.getByText(/^2 seats · \$[\d,]+\.\d{2}$/)).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByTestId("continued-seats")).not.toHaveText("none");
});

test("ninth seat shows the limit notice", async ({ page }) => {
  test.setTimeout(300_000);
  await enterSectionAndFindSeat(page, "available");
  await selectSeats(page, 9);
  await expect(page.getByTestId("selection-count")).toHaveText("8", SLOW);
  await expect(page.getByRole("status")).toContainText("You can select up to 8 seats.", SLOW);
  await expect(page.getByRole("status")).toHaveText("", { timeout: 15_000 });
});

test("back button returns to the overview and keeps the selection", async ({ page }) => {
  await enterSectionAndFindSeat(page, "available");
  await selectSeats(page, 1);
  await expect(page.getByTestId("selection-count")).toHaveText("1", SLOW);
  await page.getByRole("button", { name: "All sections" }).click();
  await expect(page.locator("[data-view=overview]")).toBeVisible(SLOW);
  await expect(page.getByRole("button", { name: "All sections" })).toBeHidden();
  await expect(page.getByText(/^1 seat · /)).toBeVisible();
  await expect(page.getByTestId("selection-count")).toHaveText("1");
});

test("keyboard can zoom, select and go back", async ({ page }) => {
  test.setTimeout(180_000);
  await openLow(page);
  const root = page.getByRole("application");
  const live = page.locator("[aria-live='polite']");
  await page.keyboard.press("Tab");
  await expect(root).toBeFocused();

  await page.keyboard.press("ArrowRight");
  await expect(root).toHaveAttribute("data-hover-section", /.+/);
  await expect(live).toContainText("free");
  await expect(page.getByRole("tooltip")).toContainText("free");
  const firstText = await live.textContent();
  await page.keyboard.press("ArrowRight");
  await expect(live).not.toHaveText(firstText ?? "");

  await page.keyboard.press("Enter");
  await expect(page.locator("[data-view='section']")).toBeVisible(SLOW);
  await expect(live).toContainText(/^Row \d+, seat \d+/);
  const seatText = await live.textContent();
  await page.keyboard.press("ArrowRight");
  await expect(live).not.toHaveText(seatText ?? "");

  await page.keyboard.press("Space");
  await expect(page.getByTestId("selection-count")).toHaveText("1", SLOW);
  await expect(live).toContainText("selected");

  await page.keyboard.press("Escape");
  await expect(page.locator("[data-view='overview']")).toBeVisible(SLOW);
  await expect(page.getByTestId("selection-count")).toHaveText("1");
});

test("keyboard focus survives a resting mouse during the zoom animation", async ({ page }) => {
  test.setTimeout(180_000);
  await openLow(page);
  const box = (await page.locator("canvas").boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height * 0.6, { steps: 3 });
  const live = page.locator("[aria-live='polite']");
  await page.keyboard.press("Tab");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await expect(page.locator("[data-view='section']")).toBeVisible(SLOW);
  await expect(live).toContainText(/^Row \d+, seat \d+/);
  const text = (await live.textContent()) ?? "";
  // Let the zoom animation finish, re-checking that nothing replaces the focused seat.
  for (let i = 0; i < 8; i++) {
    await page.waitForTimeout(500);
    await expect(live).toHaveText(text);
    await expect(page.getByRole("tooltip")).toContainText(
      text.split(", ").slice(0, 2).join(" · ").replace("seat", "Seat"),
    );
  }
});

/** Rests the mouse on an available seat, then moves keyboard focus to a neighbor. */
async function restMouseThenKeyboard(page: Page): Promise<{ mouseText: string; keyText: string }> {
  await enterSectionAndFindSeat(page, "available");
  const tooltip = page.getByRole("tooltip");
  const mouseText = (await tooltip.textContent()) ?? "";
  await page.getByRole("application").focus();
  for (const key of ["ArrowRight", "ArrowLeft", "ArrowUp", "ArrowDown"]) {
    await page.keyboard.press(key);
    const text = (await tooltip.textContent()) ?? "";
    if (text !== mouseText) return { mouseText, keyText: text };
  }
  throw new Error("keyboard focus never left the seat under the mouse");
}

test("a click without moving acts on the seat under the mouse, not the keyboard one", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const { mouseText, keyText } = await restMouseThenKeyboard(page);
  await page.mouse.down();
  await page.mouse.up();
  await expect(page.getByTestId("selection-count")).toHaveText("1", SLOW);
  await expect(page.getByRole("tooltip")).toHaveText(mouseText);
  expect(mouseText).not.toBe(keyText);
});

test("moving the mouse after keyboard use hovers the seat under the cursor", async ({ page }) => {
  test.setTimeout(180_000);
  const { keyText } = await restMouseThenKeyboard(page);
  // A few px away: the cursor is still over the original seat, never over the keyboard one,
  // unless the neighbor lies that way, so try each direction.
  const tooltip = page.getByRole("tooltip");
  let moved = false;
  for (const [dx, dy] of [
    [-4, 0],
    [4, 0],
    [0, -4],
    [0, 4],
  ] as const) {
    await page.mouse.move(lastPointer[0] + dx, lastPointer[1] + dy);
    await page.waitForTimeout(1500);
    if ((await tooltip.count()) === 0 || (await tooltip.textContent()) !== keyText) {
      moved = true;
      break;
    }
  }
  expect(moved).toBe(true);
});

test.describe("without WebGL", () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (
        this: HTMLCanvasElement,
        kind: string,
        ...rest: unknown[]
      ) {
        if (/webgl/.test(kind)) return null;
        return (original as (...a: unknown[]) => unknown).call(this, kind, ...rest) as never;
      } as typeof HTMLCanvasElement.prototype.getContext;
    });
  });

  test("fallback list renders when WebGL is blocked", async ({ page }) => {
    await page.goto(LOW);
    await expect(page.getByText("3D view unavailable. Pick seats from the list.")).toBeVisible(
      SLOW,
    );
    await expect(page.locator("canvas")).toHaveCount(0);
    // Sections are listed with price and free counts.
    const sections = page.locator("[data-fallback='list'] li button");
    expect(await sections.count()).toBeGreaterThan(5);
    await expect(sections.first()).toContainText(/\$\d+\.\d{2} · (\d+ free|sold out)/);

    await sections.first().click();
    await expect(page.locator("[data-view='section']")).toBeVisible();
    const seats = page.locator("[data-fallback='list'] button[aria-pressed]:not([disabled])");
    await seats.nth(0).click();
    await expect(seats.nth(0)).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("selection-count")).toHaveText("1");
    await expect(page.getByText(/^1 seat · \$[\d,]+\.\d{2}$/)).toBeVisible();

    for (let i = 1; i < 9; i++) await seats.nth(i).click();
    await expect(page.getByTestId("selection-count")).toHaveText("8");
    await expect(page.getByRole("status")).toContainText("You can select up to 8 seats.");

    // Back keeps the selection; Continue reports it.
    await page.getByRole("button", { name: "All sections" }).first().click();
    await expect(page.locator("[data-view='overview']")).toBeVisible();
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByTestId("continued-seats")).not.toHaveText("none");
  });
});

test.describe("touch", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  test("tap enters a section, tap selects a seat and shows the card", async ({ page }) => {
    test.setTimeout(240_000);
    await openLow(page);
    const box = (await page.locator("canvas").boundingBox())!;
    const at = (fx: number, fy: number): [number, number] => [
      box.x + box.width * fx,
      box.y + box.height * fy,
    ];
    const sectionView = page.locator("[data-view='section']");
    const card = page.getByRole("group", { name: /Seat details/ });
    const count = page.getByTestId("selection-count");

    // Overview: a tap on a section zooms, without a tooltip.
    outer: for (const fy of [0.3, 0.38, 0.46, 0.55, 0.62, 0.7]) {
      for (const fx of [0.5, 0.35, 0.65, 0.2, 0.8]) {
        await page.touchscreen.tap(...at(fx, fy));
        await page.waitForTimeout(500);
        if (await sectionView.isVisible()) break outer;
      }
    }
    await expect(sectionView).toBeVisible(SLOW);
    await expect(page.getByRole("tooltip")).toHaveCount(0);
    await page.waitForTimeout(3500);

    // Zoomed: tap seats until one gets selected, then its card is shown.
    let picked: [number, number] | null = null;
    scan: for (let fy = 0.35; fy <= 0.8; fy += 0.025) {
      for (let fx = 0.2; fx <= 0.8; fx += 0.025) {
        if (!(await sectionView.isVisible())) throw new Error("tap left the section view");
        const pos = at(fx, fy);
        await page.touchscreen.tap(...pos);
        await page.waitForTimeout(250);
        if ((await count.textContent()) === "1") {
          picked = pos;
          break scan;
        }
      }
    }
    expect(picked).not.toBeNull();
    await expect(card).toBeVisible();
    await expect(card).toContainText(/Row \d+ · Seat \d+/);
    await expect(card).toContainText("Selected");
    await expect(card.getByRole("button", { name: "View from this seat" })).toBeVisible();
    await page.screenshot({
      path: process.env.SEATLY_SHOT_DIR
        ? `${process.env.SEATLY_SHOT_DIR}/touch-card.png`
        : undefined,
    });

    // The card's button views the seat through the shared logic.
    await card.getByRole("button", { name: "View from this seat" }).tap();
    await expect(page.getByTestId("viewed-seat")).not.toHaveText("none");

    // Tapping the selected seat removes it and hides the card.
    await page.touchscreen.tap(...picked!);
    await expect(count).toHaveText("0");
    await expect(card).toBeHidden();
  });
});
