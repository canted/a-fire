// @vitest-environment node
import { ExpressAdapter } from "@nestjs/platform-express";
import { createServer } from "node:http";
import type { Express, Request, Response } from "express";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { AddressInfo } from "node:net";
import { expect, it } from "vitest";
import { renderFrontendIndexHtml } from "../../../../server/runtime/frontendIndex";
import { servePublicHomepage } from "../../../../server/runtime/publicHomepage";

it("serves the public homepage alongside assets and Expo auth/application routes", async () => {
  const directory = mkdtempSync(path.join(tmpdir(), "afire-homepage-"));
  mkdirSync(path.join(directory, "site", "assets"), { recursive: true });
  const html = '<html><head></head><body><div id="site-root"></div><script src="/site/assets/home.js"></script></body></html>';
  writeFileSync(path.join(directory, "site", "index.html"), html);
  writeFileSync(path.join(directory, "site", "assets", "home.js"), "// website");
  const app = new ExpressAdapter();
  app.getInstance<Express>().get("/", servePublicHomepage(path.join(directory, "site", "index.html")));
  app.getInstance<Express>().get("/missing-site", servePublicHomepage(path.join(directory, "missing.html")));
  app.useStaticAssets(directory, { index: false });
  app.get(["/app", "/auth", "/auth/*path", "/app/*path"], (_req: Request, res: Response) => res.send("Expo"));
  const server = createServer(app.getInstance()).listen(0, "127.0.0.1");
  await new Promise<void>(resolve => server.once("listening", resolve));
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  try {
    const home = await fetch(origin);
    expect(await home.text()).toBe(renderFrontendIndexHtml(html));
    expect(home.headers.get("cache-control")).toBe("no-cache, must-revalidate");
    expect(await (await fetch(`${origin}/site/assets/home.js`)).text()).toBe("// website");
    for (const route of ["/auth", "/auth/verify?email=test%40example.com", "/auth/accept-invite?token=invite", "/app", "/app/rooms/1"]) {
      expect(await (await fetch(`${origin}${route}`)).text()).toBe("Expo");
    }
    // A missing website must never silently turn the homepage into app sign-in.
    expect((await fetch(`${origin}/missing-site`)).status).toBe(503);
  } finally {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    rmSync(directory, { recursive: true, force: true });
  }
});
