import { test as base, expect, type BrowserContext } from "@playwright/test";
import { E2E_API_ORIGIN, E2E_MEMBER_EMAIL } from "../config";
import { createUserCommunityFixture } from "./factory";
import { latestOtp } from "./otp";

type StorageState = Awaited<ReturnType<BrowserContext["storageState"]>>;

/** One authenticated identity per worker; no global reset or shared token file. */
export const test = base.extend<{}, { workerStorageState: StorageState }>({
  workerStorageState: [async ({ playwright }, use, info) => {
    await createUserCommunityFixture({
      email: E2E_MEMBER_EMAIL, username: "e2e-user", withOtp: true,
      skipEmailCleanup: true,
    });
    const api = await playwright.request.newContext();
    try {
      const response = await api.post(`${E2E_API_ORIGIN}/api/v1/auth/verify_otp`, {
        data: { email: E2E_MEMBER_EMAIL, token: await latestOtp(E2E_MEMBER_EMAIL) },
      });
      expect(response.ok(), `Worker authentication failed (${response.status()})`).toBe(true);
      const { accessToken, refreshToken } = await response.json();
      expect(typeof accessToken).toBe("string");
      expect(typeof refreshToken).toBe("string");
      const state = await api.storageState();
      await use({
        cookies: state.cookies,
        origins: [{
          origin: new URL(info.project.use.baseURL!).origin,
          localStorage: [{ name: "afire.preview.session", value: JSON.stringify({ accessToken, refreshToken }) }],
        }],
      });
    } finally {
      await api.dispose();
    }
  }, { scope: "worker", timeout: 30_000 }],
  storageState: async ({ workerStorageState, baseURL }, use) => use({
    ...workerStorageState,
    // Specs may use a hostname required by a browser API (e.g. WebAuthn).
    origins: workerStorageState.origins.map(origin => ({ ...origin, origin: new URL(baseURL!).origin })),
  }),
});

export { expect };
