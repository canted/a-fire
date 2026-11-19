import { afterEach, expect, it, vi } from "vitest";
import type { Root } from "react-dom/client";
vi.mock("../../../../frontend/src/components/Icon", () => ({ Icon: () => null }));
vi.mock("../../../../frontend/src/components/UserAvatar", () => ({ UserAvatar: () => null }));
vi.mock("../../../../frontend/src/features/rooms/RoomIdentityChip", () => ({ RoomIdentityChip: () => null }));
vi.mock("../../../../frontend/node_modules/react-native", async () => import(String("../../../../frontend/node_modules/react-native-web")));
vi.mock("../../../../frontend/src/features/content/useMentionComposerText", async () => import("../../../../frontend/src/features/content/useMentionComposerText.web"));
vi.mock("../../../../frontend/src/components/Button", async () => {
  const { createElement: h } = await import(String("../../../../frontend/node_modules/react/index.js"));
  return { Button: ({children, onPress, accessibilityLabel}: any) => h("button", {onClick: onPress, "aria-label": accessibilityLabel}, children) };
});
const { createElement: h, act, useRef, useSyncExternalStore } = await import(String("../../../../frontend/node_modules/react/index.js"));
const { createRoot } = await import(String("../../../../frontend/node_modules/react-dom/client.js"));
const { MentionComposerInput } = await import("../../../../frontend/src/features/content/MentionComposerInput");
const { scopedDrafts } = await import("../../../../frontend/src/lib/scopedDrafts");
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
let root: Root, host: HTMLDivElement;
afterEach(async () => { await act(async () => root?.unmount()); host?.remove(); });

async function render(text: string, targets: any[] = []) {
  const store = scopedDrafts({}, () => ({text, mentions: [], revision: 0, composerHeight: 44}));
  const update = (change: any) => {
    const current = store.read("reply");
    store.write("reply", {...current, ...(typeof change === "function" ? change(current) : change)});
  };
  function Harness() {
    const value = useSyncExternalStore((listener: () => void) => store.subscribe("reply", listener), () => store.read("reply"));
    const input = useRef(null);
    return h(MentionComposerInput, {input, draft: {...value, update} as any,
      mentions: {data: {targets}} as any, title: "Room", disabled: false,
      placeholder: "Reply", onSend: async () => {}});
  }
  host = document.createElement("div"); document.body.append(host); root = createRoot(host);
  await act(async () => root.render(h(Harness)));
  return {field: host.querySelector("textarea")!, update, store};
}

async function insert(field: HTMLTextAreaElement, position: number, text: string) {
  const next = field.value.slice(0, position) + text + field.value.slice(position);
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(field, next);
    field.setSelectionRange(position + text.length, position + text.length);
    field.dispatchEvent(new Event("input", {bubbles: true}));
  });
}

it("keeps successive insertions in the middle of a controlled reply instead of moving to the end", async () => {
  const {field, store} = await render("The room is quiet.");
  field.focus(); field.setSelectionRange(4, 4);
  await insert(field, 4, "s");
  expect(field.selectionStart).toBe(5);
  await insert(field, field.selectionStart, "mall ");
  expect(field.value).toBe("The small room is quiet.");
  expect(field.selectionStart).toBe(10);
  expect(store.read("reply").text).toBe(field.value);
});

it("still projects an external draft clear into the web input", async () => {
  const {field, update} = await render("Unsent draft");
  await act(async () => update({text: "", mentions: []}));
  expect(field.value).toBe("");
});

it("keeps the caret when typing changes the composer content size", async () => {
  const {field, store} = await render("The room is quiet.");
  field.focus(); field.setSelectionRange(4, 4);
  Object.defineProperty(field, "scrollHeight", {configurable: true, value: 70});
  await insert(field, 4, "s");
  expect(field.selectionStart).toBe(5);
  await insert(field, field.selectionStart, "mall ");
  expect(field.value).toBe("The small room is quiet.");
  expect(store.read("reply").composerHeight).toBe(70);
});

it("does not replay stale draft text when another store update arrives before the input event", async () => {
  const {field, update, store} = await render("The room is quiet.");
  const { flushSync } = await import(String("../../../../frontend/node_modules/react-dom/index.js"));
  field.focus();
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(field, "The sroom is quiet.");
    field.setSelectionRange(5, 5);
    flushSync(() => update({composerHeight: 70}));
    expect(field.value).toBe("The sroom is quiet.");
    expect(field.selectionStart).toBe(5);
    field.dispatchEvent(new Event("input", {bubbles: true}));
  });
  await insert(field, field.selectionStart, "mall ");
  expect(field.value).toBe("The small room is quiet.");
  expect(store.read("reply").text).toBe(field.value);
});

it("projects a mention inserted in the middle and releases its cursor for typing", async () => {
  const {field} = await render("@Al room", [{id: "user:1", targetType: "user", targetId: "1", label: "Alice", subtitle: null}]);
  await act(async () => {
    field.focus();
    field.setSelectionRange(3, 3);
    document.dispatchEvent(new Event("selectionchange", {bubbles: true}));
  });
  const mention = host.querySelector<HTMLButtonElement>('[aria-label="Mention Alice"]')!;
  expect(mention).not.toBeNull();
  await act(async () => mention.click());
  expect(field.value).toBe("@Alice  room");
  expect(field.selectionStart).toBe(7);
  await insert(field, 7, "quiet");
  expect(field.value).toBe("@Alice quiet room");
});

it("restores an external draft without remounting the input", async () => {
  const {field, update} = await render("");
  await act(async () => update({text: "Restored reply"}));
  expect(field.value).toBe("Restored reply");
  await insert(field, 9, "small ");
  expect(field.value).toBe("Restored small reply");
});
