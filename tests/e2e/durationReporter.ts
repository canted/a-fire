import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, relative } from "node:path";
import type { FullResult, Reporter, TestCase, TestResult } from "@playwright/test/reporter";

/** Preserve timings without recording every passing browser session. */
export default class DurationReporter implements Reporter {
  constructor(private options: { outputFile: string }) {}
  private attempts: Array<{ test: string; project: string; durationMs: number; retry: number; status: string }> = [];
  onTestEnd(test: TestCase, result: TestResult) {
    this.attempts.push({
      test: `${relative(process.cwd(), test.location.file)}: ${test.title}`,
      project: test.parent.project()?.name ?? "", durationMs: result.duration,
      retry: result.retry, status: result.status,
    });
  }
  onEnd(result: FullResult) {
    if (!this.attempts.length) return;
    const slowest = [...this.attempts].sort((a, b) => b.durationMs - a.durationMs);
    const output = this.options.outputFile;
    mkdirSync(dirname(output), { recursive: true });
    writeFileSync(output, JSON.stringify({ durationMs: result.duration, attempts: slowest }, null, 2));
    console.log("\nSlowest browser test attempts:");
    for (const item of slowest.slice(0, 10)) console.log(`  ${(item.durationMs / 1000).toFixed(1)}s [${item.project}] ${item.test}${item.retry ? ` (retry ${item.retry})` : ""}`);
    console.log(`Timing report: ${output}`);
  }
}
