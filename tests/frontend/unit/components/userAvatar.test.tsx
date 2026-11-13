import { afterEach, expect, it, vi } from "vitest";
import type { Root } from "react-dom/client";

const state = vi.hoisted(() => ({ source: { uri: "https://local.invalid/avatar", width: 80 as number | undefined, height: 160 as number | undefined, dimensionError: false } }));
vi.mock("../../../../frontend/src/hooks/useIdentityImage", () => ({ useIdentityImage: () => state.source }));
vi.mock("../../../../frontend/node_modules/react-native-svg", async () => {
  const { createElement: h } = await import(String("../../../../frontend/node_modules/react/index.js"));
  return { SvgXml: () => h("svg", { "data-fallback": true }) };
});
vi.mock("../../../../frontend/node_modules/react-native", async () => {
  const { createElement: h } = await import(String("../../../../frontend/node_modules/react/index.js"));
  return {
    StyleSheet: { create: (value: unknown) => value },
    Image: ({source, style, onError}: any) => h("img", {src: source.uri, style, onError}),
    View: ({ children }: any) => h("div", null, children),
  };
});
const { createElement: h, act } = await import(String("../../../../frontend/node_modules/react/index.js"));
const { createRoot } = await import(String("../../../../frontend/node_modules/react-dom/client.js"));
const { UserAvatar } = await import("../../../../frontend/src/components/UserAvatar");
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
let root: Root;
afterEach(async () => { await act(async () => root?.unmount()); });
async function render() {
  const host = document.createElement("div");
  root = createRoot(host);
  await act(async () => root.render(h(UserAvatar, { username: "Eno", size: 24 })));
  return host;
}
it("reveals the authorized image with top cropping when the shared hook provides dimensions", async () => {
  state.source.width = 80; state.source.height = 160; state.source.dimensionError = false;
  const host = await render();
  const image = host.querySelector("img")!;
  expect(image.style.opacity).toBe("1");
  expect(image.style.width).toBe("24px");
  expect(image.style.height).toBe("48px");
  expect(image.style.top).toBe("0px");
  expect(image.src).toBe(state.source.uri);
});

it("centres a wide image horizontally while retaining the top edge", async () => {
  state.source.width = 160; state.source.height = 80;
  const host = await render();
  const image = host.querySelector("img")!;
  expect(image.style.width).toBe("48px");
  expect(image.style.left).toBe("-12px");
  expect(image.style.height).toBe("24px");
  expect(image.style.top).toBe("0px");
});

it("waits without exposing fallback artwork while dimensions load, then reveals the image", async () => {
  state.source.width = undefined; state.source.height = undefined;
  const host = await render();
  expect(host.querySelector("img")!.style.opacity).toBe("0");
  expect(host.querySelector("svg")).toBeNull();
  state.source.width = 80; state.source.height = 160;
  await act(async () => root.render(h(UserAvatar, {username: "Eno", size: 24})));
  expect(host.querySelector("img")!.style.opacity).toBe("1");
});

it("uses the existing generated artwork when the size lookup fails", async () => {
  state.source.dimensionError = true;
  const host = await render();
  expect(host.querySelector("img")).toBeNull();
  expect(host.querySelector("svg[data-fallback]")).not.toBeNull();
  state.source.dimensionError = false;
});

it("uses the same fallback when the authorized image fails to load", async () => {
  const host = await render();
  await act(async () => { host.querySelector("img")!.dispatchEvent(new Event("error")); });
  expect(host.querySelector("img")).toBeNull();
  expect(host.querySelector("svg[data-fallback]")).not.toBeNull();
});
