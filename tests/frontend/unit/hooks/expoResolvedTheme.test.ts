import { afterEach, expect, it } from "vitest";
import type { Root } from "react-dom/client";
const expo = "../../../../frontend";
const { act, createElement: h } = await import(`${expo}/node_modules/react/index.js`) as typeof import("react");
const { createRoot } = await import(`${expo}/node_modules/react-dom/client.js`) as typeof import("react-dom/client");
const { useResolvedTheme } = await import(`${expo}/src/hooks/useTheme.web.ts`);
let root: Root;
afterEach(async () => { await act(async () => root?.unmount()); document.documentElement.removeAttribute("data-app-theme"); });
it("keeps card consumers on the applied appearance while another consumer unmounts", async () => {
  document.documentElement.dataset.appTheme = "dark";
  const container = document.createElement("div"); root = createRoot(container);
  function Consumer({ id }: { id: string }) { return h("output", { id }, useResolvedTheme()); }
  function Screen({ both }: { both: boolean }) { return h("main", null, h(Consumer, { id: "tiles" }), both && h(Consumer, { id: "list" })); }
  await act(async () => root.render(h(Screen, { both: true })));
  expect([...container.querySelectorAll("output")].map(e => e.textContent)).toEqual(["dark", "dark"]);
  await act(async () => { document.documentElement.dataset.appTheme = "light"; });
  expect([...container.querySelectorAll("output")].map(e => e.textContent)).toEqual(["light", "light"]);
  await act(async () => root.render(h(Screen, { both: false })));
  await act(async () => { document.documentElement.dataset.appTheme = "dark"; });
  expect(container.querySelector("#tiles")?.textContent).toBe("dark");
});
