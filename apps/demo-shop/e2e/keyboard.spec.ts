import { expect, test } from "@playwright/test";
import { count, open, picker, settled } from "./helpers";

test("the whole journey works from the keyboard", async ({ page }) => {
  await open(page);
  const live = page.locator("[aria-live='polite']");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("application")).toBeFocused();

  // Around the ring, then up to the next one.
  await page.keyboard.press("ArrowRight");
  await expect(picker(page)).toHaveAttribute("data-hover-section", /^1|^A/);
  const first = await picker(page).getAttribute("data-hover-section");
  await page.keyboard.press("ArrowRight");
  await expect(picker(page)).not.toHaveAttribute("data-hover-section", first!);
  await page.keyboard.press("ArrowUp");
  await expect(picker(page)).toHaveAttribute("data-hover-section", /^2/);
  await page.keyboard.press("ArrowUp");
  await expect(picker(page)).toHaveAttribute("data-hover-section", /^3/);
  await expect(live).toContainText("free");
  await expect(page.getByRole("tooltip")).toContainText("free");

  await page.keyboard.press("Enter");
  await expect(picker(page)).toHaveAttribute("data-view", "section");
  await expect(live).toContainText(/^Row \d+, seat \d+/);
  await settled(page);
  const seat = await picker(page).getAttribute("data-hover-seat");
  await page.keyboard.press("ArrowRight");
  await expect(picker(page)).not.toHaveAttribute("data-hover-seat", seat!);

  await page.keyboard.press("Space");
  await expect(count(page)).toHaveText("1");
  await expect(live).toContainText("selected");
  const chosen = await picker(page).getAttribute("data-hover-seat");

  await page.keyboard.press("Enter");
  await expect(picker(page)).toHaveAttribute("data-seat", chosen!);
  await settled(page);
  const yaw = () => page.evaluate(() => window.__seatly!.getPose()!.yaw);
  const before = await yaw();
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await settled(page);
  // Yaw may come back a full turn away.
  expect(Math.sin((await yaw()) - before)).toBeGreaterThan(0.2);

  // One step out at a time, and the seat stays selected and in focus.
  await page.keyboard.press("Escape");
  await expect(picker(page)).toHaveAttribute("data-view", "section");
  await expect(picker(page)).toHaveAttribute("data-hover-seat", chosen!);
  await settled(page);
  await page.keyboard.press("Escape");
  await expect(picker(page)).toHaveAttribute("data-view", "overview");
  await expect(count(page)).toHaveText("1");
});

test("a button that disappears hands the focus back to the picker", async ({ page }) => {
  await open(page);
  await page.evaluate(() => window.__seatly!.showSection("311"));
  await settled(page);
  await page.getByRole("button", { name: "All sections" }).focus();
  await page.keyboard.press("Enter");
  await expect(picker(page)).toHaveAttribute("data-view", "overview");
  await expect(page.getByRole("application")).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(picker(page)).toHaveAttribute("data-hover-section", /.+/);
});

test("keyboard focus survives a resting mouse, and a real move takes over", async ({ page }) => {
  await open(page);
  await page.mouse.move(640, 430, { steps: 3 });
  await page.keyboard.press("Tab");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await expect(picker(page)).toHaveAttribute("data-view", "section");
  const seat = await picker(page).getAttribute("data-hover-seat");
  await settled(page);
  await page.waitForTimeout(500);
  await expect(picker(page)).toHaveAttribute("data-hover-seat", seat!);
  await page.mouse.move(500, 330, { steps: 4 });
  await expect(picker(page)).not.toHaveAttribute("data-hover-seat", seat!);
});

test("the section list opens a section without aiming", async ({ page }) => {
  await open(page);
  const opener = page.getByRole("button", { name: "Section list" });
  await opener.focus();
  await page.keyboard.press("Enter");
  const list = page.getByRole("dialog", { name: "Section list" });
  await expect(list).toBeVisible();
  // Focus moves in and lights the section in the scene.
  await expect(list.locator(".seatly-item").first()).toBeFocused();
  await expect(picker(page)).toHaveAttribute("data-hover-section", /.+/);
  await page.keyboard.press("ArrowDown");
  await expect(list.locator(".seatly-item").nth(1)).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(list).toBeHidden();
  await expect(picker(page)).toHaveAttribute("data-view", "overview");

  await page.getByRole("button", { name: "Section list" }).click();
  await list.getByRole("button", { name: /^311/ }).click();
  await expect(list).toBeHidden();
  await expect(picker(page)).toHaveAttribute("data-section", "311");
});
