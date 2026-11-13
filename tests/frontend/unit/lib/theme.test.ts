import { describe, expect, it } from "vitest";
import { resolveTheme, themePreference } from "../../../../frontend/src/lib/theme";
import { readFileSync } from "node:fs";

describe("appearance foundation", () => {
  it("follows the system only when no explicit appearance is chosen", () => {
    expect(resolveTheme("system", true)).toBe("dark");
    expect(resolveTheme("system", false)).toBe("light");
    expect(resolveTheme("light", true)).toBe("light");
    expect(resolveTheme("dark", false)).toBe("dark");
  });
  it("recovers invalid or cleared stored preferences to system", () => {
    for (const value of [null, "", "unknown", {}, undefined]) expect(themePreference(value)).toBe("system");
    expect(themePreference("dark")).toBe("dark");
    expect(themePreference("light")).toBe("light");
  });
  it("provides a dark counterpart for every generated browser color role", () => {
    const css = readFileSync("frontend/src/styles/tokens.css", "utf8");
    const web = readFileSync("frontend/src/styles/tokens.web.ts", "utf8");
    const dark = css.split(':root[data-app-theme="dark"] {')[1].split('}')[0];
    for (const [, role] of web.matchAll(/var\(--app-token-([A-Za-z]+)\)/g)) expect(dark).toContain(`--app-token-${role}:`);
    expect(dark).toContain("--app-token-surface: #1a2527;");
  });
});
