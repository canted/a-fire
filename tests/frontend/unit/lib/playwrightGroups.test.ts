import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it, vi, afterEach } from "vitest";
import { uiTestFiles } from "../../../e2e/testGroups";
import { workerEmail } from "../../../e2e/config";

afterEach(() => vi.unstubAllEnvs());

it("keeps mocked UI specs out of authenticated database fixtures", () => {
  expect(new Set(uiTestFiles).size).toBe(uiTestFiles.length);
  for (const file of uiTestFiles) {
    const source = readFileSync(resolve("tests/e2e", file), "utf8");
    expect(source, file).not.toMatch(/from ["'][^"']*(?:fixtures\/(?:integration|database|factory|otp)|\/factories)["']/);
    expect(source, file).not.toContain(".auth/state.json");
    expect(source, file).toMatch(/import \{ expect, test \} from ["'][^"']*fixtures\/ui["']/);
  }
});

it("requires worker-scoped authentication for every integration spec", () => {
  const uiFiles = new Set<string>(uiTestFiles);
  for (const file of readdirSync("tests/e2e", { recursive: true }).map(String).filter(file => file.endsWith(".spec.ts"))) {
    if (uiFiles.has(file)) continue;
    const source = readFileSync(resolve("tests/e2e", file), "utf8");
    expect(source, file).toMatch(/import \{ expect, test \} from ["'][^"']*fixtures\/integration["']/);
    expect(source, file).not.toMatch(/cleanupAllTestData|\.auth\/state\.json/);
  }
});

it("separates identities across workers, retries, runs and named peers", () => {
  vi.stubEnv("E2E_RUN_ID", "run-one");
  vi.stubEnv("TEST_WORKER_INDEX", "1");
  const first = workerEmail();
  const peer = workerEmail("maya");
  vi.stubEnv("TEST_WORKER_INDEX", "2");
  const second = workerEmail();
  vi.stubEnv("E2E_RUN_ID", "run-two");
  const anotherRun = workerEmail();
  expect(new Set([first, peer, second, anotherRun]).size).toBe(4);
  expect([first, peer, second, anotherRun].every(email => email.endsWith("@example.test"))).toBe(true);
  vi.stubEnv("TEST_WORKER_INDEX", undefined);
  expect(() => workerEmail()).toThrow("isolated Playwright worker");
});
