import { existsSync, readFileSync } from "node:fs";
import type { RequestHandler } from "express";
import { setFrontendHtmlCacheHeaders } from "./clientBuild";
import { renderFrontendIndexHtml } from "./frontendIndex";

/** Keep the public website separate from Expo's application and auth routes. */
export function servePublicHomepage(indexPath: string): RequestHandler {
  const html = existsSync(indexPath) ? readFileSync(indexPath, "utf8") : null;
  return (_req, res) => {
    setFrontendHtmlCacheHeaders(res);
    if (!html) {
      res.status(503).type("text").send("The homepage is temporarily unavailable.");
      return;
    }
    res.type("html").send(renderFrontendIndexHtml(html));
  };
}
