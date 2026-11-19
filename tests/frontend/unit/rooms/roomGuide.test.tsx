import { afterEach, expect, it, vi } from "vitest";

vi.mock("../../../../frontend/node_modules/react-native", () => ({ Modal: () => null }));
const { act, createElement: h, useRef } = await import("../../../../frontend/node_modules/react/index.js");
const { createRoot } = await import("../../../../frontend/node_modules/react-dom/client.js");
const { useRoomGuide } = await import("../../../../frontend/src/hooks/useRoomGuide.web");
const { PopupSurface } = await import("../../../../frontend/src/components/PopupSurface.web");

let root: ReturnType<typeof createRoot> | undefined;
afterEach(async () => {
  if (root) await act(async () => root!.unmount());
  root = undefined;
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("skips unavailable Room controls, supports Back, and completes without requiring a post", async () => {
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    return { x: 0, y: 0, top: 0, left: 0, right: 100, bottom: 40, width: this.style.display === "none" ? 0 : 100, height: 40, toJSON() {} };
  });
  const host = document.createElement("div"); document.body.append(host);
  let guide: ReturnType<typeof useRoomGuide>;
  function Harness() {
    const ref = useRef<HTMLDivElement>(null);
    guide = useRoomGuide(ref);
    return h("div", { ref }, h("button", { "data-room-guide-target": "room" }, "Room details"), h("div", { "data-room-guide-target": "member" }), h("div", { "data-room-guide-target": "entry", style: { display: "none" } }), h("button", { "data-room-guide-target": "chat" }, "Chat"));
  }
  root = createRoot(host);
  await act(async () => root!.render(h(Harness)));
  await act(async () => guide!.start());
  expect(guide!.count).toBe(3);
  expect(guide!.step?.id).toBe("member");
  expect(guide!.anchor.current).toBe(host.querySelector('[data-room-guide-target="member"]'));
  await act(async () => guide!.next());
  expect(guide!.step?.id).toBe("room");
  expect(guide!.anchor.current).toBe(host.querySelector('[data-room-guide-target="room"]'));
  await act(async () => guide!.next());
  expect(guide!.step?.id).toBe("chat");
  await act(async () => guide!.back());
  expect(guide!.step?.id).toBe("room");
  await act(async () => guide!.back());
  expect(guide!.step?.id).toBe("member");
  await act(async () => { guide!.next(); });
  await act(async () => { guide!.next(); });
  await act(async () => { guide!.next(); });
  expect(guide!.step).toBeUndefined();
});

it("keeps the nonmodal guide open during Room interactions and dismisses it on Escape", async () => {
  const host = document.createElement("div"); document.body.append(host);
  const close = vi.fn(); const navigate = vi.fn();
  root = createRoot(host);
  await act(async () => root!.render(h("div", null,
    h("button", { onClick: navigate }, "Chat"),
    h(PopupSurface, { nonmodal: true, visible: true, onRequestClose: close }, h("button", null, "Next")),
  )));
  const next = [...document.querySelectorAll("button")].find(element => element.textContent === "Next")!;
  next.dispatchEvent(new Event("pointerdown", { bubbles: true }));
  expect(close).not.toHaveBeenCalled();
  const chat = host.querySelector("button")!;
  await act(async () => { chat.dispatchEvent(new Event("pointerdown", { bubbles: true })); chat.click(); });
  expect(close).not.toHaveBeenCalled();
  expect(navigate).toHaveBeenCalledTimes(1);
  document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  expect(close).toHaveBeenCalledTimes(1);
});
