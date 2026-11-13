import type { EventEmitter } from "node:events";

export type TestStackStatus = {
  ready: boolean;
  error: Error | null;
  failed: Promise<Error>;
};
export function watchTestStack(command: string, child: EventEmitter): TestStackStatus;
export function runAgainstTestStack(
  status: TestStackStatus,
  run: () => Promise<number>,
  stop: () => Promise<void>,
): Promise<number>;
