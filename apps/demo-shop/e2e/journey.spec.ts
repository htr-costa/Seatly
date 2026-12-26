import { expect, test } from "@playwright/test";
import {
  count,
  open,
  openSection,
  picker,
  seatPoint,
  seatsOf,
  sectionPoint,
  settled,
  venue,
  watchErrors,
} from "./helpers";

test("the home page tells the whole story with a mouse", async ({ page }) => {
  const errors = watchErrors(page);
  await open(page, "/?debug=1");
  await expect(page.getByText("Aurora Park", { exact: true })).toBeVisible();
  await expect(page.getByText("Port Halden")).toBeVisible();

  // Overview: hovering lights a section and floats its tag.
  const at = await sectionPoint(page, "311");
  await page.mouse.move(at.x, at.y, { steps: 5 });
  await expect(picker(page)).toHaveAttribute("data-hover-section", "311");
  await expect(page.getByRole("tooltip")).toContainText("311");
  await expect(page.getByRole("tooltip")).toContainText(/\d+ free from \$60/);
  await page.mouse.click(at.x, at.y);
  await expect(picker(page)).toHaveAttribute("data-view", "section");
  await settled(page);
  await expect(page.getByRole("heading", { name: "Meridian Stand, Upper Tier" })).toBeVisible();

  // Section: clicking a free seat selects it and flies there.
  const [seat] = seatsOf("311", true, 1);
  const s = await seatPoint(page, seat!);
  await page.mouse.move(s.x, s.y);
  await expect(page.getByRole("tooltip")).toContainText("$60");
  await page.mouse.click(s.x, s.y);
  await expect(picker(page)).toHaveAttribute("data-seat", seat!);
  await settled(page);
  const [, row, number] = /R(\d+)-S(\d+)/.exec(seat!)!;
  // The ticket is filled in.
  await expect(page.getByRole("definition")).toHaveText(["311", row!, number!]);

  // Dragging looks around.
  const before = await page.evaluate(() => window.__seatly!.getPose()!.yaw);
  await page.mouse.move(700, 300);
  await page.mouse.down();
  await page.mouse.move(400, 300, { steps: 6 });
  await page.mouse.up();
  await settled(page);
  const after = await page.evaluate(() => window.__seatly!.getPose()!.yaw);
  expect(Math.abs(after - before)).toBeGreaterThan(0.2);
  await expect(picker(page)).toHaveAttribute("data-seat", seat!);

  // Buying hands the seat to the shop, which confirms it.
  await page.getByRole("button", { name: /Buy this seat/ }).click();
  const dialog = page.getByRole("dialog", { name: "Your seat" });
  await expect(dialog).toContainText(`Section 311, row ${row}, seat ${number}`);
  await expect(dialog).toContainText("nothing was reserved or charged");
  await dialog.getByRole("button", { name: "Back to the stadium" }).click();
  await expect(dialog).toBeHidden();

  // And all the way back, with the seat still selected.
  await page.getByRole("button", { name: "Section 311", exact: true }).click();
  await expect(picker(page)).toHaveAttribute("data-view", "section");
  await settled(page);
  await page.getByRole("button", { name: "All sections" }).click();
  await expect(picker(page)).toHaveAttribute("data-view", "overview");
  await settled(page);
  await expect(page.getByRole("button", { name: "Buy 1 seat" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Remove section 311/ })).toBeVisible();
  expect(errors).toEqual([]);
});

test("the clicked seat is the seat you sit in, all around the stadium", async ({ page }) => {
  await open(page);
  // Flights are not what this test looks at: play them four times faster.
  await page.evaluate(() => window.__seatly!.setTimeScale(4));
  for (const id of ["104", "118", "A2", "205", "304", "318", "329", "340"]) {
    const free = seatsOf(id, true, 40);
    const seat = free[free.length - 1]!;
    await openSection(page, id);
    const at = await seatPoint(page, seat);
    await page.mouse.click(at.x, at.y);
    await expect(picker(page), id).toHaveAttribute("data-seat", seat);
    await expect(page.getByTestId("viewed-seat")).toHaveText(seat);
    await settled(page);
    // The eyes are over that very seat.
    const i = venue.seatIndexById.get(seat)!;
    const [x, y, z] = await page.evaluate(() => window.__seatly!.getPose()!.position);
    const p = venue.seats.positions;
    expect(Math.hypot(x - p[3 * i]!, z - p[3 * i + 2]!)).toBeLessThan(0.1);
    expect(y - p[3 * i + 1]!).toBeCloseTo(1.2, 1);
    await page.keyboard.press("Escape");
    await settled(page);
    await page.mouse.move(at.x, at.y);
    await page.mouse.click(at.x, at.y);
    await expect(count(page)).toHaveText("0");
  }
});

test("clicks that are not on a free seat are harmless", async ({ page }) => {
  await open(page);
  await openSection(page, "311");
  const [taken] = seatsOf("311", false, 1);
  const at = await seatPoint(page, taken!);
  await page.mouse.move(at.x, at.y);
  await expect(page.getByRole("tooltip")).toContainText("Taken");
  await page.mouse.dblclick(at.x, at.y);
  await expect(picker(page)).toHaveAttribute("data-view", "section");
  await expect(count(page)).toHaveText("0");

  // Another section in sight opens; the roof, which is background here, goes back.
  const other = await sectionPoint(page, "312");
  await page.mouse.click(other.x, other.y);
  await expect(picker(page)).toHaveAttribute("data-section", "312");
  await settled(page);
  await page.mouse.click(640, 120);
  await expect(picker(page)).toHaveAttribute("data-view", "overview");
});

test("shift adds seats up to the limit, a click on a selected one removes it", async ({ page }) => {
  await open(page);
  await openSection(page, "311");
  const seats = seatsOf("311", true, 9);
  await page.keyboard.down("Shift");
  for (const [n, id] of seats.slice(0, 8).entries()) {
    const at = await seatPoint(page, id);
    await page.mouse.click(at.x, at.y);
    await expect(count(page)).toHaveText(String(n + 1));
  }
  const ninth = await seatPoint(page, seats[8]!);
  await page.mouse.click(ninth.x, ninth.y);
  await page.keyboard.up("Shift");
  await expect(count(page)).toHaveText("8");
  await expect(picker(page).getByRole("status")).toContainText("You can select up to 8 seats.");
  await expect(picker(page)).toHaveAttribute("data-view", "section");

  const first = await seatPoint(page, seats[0]!);
  await page.mouse.click(first.x, first.y);
  await expect(count(page)).toHaveText("7");
  await expect(page.getByRole("button", { name: /Buy 7 seats \$420/ })).toBeVisible();
  // The chips remove seats too.
  await page
    .getByRole("button", { name: /^Remove section/ })
    .first()
    .click();
  await expect(count(page)).toHaveText("6");
  await page.getByRole("button", { name: /Buy 6 seats/ }).click();
  await expect(page.getByTestId("continued-seats")).toHaveText(seats.slice(2, 8).join(","));
  await expect(picker(page).getByRole("status")).toHaveText("", { timeout: 10_000 });
});

test("dragging and zooming never enter a section", async ({ page }) => {
  await open(page);
  const at = await sectionPoint(page, "311");
  const pose = () => page.evaluate(() => window.__seatly!.getPose()!);
  const start = await pose();
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  await page.mouse.move(at.x + 120, at.y + 30, { steps: 8 });
  await page.mouse.up();
  await page.mouse.wheel(0, -300);
  await settled(page);
  await expect(picker(page)).toHaveAttribute("data-view", "overview");
  const end = await pose();
  expect(Math.abs(end.yaw - start.yaw)).toBeGreaterThan(0.05);
  expect(end.focus).toBeLessThan(start.focus);
});
