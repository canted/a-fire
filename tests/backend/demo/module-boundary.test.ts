import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { expect, it } from "vitest";

it("keeps concrete demo dependencies at executable and module composition roots", () => {
  const roots = new Set(["server/app.module.ts", "server/main.ts", "server/queue/boss-worker.module.ts", "server/scripts/demo.ts", "server/scripts/worker.ts", "server/scripts/package-demo-content.ts"]);
  const walk = (directory: string): string[] => readdirSync(directory, { withFileTypes: true }).flatMap(entry => entry.isDirectory()
    ? walk(join(directory, entry.name)) : entry.name.endsWith(".ts") ? [join(directory, entry.name)] : []);
  const offenders: string[] = [];
  for (const file of walk(join(process.cwd(), "server"))) {
    const path = relative(process.cwd(), file);
    if (path.startsWith("server/demo/") || roots.has(path)) continue;
    if (/from\s+["'][^"']*\/demo\//.test(readFileSync(file, "utf8")) || /process\.env\.DEMO_MODE/.test(readFileSync(file, "utf8"))) offenders.push(path);
  }
  expect(offenders).toEqual([]);
});
