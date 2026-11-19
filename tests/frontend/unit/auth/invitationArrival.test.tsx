import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { ComponentProps } from "react";

vi.mock("../../../../frontend/node_modules/react-native", async () => {
  const { createElement: element } = await import("../../../../frontend/node_modules/react/index.js");
  return {
    View: ({ children, ref }: any) => element("div", { ref }, children),
    Text: ({ children }: any) => element("span", null, children),
    ActivityIndicator: ({ accessibilityLabel }: any) => element("span", { "aria-label": accessibilityLabel }),
  };
});
vi.mock("../../../../frontend/src/components/Fire", () => ({ Fire: () => null }));
vi.mock("../../../../frontend/src/components/Icon", () => ({ Icon: () => null }));
vi.mock("../../../../frontend/src/components/Button", async () => {
  const { createElement: element } = await import("../../../../frontend/node_modules/react/index.js");
  return { Button: ({ children, ref, disabled, onPress }: any) => element("button", { ref, disabled, onClick: onPress }, children) };
});
vi.mock("../../../../frontend/src/components/Input", async () => {
  const { createElement: element } = await import("../../../../frontend/node_modules/react/index.js");
  return { Input: ({ ref, value, onChangeText, accessibilityLabel }: any) => element("input", {
    ref, value, "aria-label": accessibilityLabel, onChange: (event: any) => onChangeText(event.target.value),
  }) };
});
vi.mock("../../../../frontend/src/components/PopupMenu", () => ({ PopupMenu: () => null }));
vi.mock("../../../../frontend/src/hooks/useReducedMotion", () => ({ useReducedMotion: () => false }));
vi.mock("../../../../frontend/src/hooks/usePageSurface", () => ({ usePageSurface: () => {} }));
vi.mock("../../../../frontend/src/hooks/useRoomGuide.web", () => ({ useRoomGuide: () => ({
  start() {}, dismiss() {}, step: undefined, anchor: { current: null }, index: 0, count: 0, back() {}, next() {},
}) }));

const { act, createElement: h } = await import("../../../../frontend/node_modules/react/index.js");
const { createRoot } = await import("../../../../frontend/node_modules/react-dom/client.js");
const { InvitationArrival } = await import("../../../../frontend/src/features/auth/InvitationArrival.web");
type Props = ComponentProps<typeof InvitationArrival>;
let root: ReturnType<typeof createRoot>;
let host: HTMLDivElement;

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(390);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(844);
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(200);
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(364);
  host = document.createElement("div"); document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  document.body.innerHTML = "";
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
async function render(props: Partial<Props> = {}) {
  await act(async () => root.render(h(InvitationArrival, {
    roomName: "Small hours studio", inviter: "Maya", onAccept: async () => "room" as const,
    children: h("div", { "data-testid": "protected-room" }, "Protected Room content"),
    ...props,
  })));
}
function stage() { return host.querySelector("[data-stage]")?.getAttribute("data-stage"); }
async function advance(ms: number) { await act(async () => vi.advanceTimersByTime(ms)); }

it("notifies the covered handoff once and keeps the Room hidden until its authorized data is ready", async () => {
  const onCovered = vi.fn(); const onEntered = vi.fn(); const onAccept = vi.fn().mockResolvedValue("room");
  const props = { onAccept, onCovered, onEntered, roomReady: false };
  await render(props);
  expect(onCovered).not.toHaveBeenCalled();
  const accept = [...host.querySelectorAll("button")].find(button => button.textContent === "Accept invitation")!;
  await act(async () => accept.click());
  expect(onAccept).toHaveBeenCalledTimes(1);
  expect(stage()).toBe("filling");
  expect(onCovered).not.toHaveBeenCalled();
  await advance(1000);
  expect(stage()).toBe("covered");
  expect(onCovered).toHaveBeenCalledTimes(1);
  await advance(30_000);
  expect(stage()).toBe("covered");
  expect(onCovered).toHaveBeenCalledTimes(1);
  expect(onEntered).not.toHaveBeenCalled();
  expect(host.textContent).toContain("Opening your Room…");
  expect(host.textContent).not.toContain("Welcome to Small hours studio.");
  const room = host.querySelector('[data-testid="protected-room"]')!.parentElement!;
  expect(room.getAttribute("aria-hidden")).toBe("true");
  expect(room.hasAttribute("inert")).toBe(true);

  await render({ ...props, roomReady: true });
  expect(stage()).toBe("covered");
  expect(onCovered).toHaveBeenCalledTimes(1);
  await advance(160);
  expect(stage()).toBe("revealing");
  expect(room.getAttribute("aria-hidden")).toBe("false");
  expect(host.textContent).not.toContain("Welcome to Small hours studio.");
  await advance(720);
  expect(stage()).toBe("room");
  expect(host.textContent).toContain("Welcome to Small hours studio.");
  expect(onEntered).toHaveBeenCalledTimes(1);
  await render({ ...props, roomReady: true });
  await advance(10_000);
  expect(onCovered).toHaveBeenCalledTimes(1);
  expect(onEntered).toHaveBeenCalledTimes(1);
});

it("renders the real access slot instead of simulated verification copy", async () => {
  const onCovered = vi.fn(); const onEntered = vi.fn();
  await render({ initialStage: "access", roomReady: false, onCovered, onEntered,
    accessContent: h("form", { "aria-label": "Real invitation authentication" }, h("label", null, "Verification code")),
  });
  expect(stage()).toBe("access");
  expect(host.querySelector('form[aria-label="Real invitation authentication"]')).not.toBeNull();
  expect(host.textContent).toContain("Verification code");
  expect(host.textContent).not.toContain("Motion preview");
  expect(host.textContent).not.toContain("No email is sent");
  expect(host.querySelector('input[aria-label="Email address"]')).toBeNull();
  await advance(10_000);
  expect(stage()).toBe("access");
  expect(onCovered).not.toHaveBeenCalled();
  expect(onEntered).not.toHaveBeenCalled();
});
