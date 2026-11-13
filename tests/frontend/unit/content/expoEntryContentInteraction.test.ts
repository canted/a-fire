import { afterEach, expect, it, vi } from "vitest";
import type { Root } from "react-dom/client";
vi.mock("../../../../frontend/node_modules/react-native", async () => {
  const path = "../../../../frontend/node_modules/react/index.js";
  const { createElement: h, useEffect } = await import(path);
  return { Platform: { OS: "web" }, StyleSheet: { create: (value: unknown) => value },
    View: ({ children, onLayout }: any) => { useEffect(() => { onLayout?.({ nativeEvent: { layout: { width: 400 } } }); }, []); return h("div", null, children); },
    Text: ({ children, numberOfLines }: any) => h("span", { "data-preview-lines": numberOfLines }, children),
  };
});
vi.mock("../../../../frontend/src/components/Button", async () => {
  const path = "../../../../frontend/node_modules/react/index.js"; const { createElement: h } = await import(path);
  return { Button: ({ children, onPress, accessibilityLabel }: any) => h("button", { onClick: onPress, "aria-label": accessibilityLabel }, children) };
});
vi.mock("../../../../frontend/src/components/Icon", async () => {
  const { createElement: h } = await import(String("../../../../frontend/node_modules/react/index.js"));
  return { Icon: ({ name }: any) => h("span", { "data-icon": name }) };
});
vi.mock("../../../../frontend/src/components/UserIdentity", () => ({ UserIdentityName: ({ username }: any) => username }));
vi.mock("../../../../frontend/src/features/content/DocumentMedia", async () => {
  const path = "../../../../frontend/node_modules/react/index.js"; const { createElement: h } = await import(path);
  return { DocumentMedia: ({ previewOnly, onOpen }: any) => previewOnly ? h("span", null, "Audio preview") : h("div", null,
    h("button", { onClick: playback.play }, "Play audio"),
    onOpen ? h("button", { "aria-label": "Open audio in media viewer", onClick: onOpen }, "Open waveform") : null) };
});
vi.mock("../../../../frontend/src/features/content/DocumentContent", async () => {
  const path = "../../../../frontend/node_modules/react/index.js"; const { createElement: h } = await import(path);
  return { DocumentContent: ({ interactive }: any) => interactive ? h("a", { href: "https://example.test" }, "Body link") : h("span", null, "Body preview") };
});
vi.mock("../../../../frontend/src/features/content/EntryMediaViewer", async () => {
  const path = "../../../../frontend/node_modules/react/index.js"; const { createElement: h } = await import(path);
  return { EntryMediaViewer: ({ mediaIndex }: any) => h("section", { "data-media-index": mediaIndex }, "Media viewer") };
});
vi.mock("../../../../frontend/src/features/content/LinkPreviewCard", () => ({ EntryLinkPreviewTile: () => null }));
const playback = vi.hoisted(() => ({ play: vi.fn() }));
const expo = "../../../../frontend";
const { act, createElement } = await import(`${expo}/node_modules/react/index.js`) as typeof import("react");
const { createRoot } = await import(`${expo}/node_modules/react-dom/client.js`) as typeof import("react-dom/client");
const { EntryContent } = await import(`${expo}/src/features/content/EntryContent.tsx`);
let root: Root | undefined;
afterEach(async () => { if (root) await act(async () => root!.unmount()); root = undefined; vi.clearAllMocks(); });
const audio = { type: "audio", attrs: { audioAssetId: 12 } };
const entry = { format: "mixed_media", format_data: {}, content: { type: "doc", content: [audio, { type: "paragraph", content: [{ type: "text", text: "Body" }] }] } };
async function render(props: Record<string, unknown>) {
  const container = document.createElement("div"); root = createRoot(container);
  await act(async () => root!.render(createElement(EntryContent, { entry, ...props })));
  return container;
}
it("separates direct audio playback, waveform opening and entry opening without nested controls", async () => {
  const openMedia = vi.fn(), openEntry = vi.fn();
  const container = await render({ onMediaOpen: openMedia, onOpen: openEntry });
  expect(container.querySelector("button button, button a")).toBeNull();
  expect(container.textContent).toContain("Play audio");
  await act(async () => Array.from(container.querySelectorAll('button')).find(button => button.textContent === 'Play audio')!.click());
  expect(playback.play).toHaveBeenCalledOnce();
  expect(openMedia).not.toHaveBeenCalled();
  expect(openEntry).not.toHaveBeenCalled();
  await act(async () => (container.querySelector('[aria-label="Open audio in media viewer"]') as HTMLButtonElement).click());
  expect(openMedia).toHaveBeenCalledExactlyOnceWith(0);
  expect(openEntry).not.toHaveBeenCalled();
});
it("retains direct playback and document links outside clickable previews", async () => {
  const container = await render({});
  expect(container.textContent).toContain("Play audio");
  expect(container.querySelector("a")?.textContent).toBe("Body link");
});
it("does not use a parent entry's media indexes for an attached feedback recording", async () => {
  const openMedia = vi.fn();
  const container = await render({ entry: { ...entry, content: { type: "doc", content: [] }, shared_feedback: [{ source_reply_id: 9, author_name: "Reviewer", content: { type: "doc", content: [audio] } }] }, onMediaOpen: openMedia });
  expect(container.textContent).toContain("Play audio");
  await act(async () => (container.querySelector('[aria-label="Open audio in media viewer"]') as HTMLButtonElement).click());
  expect(openMedia).not.toHaveBeenCalled();
  expect(container.querySelector('[data-media-index="0"]')).not.toBeNull();
});

it.each(["", "   ", "\n\t", "\u00a0\u200b"])("omits blank copy buttons for whitespace-only text %j", async (text) => {
  const container = await render({ entry: { ...entry, format_data: { title: text }, content: { type: "doc", content: [audio, { type: "paragraph", content: [{ type: "text", text }] }] } }, onOpen: vi.fn(), onMediaOpen: vi.fn() });
  expect(container.querySelectorAll("button")).toHaveLength(2);
  expect(container.querySelector('[aria-label="Open audio in media viewer"]')).not.toBeNull();
  expect(container.textContent).not.toContain("Body preview");
});
it.each(["mention", "file", "horizontalRule", "audioTimestamp"])("preserves meaningful non-text %s nodes", async (type) => {
  const container = await render({ entry: { ...entry, content: { type: "doc", content: [{ type: "paragraph", content: [{ type, attrs: { id: 1 } }] }] } }, onOpen: vi.fn() });
  expect(container.querySelectorAll("button")).toHaveLength(1);
});
it("does not leave an empty copy button when a media-only preview hides its text", async () => {
  const container = await render({ preview: true, previewLines: 0, onOpen: vi.fn(), onMediaOpen: vi.fn() });
  expect(container.querySelectorAll("button")).toHaveLength(2);
  expect(container.textContent).not.toContain('Body preview');
});

it('keeps whole-entry covers presentation-only', async () => {
  const container = await render({ interactive: false });
  expect(container.textContent).toContain('Audio preview');
  expect(container.querySelector('button, a')).toBeNull();
});

const image = { type: "image", attrs: { src: "/image.png", width: 1200, height: 800 } };
it.each([{}, { mediaOnly: true, onMediaRemove: vi.fn() }])("opens images in the shared viewer for entry replies and editing: %j", async (props) => {
  const container = await render({ ...props, entry: { ...entry, content: { type: "doc", content: [audio, image] } } });
  expect(container.querySelector("button button")).toBeNull();
  await act(async () => (container.querySelector('[aria-label="Open image 2"]') as HTMLButtonElement).click());
  expect(container.querySelector('[data-media-index="1"]')).not.toBeNull();
});
it.each([{ interactive: false }, { onOpen: vi.fn() }])("keeps image covers passive when entry navigation owns interaction: %j", async (props) => {
  const container = await render({ ...props, entry: { ...entry, content: { type: "doc", content: [image] } } });
  expect(container.querySelector('[aria-label="Open image 1"]')).toBeNull();
  expect(container.querySelector('[data-media-index]')).toBeNull();
});
it("keeps image removal separate from viewing while editing", async () => {
  const remove = vi.fn();
  const container = await render({ mediaOnly: true, onMediaRemove: remove, entry: { ...entry, content: { type: "doc", content: [image] } } });
  await act(async () => (container.querySelector('[aria-label="Remove image 1"]') as HTMLButtonElement).click());
  expect(remove).toHaveBeenCalledExactlyOnceWith(0);
  expect(container.querySelector('[data-media-index]')).toBeNull();
});

it.each([false, true])("uses the shared quote presentation for entry statements (preview=%s)", async preview => {
  const statement = "A statement with enough space to explain the work.";
  const container = await render({ preview, entry: { ...entry, room_statement: statement } });
  expect(container.querySelector('[data-icon="quotesFill"]')).not.toBeNull();
  const copy = [...container.querySelectorAll("span")].find(node => node.textContent === statement);
  expect(copy?.getAttribute("data-preview-lines")).toBe(preview ? "4" : null);
  expect(container.textContent).not.toContain("says");
});
it("omits empty artist statements", async () => {
  const container = await render({ entry: { ...entry, room_statement: "   " } });
  expect(container.querySelector('[data-icon="quotesFill"]')).toBeNull();
});
