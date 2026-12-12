import { existsSync } from "node:fs";
import { defineConfig } from "@playwright/test";

const PORT = 3100;

// Optional, never committed (.env*.local): machine-only settings such as PLAYWRIGHT_CHROMIUM_EXECUTABLE.
if (existsSync(".env.playwright.local")) process.loadEnvFile(".env.playwright.local");

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 30_000,
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "off",
    // Where the pinned browser cannot be downloaded, point at an installed Chromium. Unset: Playwright's own.
    launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined },
  },
  webServer: {
    command: `pnpm build && pnpm start --port ${PORT}`,
    url: `http://localhost:${PORT}/sign-in`,
    timeout: 180_000,
    reuseExistingServer: false,
    env: {
      IVA_MODEL: "scripted",
      SESSION_SECRET: "test-secret-for-playwright-only-0123456789",
      DEMO_TODAY: "2026-12-12",
      DATABASE_URL: "pglite", // a fresh in-memory Postgres loaded from data/seed.json (decision 0009)
    },
  },
});
