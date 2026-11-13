import { afterEach, expect, it, vi } from "vitest";
import type { Root } from "react-dom/client";
import type { RoomHistoryEvent } from "../../../../types/room-events";
vi.mock("../../../../frontend/node_modules/react-native", async () => {
  const { createElement: h } = await import(String("../../../../frontend/node_modules/react/index.js")) as typeof import("react");
  return { View: ({ children }: any) => h("div", null, children), Text: ({ children, accessibilityRole }: any) => h("span", { role: accessibilityRole }, children), StyleSheet: { create: (value: unknown) => value } };
});
vi.mock("../../../../frontend/node_modules/expo-router", async () => {
  const { createElement: h } = await import(String("../../../../frontend/node_modules/react/index.js")) as typeof import("react");
  return { Link: ({ children, href }: any) => h("a", { href }, children) };
});
vi.mock("../../../../frontend/src/components/Button", async () => {
  const { createElement: h } = await import(String("../../../../frontend/node_modules/react/index.js")) as typeof import("react");
  return { Button: ({ children, onPress, disabled, expanded }: any) => h("button", { onClick: onPress, disabled, "aria-expanded": expanded }, children) };
});
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
const { act, createElement: h } = await import(String("../../../../frontend/node_modules/react/index.js")) as typeof import("react");
const { createRoot } = await import(String("../../../../frontend/node_modules/react-dom/client.js")) as typeof import("react-dom/client");
const { RoomHistory } = await import("../../../../frontend/src/features/rooms/RoomHistory");
let root: Root;
afterEach(async () => { if (root) await act(async () => root.unmount()); });
const events: RoomHistoryEvent[] = Array.from({ length: 7 }, (_, id) => ({ id: String(id), date: "2026-11-12", kind: "member-joined", member: `Member ${id}` }));
it("shows five events, expands older events, and preserves Round navigation and the separate history action", async () => {
  const host = document.createElement("div"); root = createRoot(host);
  const open = vi.fn();
  await act(async () => root.render(h(RoomHistory, { events: [{ id: "r", date: "2026-11-12", kind: "round-ended", round: "Small gestures", roundId: "42" }, ...events], openRoundHistory: open })));
  expect(host.textContent).not.toContain("Room history");
  expect(host.textContent).not.toContain("Member 4");
  expect(host.querySelector("a")?.getAttribute("href")).toBe("/app/rounds/42");
  expect(host.querySelector("button")?.textContent).toBe("Earlier history");
  await act(async () => host.querySelector("button")!.click());
  expect(host.textContent).toContain("Member 6");
  expect(host.querySelector("button")?.getAttribute("aria-expanded")).toBe("true");
  await act(async () => host.querySelectorAll("button")[1].click());
  expect(open).toHaveBeenCalledOnce();
  await act(async () => host.querySelector("button")!.click());
  expect(host.textContent).not.toContain("Member 4");
});
it("loads earlier events, handles failures through the owning retry, and prevents duplicate loading", async () => {
  const host = document.createElement("div"); root = createRoot(host);
  const loadEarlier = vi.fn().mockResolvedValue(undefined), retry = vi.fn().mockResolvedValue(undefined);
  const render = (props = {}) => act(async () => root.render(h(RoomHistory, { events: events.slice(0, 5), hasMore: true, loadEarlier, retry, ...props })));
  await render();
  await act(async () => host.querySelector("button")!.click());
  expect(loadEarlier).toHaveBeenCalledOnce();
  await render({ loading: true });
  expect(host.querySelector("button")?.disabled).toBe(true);
  await render({ events: [], error: new Error("Forbidden"), loading: false });
  expect(host.textContent).not.toContain("Member 0");
  expect(host.textContent).toContain("Could not load Room history.");
  await act(async () => host.querySelector("button")!.click());
  expect(retry).toHaveBeenCalledOnce();
});
