import { defineConfig, devices } from "@playwright/test";

// Local only: CI does not run this (headless WebGL in CI is deferred).
const PORT = 3000;

export default defineConfig({
  testDir: "./e2e",
  timeout: 120_000,
  reporter: "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    ...devices["Desktop Chrome"],
    launchOptions: {
      args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
    },
  },
  projects: [{ name: "chromium" }],
  webServer: {
    command: "pnpm dev -p 3000",
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
