#!/usr/bin/env node
import { spawn } from "node:child_process";

const args = process.argv.slice(2);
const allBrowsers = args.includes("--all-browsers");
const debug = args.includes("--diagnostics");
const forwarded = args.filter(arg => arg !== "--all-browsers" && arg !== "--diagnostics" && arg !== "--");
const child = spawn("pnpm", ["exec", "playwright", "test",
  "--project=ui-chromium", ...(allBrowsers ? ["--project=ui-webkit"] : []), ...forwarded,
], {
  stdio: "inherit",
  env: {
    ...process.env,
    PLAYWRIGHT_BASE_URL: process.env.PLAYWRIGHT_BASE_URL ?? "http://127.0.0.1:5180",
    PLAYWRIGHT_MANAGE_FRONTEND: "1",
    PLAYWRIGHT_UI_ONLY: "1",
    PLAYWRIGHT_REPORT_DIR: process.env.PLAYWRIGHT_REPORT_DIR ?? "tests/e2e/reports/ui",
    ...(debug ? { E2E_DIAGNOSTICS: "1" } : {}),
  },
});
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill(signal));
child.on("error", error => { console.error(error.message); process.exitCode = 1; });
child.on("exit", (code, signal) => { process.exitCode = code ?? (signal ? 1 : 0); });
