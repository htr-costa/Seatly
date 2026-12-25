import { defineConfig, devices } from "@playwright/test";

// Local only: CI does not run this (headless WebGL in CI is deferred).
const PORT = Number(process.env.SEATLY_E2E_PORT ?? 3100);
/** The real GPU by default; SwiftShader (slow, software) for machines without one. */
const software = process.env.SEATLY_SOFTWARE_GL === "1";

export default defineConfig({
  testDir: "./e2e",
  timeout: 120_000,
  reporter: "list",
  fullyParallel: true,
  workers: software ? 1 : 4,
  use: {
    baseURL: `http://localhost:${PORT}`,
    ...devices["Desktop Chrome"],
    channel: "chromium",
    launchOptions: {
      args: software
        ? ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]
        : ["--enable-gpu", "--ignore-gpu-blocklist"],
    },
  },
  projects: [{ name: "chromium" }],
  webServer: {
    command: `pnpm dev -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
