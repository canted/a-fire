import { randomUUID } from "node:crypto";
import { defineConfig, devices } from "@playwright/test";
import { loadTestEnvironment } from "./server/runtime/test-environment.mjs";
import { uiTestMatch } from "./tests/e2e/testGroups";

if (process.env.PLAYWRIGHT_UI_ONLY !== "1") loadTestEnvironment();
process.env.E2E_RUN_ID ||= randomUUID();
const testFrontendPort = process.env.TEST_FRONTEND_PORT ?? "5174";
const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? `http://127.0.0.1:${testFrontendPort}`;
const reportDirectory = process.env.PLAYWRIGHT_REPORT_DIR ?? "tests/e2e/reports";
const diagnostics = process.env.E2E_DIAGNOSTICS === "1";

export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 8_000,
  retries: process.env.CI ? 1 : 0,
  workers: 2,
  use: {
    baseURL,
    headless: true,
    trace: diagnostics ? "retain-on-failure" : process.env.CI ? "on-first-retry" : "off",
    screenshot: "only-on-failure",
    video: diagnostics ? "retain-on-failure" : "off",
  },
  projects: [
    {
      name: "ui-chromium", testMatch: uiTestMatch,
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "ui-webkit", testMatch: uiTestMatch,
      use: { ...devices["Desktop Safari"] },
    },
    // Keep tests within each integration file ordered. The two browser projects
    // can run concurrently because worker accounts and sessions are independent.
    {
      name: "chromium", testIgnore: uiTestMatch, workers: 1,
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "webkit", testIgnore: uiTestMatch, workers: 1,
      use: { ...devices["Desktop Safari"] },
    },
  ],
  ...(process.env.PLAYWRIGHT_MANAGE_FRONTEND === "1" ? {
    webServer: {
      command: `pnpm --dir frontend exec node --dns-result-order=ipv4first node_modules/expo/bin/cli start --web --localhost --port ${new URL(baseURL).port}`,
      url: `${baseURL}/auth`, timeout: 120_000,
      reuseExistingServer: !process.env.CI,
      env: {
        NODE_ENV: "development", EXPO_NO_DOTENV: "1",
        EXPO_PUBLIC_API_URL: `${process.env.TEST_API_ORIGIN ?? "http://127.0.0.1:4100"}/api`,
      },
    },
  } : {}),
  reporter: [
    ["html", { outputFolder: `${reportDirectory}/html`, open: "never" }],
    ["list"], ["./tests/e2e/durationReporter.ts", { outputFile: `${reportDirectory}/durations.json` }],
  ],
  outputDir: `${reportDirectory}/artifacts`,
});
