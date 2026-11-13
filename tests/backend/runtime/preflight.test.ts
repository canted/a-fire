import { afterEach, expect, it } from "vitest";
import { copyFileSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";

const directories: string[] = [];
afterEach(() => { for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true }); });

function preflight(options: { skipTests?: boolean; full?: boolean; dirty?: boolean; fail?: string; bypass?: boolean } = {}) {
  const directory = mkdtempSync(join(tmpdir(), "afire-preflight-"));
  directories.push(directory);
  const bin = join(directory, "bin"), trace = join(directory, "calls");
  mkdirSync(bin);
  copyFileSync(resolve("bin/preflight"), join(bin, "preflight"));
  writeFileSync(trace, "");
  writeFileSync(join(bin, "git"), '#!/bin/sh\nif [ "$1" = "status" ]; then printf "%s" "$FIXTURE_DIRTY"; fi\n', { mode: 0o755 });
  for (const step of ["lint", "vitest", "test", "build"]) {
    writeFileSync(join(bin, step), `#!/bin/sh\nprintf '%s\\n' '${step}' >> "$FIXTURE_TRACE"\nif [ "$FIXTURE_FAIL" = '${step}' ]; then exit 7; fi\n`, { mode: 0o755 });
  }
  const result = spawnSync("/bin/sh", [join(bin, "preflight")], { encoding: "utf8", env: {
    ...process.env, PATH: `${bin}:${process.env.PATH}`, FIXTURE_TRACE: trace,
    FIXTURE_DIRTY: options.dirty ? " M changed.ts" : "", FIXTURE_FAIL: options.fail ?? "",
    SKIP_TESTS: options.skipTests ? "1" : "", PREFLIGHT_FULL: options.full ? "1" : "",
    SKIP_PREFLIGHT: options.bypass ? "1" : "", ALLOW_DIRTY_DEPLOY: "",
  } });
  return { ...result, calls: readFileSync(trace, "utf8").trim().split("\n").filter(Boolean) };
}

it("runs lint, unit tests, and build by default", () => {
  expect(preflight()).toMatchObject({ status: 0, calls: ["lint", "vitest", "build"] });
});
it("runs the full test phase when requested", () => {
  expect(preflight({ full: true })).toMatchObject({ status: 0, calls: ["lint", "test", "build"] });
});
it.each([false, true])("skips only tests while preserving lint and build (full: %s)", full => {
  expect(preflight({ skipTests: true, full })).toMatchObject({ status: 0, calls: ["lint", "build"] });
});
it("still rejects a dirty worktree when tests are skipped", () => {
  const result = preflight({ skipTests: true, dirty: true });
  expect(result).toMatchObject({ status: 1, calls: [] });
  expect(result.stdout).toContain("Refusing to deploy a dirty worktree.");
});
it("does not build after lint fails, even when tests are skipped", () => {
  expect(preflight({ skipTests: true, fail: "lint" })).toMatchObject({ status: 7, calls: ["lint"] });
});
it("propagates build failure when tests are skipped", () => {
  expect(preflight({ skipTests: true, fail: "build" })).toMatchObject({ status: 7, calls: ["lint", "build"] });
});
it("does not build after the selected tests fail", () => {
  expect(preflight({ fail: "vitest" })).toMatchObject({ status: 7, calls: ["lint", "vitest"] });
});
it("retains the explicit whole-preflight bypass", () => {
  expect(preflight({ bypass: true })).toMatchObject({ status: 0, calls: [] });
});
