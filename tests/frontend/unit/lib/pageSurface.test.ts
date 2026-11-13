import { afterEach, expect, it } from "vitest";
import { registerPageSurface } from "../../../../frontend/src/lib/pageSurface";
const disposals: Array<() => void> = [];
afterEach(() => {
  disposals
    .splice(0)
    .reverse()
    .forEach((dispose) => dispose());
  document.documentElement.removeAttribute("data-app-theme");
  document.documentElement.removeAttribute("style");
  document.body.removeAttribute("style");
  document.head
    .querySelectorAll('meta[name="theme-color"]')
    .forEach((meta) => meta.remove());
});
it("keeps document safe areas and browser chrome on the active page, then restores the previous owner", () => {
  const root = document.documentElement;
  root.style.backgroundColor = "white";
  document.body.style.backgroundColor = "white";
  const base = registerPageSurface("#1a2527", "#f0f0e8");
  disposals.push(base);
  expect(root.style.backgroundColor).toBe("rgb(26, 37, 39)");
  expect(document.body.style.backgroundColor).toBe("rgb(26, 37, 39)");
  const panel = registerPageSurface("#263235", "#f0f0e8");
  expect(root.style.backgroundColor).toBe("rgb(38, 50, 53)");
  expect(
    document.querySelector('meta[name="theme-color"]')?.getAttribute("content"),
  ).toBe("rgb(38, 50, 53)");
  panel();
  expect(document.body.style.backgroundColor).toBe("rgb(26, 37, 39)");
  base();
  disposals.pop();
  expect(root.style.backgroundColor).toBe("white");
  expect(document.body.style.backgroundColor).toBe("white");
  expect(document.querySelector('meta[name="theme-color"]')).toBeNull();
});
it("reapplies the active surface on appearance changes and retains existing metadata on cleanup", async () => {
  const meta = document.createElement("meta");
  meta.name = "theme-color";
  meta.content = "#fff";
  document.head.append(meta);
  const close = registerPageSurface("#263235", "#f0f0e8");
  disposals.push(close);
  document.body.style.backgroundColor = "white";
  document.documentElement.dataset.appTheme = "dark";
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(document.body.style.backgroundColor).toBe("rgb(38, 50, 53)");
  expect(meta.content).toBe("rgb(38, 50, 53)");
  close();
  disposals.pop();
  expect(meta.content).toBe("#fff");
});
