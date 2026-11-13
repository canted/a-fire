// Config sets one run ID before workers spawn. Worker indexes are unique across
// browser projects and retries, so concurrent runs never share an identity.
export function workerEmail(name = "member") {
  if (!process.env.E2E_RUN_ID || process.env.TEST_WORKER_INDEX === undefined)
    throw new Error("Database fixtures must run inside an isolated Playwright worker.");
  return `${name}-${process.env.E2E_RUN_ID}-${process.env.TEST_WORKER_INDEX}@example.test`;
}
export const E2E_MEMBER_EMAIL = process.env.TEST_WORKER_INDEX === undefined
  ? "discovery@example.test"
  : workerEmail();

// Expo serves the app separately from the API; browser API checks must use its origin.
export const E2E_API_ORIGIN = process.env.TEST_API_ORIGIN ?? `http://127.0.0.1:${process.env.TEST_API_PORT ?? "4100"}`;
