import { fileURLToPath } from "node:url";
import { test as base, expect } from "@playwright/test";

const fixtureImage = fileURLToPath(new URL("../../../frontend/public/icons/icon-512.png", import.meta.url));

/** UI specs own API fixtures; sample media must not depend on a running API. */
export const test = base.extend<{ publicMedia: void }>({
  publicMedia: [async ({ page }, use) => {
    // Relative content images resolve against the API origin in production.
    await page.route(url => url.pathname === "/icons/icon-512.png", route =>
      route.fulfill({ path: fixtureImage, contentType: "image/png" }));
    await page.route("**/socket.io/**", route => route.abort());
    await page.routeWebSocket(url => url.pathname.startsWith("/socket.io"), socket => socket.close());
    await use();
  }, { auto: true }],
});

export { expect };
