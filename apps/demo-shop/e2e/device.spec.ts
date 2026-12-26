import { expect, test, type Page } from "@playwright/test";
import {
  count,
  open,
  openSection,
  picker,
  seatPoint,
  seatsOf,
  sectionPoint,
  settled,
  watchErrors,
} from "./helpers";

for (const quality of ["low", "medium", "high", "auto"]) {
  test(`the ${quality} preset draws every view without errors`, async ({ page }) => {
    const errors = watchErrors(page);
    await open(page, `/dev/stadium?quality=${quality}&debug=1`);
    await openSection(page, "311");
    await page.evaluate(() => window.__seatly!.showSeat("311-R25-S8"));
    await expect(picker(page)).toHaveAttribute("data-view", "seat");
    await settled(page);
    await page.evaluate(() => window.__seatly!.showOverview());
    await settled(page);
    expect(errors).toEqual([]);
  });
}

/**
 * Logs when the page asks for a shader program and when it has to wait for one. The returned
 * function tells how many were asked for since its last call, and how many of them late: after
 * the first wait. Each of those blocks the page on its own.
 */
async function watchShaders(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { shaders: string[] };
    w.shaders = [];
    const proto = WebGL2RenderingContext.prototype;
    const { linkProgram, getProgramParameter } = proto;
    proto.linkProgram = function (program) {
      w.shaders.push("ask");
      linkProgram.call(this, program);
    };
    proto.getProgramParameter = function (program, name) {
      if (name === this.ACTIVE_UNIFORMS) w.shaders.push("wait");
      return getProgramParameter.call(this, program, name) as unknown;
    };
  });
  return async () => {
    const log = () => page.evaluate(() => (window as unknown as { shaders: string[] }).shaders);
    await expect.poll(async () => (await log()).includes("wait")).toBe(true);
    const all = await log();
    await page.evaluate(() => ((window as unknown as { shaders: string[] }).shaders = []));
    const count = (part: string[]) => part.filter((x) => x === "ask").length;
    return { asked: count(all), late: count(all.slice(all.indexOf("wait"))) };
  };
}

test("the scene asks for all its shaders before it waits for one", async ({ page }) => {
  const shaders = await watchShaders(page);
  await open(page, "/dev/stadium?quality=medium&debug=1");
  const first = await shaders();
  expect(first.asked).toBeGreaterThan(20);
  // Only the passes of the composer, which are few and tiny.
  expect(first.late).toBeLessThanOrEqual(6);

  // A device that turns out too slow gets the direct pass, whose shaders are all different.
  await page.evaluate(() => window.history.replaceState(null, "", "?quality=low&debug=1"));
  await expect(picker(page)).toHaveAttribute("data-quality", "low");
  const second = await shaders();
  expect(second.asked).toBeGreaterThan(20);
  expect(second.late).toBe(0);
  await openSection(page, "311");
});

/** Counts drawn frames from now on. */
async function countFrames(page: Page): Promise<() => Promise<number>> {
  await page.addInitScript(() => {
    const w = window as unknown as { drawn: Set<unknown> };
    w.drawn = new Set();
    const proto = WebGL2RenderingContext.prototype;
    for (const name of ["drawElements", "drawElementsInstanced", "drawArrays"] as const) {
      const original = proto[name] as (...a: unknown[]) => void;
      (proto as unknown as Record<string, unknown>)[name] = function (...a: unknown[]) {
        // The same time for everything that is drawn in one frame.
        w.drawn.add(document.timeline.currentTime);
        return original.apply(this, a);
      };
    }
  });
  return () => page.evaluate(() => (window as unknown as { drawn: Set<unknown> }).drawn.size);
}

test("an idle scene stops drawing, the city and the ribbon text included", async ({ page }) => {
  const frames = await countFrames(page);
  /** Something runs for a while after the last input, then eases to a stop. */
  const comesToRest = async () => {
    const moving = await frames();
    await page.waitForTimeout(500);
    expect(await frames()).toBeGreaterThan(moving + 5);
    await page.evaluate(() => window.__seatly!.setTimeScale(8));
    await page.waitForTimeout(3500);
    const rested = await frames();
    await page.waitForTimeout(1000);
    expect(await frames()).toBe(rested);
    await page.evaluate(() => window.__seatly!.setTimeScale(1));
  };
  await open(page);
  await comesToRest();
  await openSection(page, "311");
  await comesToRest();
});

test("the city stands still for people who prefer less motion", async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: "reduce" });
  const frames = await countFrames(page);
  await open(page);
  await page.waitForTimeout(600);
  const drawn = await frames();
  expect(drawn).toBeGreaterThan(0);
  await page.waitForTimeout(1000);
  expect(await frames()).toBe(drawn);
  await page.close();
});

test("a fast display does not make the city draw more often", async ({
  playwright,
  baseURL,
}, info) => {
  const { channel, launchOptions } = info.project.use;
  // As fast as the GPU can: hundreds of frames per second.
  const uncapped = ["--disable-frame-rate-limit", "--disable-gpu-vsync"];
  const args = [...(launchOptions?.args ?? []), ...uncapped];
  const browser = await playwright.chromium.launch({ channel, args });
  const page = await browser.newPage({ baseURL });
  const frames = await countFrames(page);
  await open(page);
  await page.waitForTimeout(300);
  const start = await frames();
  await page.waitForTimeout(1000);
  const drawn = (await frames()) - start;
  expect(drawn).toBeGreaterThan(10);
  expect(drawn).toBeLessThan(120);
  await browser.close();
});

test.describe("reduced motion", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });

  test("cuts between views instead of flying", async ({ page }) => {
    await open(page);
    const at = await sectionPoint(page, "311");
    await page.mouse.click(at.x, at.y);
    await expect(picker(page)).toHaveAttribute("data-section", "311");
    const pose = () => page.evaluate(() => window.__seatly!.getPose()!.position.join());
    const first = await pose();
    await page.waitForTimeout(400);
    expect(await pose()).toBe(first);
    const [seat] = seatsOf("311", true, 1);
    const s = await seatPoint(page, seat!);
    await page.mouse.click(s.x, s.y);
    await expect(picker(page)).toHaveAttribute("data-seat", seat!);
  });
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

  test("a list offers the same choices", async ({ page }) => {
    await page.goto("/dev/stadium");
    await expect(page.getByText("3D view unavailable. Pick seats from the list.")).toBeVisible();
    await expect(page.locator(".seatly-opening")).toHaveCount(0);
    await expect(page.locator("canvas")).toHaveCount(0);
    const sections = page.locator("[data-fallback='list'] li button");
    expect(await sections.count()).toBeGreaterThan(5);
    await expect(sections.first()).toContainText(/\$\d+, (\d+ free|sold out)/);

    await sections.first().click();
    await expect(page.locator("[data-view='section']")).toBeVisible();
    const seats = page.locator("[data-fallback='list'] button[aria-pressed]:not([disabled])");
    await seats.nth(0).click();
    await expect(seats.nth(0)).toHaveAttribute("aria-pressed", "true");
    await expect(count(page)).toHaveText("1");
    await expect(page.getByText(/^1 seat, \$\d+$/)).toBeVisible();

    for (let i = 1; i < 9; i++) await seats.nth(i).click();
    await expect(count(page)).toHaveText("8");
    await expect(picker(page).getByRole("status")).toContainText("You can select up to 8 seats.");

    // Back keeps the selection and returns to the section it came from; Continue reports it.
    await page.getByRole("button", { name: "All sections" }).first().click();
    await expect(page.locator("[data-view='overview']")).toBeVisible();
    await expect(sections.first()).toBeFocused();
    // A section far down the list opens at its top, with the heading in focus.
    await sections.last().click();
    await expect(page.getByRole("heading", { level: 2 })).toBeFocused();
    await expect(page.getByRole("button", { name: "All sections" })).toBeInViewport();
    await page.getByRole("button", { name: "All sections" }).click();
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByTestId("continued-seats")).not.toHaveText("none");
  });
});

test("a WebGL context that is lost for good falls back to the list with the selection", async ({
  page,
}) => {
  await open(page);
  await openSection(page, "311");
  const [seat] = seatsOf("311", true, 1);
  const at = await seatPoint(page, seat!);
  await page.mouse.click(at.x, at.y);
  await expect(count(page)).toHaveText("1");
  await page.evaluate(() => {
    const gl = document.querySelector("canvas")!.getContext("webgl2")!;
    gl.getExtension("WEBGL_lose_context")!.loseContext();
  });
  await expect(page.locator("[data-fallback='list']")).toBeVisible({ timeout: 15_000 });
  await expect(count(page)).toHaveText("1");
  await expect(page.getByText(/^1 seat, \$60$/)).toBeVisible();
});

test("a WebGL context that comes back draws the scene again without any input", async ({
  page,
}) => {
  await open(page);
  await openSection(page, "311");
  // Let the ribbon rest, so only the restored context can ask for a frame.
  await page.waitForTimeout(8500);
  const canvas = page.locator(".seatly canvas");
  const before = await canvas.screenshot();
  await page.evaluate(async () => {
    const gl = document.querySelector("canvas")!.getContext("webgl2")!;
    const lost = gl.getExtension("WEBGL_lose_context")!;
    lost.loseContext();
    await new Promise((r) => setTimeout(r, 500));
    lost.restoreContext();
  });
  await page.waitForTimeout(1500);
  const after = await canvas.screenshot();
  // A blank canvas compresses to almost nothing.
  expect(after.length).toBeGreaterThan(before.length * 0.8);
  await expect(page.locator("[data-fallback='list']")).toHaveCount(0);
});

test.describe("phone", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

  test("tap a section, tap a seat, see its view and go back", async ({ page }) => {
    await open(page);
    const section = await sectionPoint(page, "311");
    await page.touchscreen.tap(section.x, section.y);
    await expect(picker(page)).toHaveAttribute("data-section", "311");
    await settled(page);
    await expect(page.getByRole("tooltip")).toHaveCount(0);

    const [seat] = seatsOf("311", true, 1);
    const at = await seatPoint(page, seat!);
    // A finger is not a cursor: a few pixels off still hit.
    await page.touchscreen.tap(at.x + 2, at.y + 2);
    await expect(count(page)).toHaveText("1");
    const details = page.getByRole("group", { name: /Seat details/ });
    const [, row, number] = /R(\d+)-S(\d+)/.exec(seat!)!;
    await expect(details.getByRole("definition")).toHaveText(["311", row!, number!]);
    await expect(details).toContainText("Selected");

    // A tap that misses the seats must not close the section.
    await page.touchscreen.tap(195, 130);
    await expect(picker(page)).toHaveAttribute("data-view", "section");

    await page.touchscreen.tap(at.x, at.y);
    await expect(count(page)).toHaveText("0");
    await page.touchscreen.tap(at.x, at.y);
    await page.getByRole("button", { name: "See the view" }).tap();
    await expect(picker(page)).toHaveAttribute("data-seat", seat!);
    await expect(page.getByTestId("viewed-seat")).toHaveText(seat!);
    await settled(page);
    await page.getByRole("button", { name: "Section 311", exact: true }).tap();
    await settled(page);
    await page.getByRole("button", { name: "All sections" }).tap();
    await expect(picker(page)).toHaveAttribute("data-view", "overview");
    await expect(count(page)).toHaveText("1");
  });

  test("everything fits and is large enough to touch", async ({ page }) => {
    await open(page, "/?debug=1");
    for (const step of ["overview", "section", "seat"] as const) {
      if (step === "section") await openSection(page, "311");
      if (step === "seat") {
        await page.evaluate(() => window.__seatly!.showSeat("311-R25-S8"));
        await settled(page);
        await page.getByRole("button", { name: /^Select this seat/ }).tap();
        await expect(page.locator(".seatly-chip")).toHaveCount(1);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
      for (const b of await page.locator(".seatly button:visible").all()) {
        const box = (await b.boundingBox())!;
        const name = `${step}: ${await b.textContent()}`;
        expect(box.height, name).toBeGreaterThanOrEqual(44);
        expect(box.width, name).toBeGreaterThanOrEqual(44);
        expect(box.x, name).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width, name).toBeLessThanOrEqual(390);
      }
    }
  });
});
