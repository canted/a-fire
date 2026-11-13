import { afterEach, expect, it, vi } from "vitest";
import type { Root } from "react-dom/client";
vi.mock("../../../../frontend/node_modules/react-native", async () => {
  const {createElement: h} = await import(String("../../../../frontend/node_modules/react/index.js"));
  return {StyleSheet: {create: (value: unknown) => value, hairlineWidth: 1},
    View: ({children, onClick, ref}: any) => h("div", {onClick, ref}, children),
    Text: ({children}: any) => h("span", null, children)};
});
vi.mock("../../../../frontend/src/lib/contentInteraction", async () => import("../../../../frontend/src/lib/browserContentInteraction"));
vi.mock("../../../../frontend/src/features/home/homeProjectStyles", () => ({useEntryCardTreatment: () => "plain", entryCardStyles: {}}));
vi.mock("../../../../frontend/src/components/UserIdentity", () => ({UserIdentity: () => null, UserIdentityName: () => null}));
vi.mock("../../../../frontend/src/features/rooms/MessageGroup", () => ({AuthorStripe: () => null, SavedReplyPreview: () => null}));
vi.mock("../../../../frontend/src/components/PopupMenu", () => ({PopupMenu: () => null}));
vi.mock("../../../../frontend/src/components/Icon", () => ({Icon: () => null}));
vi.mock("../../../../frontend/src/components/Button", async () => {
  const {createElement: h} = await import(String("../../../../frontend/node_modules/react/index.js"));
  return {Button: ({children, onPress, accessibilityLabel}: any) => h("button", {onClick: onPress, "aria-label": accessibilityLabel}, children)};
});
vi.mock("../../../../frontend/src/features/rooms/MessageContent", async () => {
  const {createElement: h} = await import(String("../../../../frontend/node_modules/react/index.js"));
  return {ResponseSummary: ({onPress}: any) => h("button", {onClick: onPress}, "Replies")};
});
vi.mock("../../../../frontend/src/features/content/EntryContent", async () => {
  const {createElement: h} = await import(String("../../../../frontend/node_modules/react/index.js"));
  return {EntryContent: ({onMediaOpen}: any) => h("div", {"data-audio": true},
    h("span", {"data-duration": true}, "1:31"), h("button", null, "Play"),
    h("button", {onClick: onMediaOpen}, "Waveform"))};
});
const {createElement: h, act} = await import(String("../../../../frontend/node_modules/react/index.js"));
const {createRoot} = await import(String("../../../../frontend/node_modules/react-dom/client.js"));
const {WallMember} = await import("../../../../frontend/src/features/rooms/wall/WallMember");
Object.assign(globalThis, {IS_REACT_ACT_ENVIRONMENT: true});
let root: Root;
afterEach(async () => {await act(async () => root?.unmount());});

it("delegates the full card's non-control area while keeping Play and menu independent", async () => {
  const host = document.createElement("div"), open = vi.fn(), actions = vi.fn();
  const entry = {id: "1", project: "Song", date: "2026-11-09", dateLabel: "Nov 9", entry: {format: "mixed_media", content: {type: "doc", content: []}}};
  root = createRoot(host);
  await act(async () => root.render(h(WallMember, {artist: "Will", slots: [{kind: "entry", entry}] as any, onOpenEntry: open, onActions: actions})));
  expect(host.textContent).not.toContain("Nov 9");
  const menu = host.querySelector<HTMLButtonElement>('[aria-label="Actions for shared work"]')!;
  const footer = menu.parentElement!.parentElement!, card = footer.parentElement!;
  for (const target of [card, footer, host.querySelector('[data-audio]')!, host.querySelector('[data-duration]')!]) {
    await act(async () => target.dispatchEvent(new MouseEvent("click", {bubbles: true})));
  }
  expect(open).toHaveBeenCalledTimes(4);
  for (const label of ["Play", "Replies", "Waveform"]) {
    const button = [...host.querySelectorAll("button")].find(node => node.textContent === label)!;
    await act(async () => button.click());
  }
  expect(open).toHaveBeenCalledTimes(6);
  await act(async () => menu.click());
  expect(actions).toHaveBeenCalledTimes(1);
  expect(open).toHaveBeenCalledTimes(6);
  expect(card.closest("button")).toBeNull();
});

it("places another member's date inside the card footer beside replies", async () => {
  const host = document.createElement("div"), open = vi.fn();
  const entry = {id: "1", project: "", date: "2026-11-09", dateLabel: "Nov 9", entry: {format: "mixed_media", content: {type: "doc", content: []}}};
  root = createRoot(host);
  await act(async () => root.render(h(WallMember, {artist: "Maya", slots: [{kind: "entry", entry}] as any, onOpenEntry: open})));
  const replies = [...host.querySelectorAll("button")].find(node => node.textContent === "Replies")!;
  const footer = replies.parentElement!.parentElement!;
  expect(footer.textContent).toBe("Nov 9Replies");
  expect(host.textContent?.match(/Nov 9/g)).toHaveLength(1);
  await act(async () => [...footer.querySelectorAll("span")].find(node => node.textContent === "Nov 9")!.click());
  expect(open).toHaveBeenCalledOnce();
});
