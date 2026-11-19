import { afterEach, expect, it, vi } from "vitest";
import type { Root } from "react-dom/client";
const playback = vi.hoisted(() => ({
  targetId: null as string | null,
  playing: false,
  position: 0,
  duration: 169,
  play: vi.fn(),
  pause: vi.fn(),
  seek: vi.fn(),
}));

vi.mock("../../../../frontend/node_modules/react-native", () => {
  const flatten = (style: unknown): Record<string, unknown> =>
    Array.isArray(style)
      ? Object.assign({}, ...style.map(flatten))
      : style && typeof style === "object"
        ? { ...style }
        : {};
  return {
    Platform: { OS: "web" },
    PixelRatio: { roundToNearestPixel: Math.round },
    StyleSheet: { create: (styles: unknown) => styles, flatten },
    View: ({ children, style, ...props }: any) =>
      createElement(
        "div",
        { style: flatten(style), "aria-hidden": props["aria-hidden"] },
        children,
      ),
    Text: ({ children, style }: any) =>
      createElement("span", { style: flatten(style) }, children),
    Pressable: ({ children, style, onPress, accessibilityLabel }: any) =>
      createElement(
        "button",
        {
          style: flatten(style),
          onClick: onPress,
          "aria-label": accessibilityLabel,
        },
        children,
      ),
  };
});
vi.mock("../../../../frontend/src/hooks/useReducedMotion", () => ({ useReducedMotion: () => false }));
vi.mock("../../../../frontend/src/features/content/AudioTimelineViewport", () => ({ AudioTimelineViewport: ({ children, onSeek, disabled }: any) => createElement('div', { 'data-timeline-disabled': String(disabled) }, createElement('button', { 'aria-label': 'Test seek', disabled, onClick: () => onSeek(42) }), children(800)) }));
vi.mock("../../../../frontend/node_modules/expo", () => ({
  useEvent: vi.fn(),
}));
vi.mock("../../../../frontend/node_modules/expo-video", () => ({
  useVideoPlayer: vi.fn(),
  VideoView: () => null,
}));
vi.mock("../../../../frontend/src/hooks/useAudioPlayback", () => ({
  useAudioPlayback: () => playback,
}));
vi.mock("../../../../frontend/src/hooks/useAudioSeekControl", () => ({
  useAudioSeekControl: () => ({}),
}));
vi.mock("../../../../frontend/src/hooks/useRecordingPreview", () => ({
  useRecordingPreview: () => undefined,
}));
vi.mock("../../../../frontend/src/hooks/useAudioSpectrum", () => ({
  useAudioSpectrum: () => ({ data: undefined }),
}));
vi.mock("../../../../frontend/src/hooks/useMediaPlayback", () => ({
  useMediaPlayback: vi.fn(),
}));
vi.mock("../../../../frontend/src/hooks/useMediaSource", () => ({
  useMediaAsset: () => ({
    data: { id: 1, processing_status: "processing", duration_ms: 169000 },
  }),
  useMediaSource: () => ({ data: undefined }),
}));
vi.mock("../../../../frontend/src/hooks/useFileDownload", () => ({
  useFileDownload: vi.fn(),
}));
vi.mock("../../../../frontend/src/hooks/useRoomNavigation", () => ({
  useRoomNavigation: () => ({}),
}));
vi.mock("../../../../frontend/src/hooks/useMessageGestureBoundary", () => ({
  useMessageGestureBoundary: () => undefined,
}));
vi.mock("../../../../frontend/src/components/AppImage", () => ({
  AppImage: () => null,
}));
vi.mock("../../../../frontend/src/components/Icon", () => ({
  Icon: ({ name }: { name: string }) =>
    createElement("svg", { "data-icon": name }),
}));
vi.mock("../../../../frontend/src/features/content/AudioWaveform", () => ({
  AudioWaveform: ({ progress }: { progress?: number }) => createElement("div", { "data-waveform": true, "data-progress": progress }),
}));
const expo = "../../../../frontend";
const { act, createElement } = (await import(
  `${expo}/node_modules/react/index.js`
)) as typeof import("react");
const { createRoot } = (await import(
  `${expo}/node_modules/react-dom/client.js`
)) as typeof import("react-dom/client");
const { AudioMedia } = await import(
  `${expo}/src/features/content/MediaPlayers.tsx`
);
const { DocumentMedia } = await import(
  `${expo}/src/features/content/DocumentMedia.tsx`
);
let root: Root | undefined;
afterEach(async () => {
  if (root) await act(async () => root?.unmount());
  root = undefined;
  playback.targetId = null;
  playback.playing = false;
  playback.position = 0;
  playback.duration = 169;
  vi.clearAllMocks();
});

it("plays or pauses independently of the waveform viewer action", async () => {
  const container = document.createElement("div");
  root = createRoot(container);
  const onOpen = vi.fn();
  const props = {
    asset: { id: 1, processing_status: "ready", duration_ms: 169000 },
    source: { uri: "/audio" },
    audioNodeId: "source-node",
    tiled: true,
    onOpen,
  };
  await act(async () => root!.render(createElement(AudioMedia, props)));
  const buttons = () => Array.from(container.querySelectorAll("button"));
  expect(buttons()).toHaveLength(2);
  expect(container.querySelector("button button")).toBeNull();
  await act(async () =>
    buttons()
      .find((e) => e.getAttribute("aria-label") === "Play audio")!
      .click(),
  );
  expect(playback.play).toHaveBeenCalledWith("1", {
    startAt: undefined,
    audioNodeId: "source-node",
  });
  expect(onOpen).not.toHaveBeenCalled();
  await act(async () =>
    buttons()
      .find(
        (e) => e.getAttribute("aria-label") === "Open audio in media viewer",
      )!
      .click(),
  );
  expect(onOpen).toHaveBeenCalledOnce();
  expect(playback.play).toHaveBeenCalledOnce();
  playback.targetId = "1";
  playback.playing = true;
  await act(async () => root!.render(createElement(AudioMedia, props)));
  await act(async () =>
    buttons()
      .find((e) => e.getAttribute("aria-label") === "Pause audio")!
      .click(),
  );
  expect(playback.pause).toHaveBeenCalledOnce();
  expect(onOpen).toHaveBeenCalledOnce();
});

it("keeps the preview play cue and duration in the same top-left row without a nested playback button", async () => {
  const container = document.createElement("div");
  root = createRoot(container);
  const props = {
    asset: { id: 1, processing_status: "ready", duration_ms: 169000 },
    source: { uri: "/audio" },
    tiled: true,
  };
  await act(async () =>
    root!.render(createElement(AudioMedia, { ...props, previewOnly: true })),
  );
  const cue = container.querySelector('[data-icon="play"]')!;
  const time = Array.from(container.querySelectorAll("span")).find(
    (e) => e.textContent === "2:49",
  )!;
  expect(cue.parentElement!.parentElement).toBe(time.parentElement!.parentElement);
  expect(time.parentElement!.parentElement!.style.top).toBe("8px");
  expect(time.parentElement!.parentElement!.style.left).toBe("8px");
  expect(time.style.bottom).toBe("");
  expect(container.querySelectorAll("button")).toHaveLength(0);
  expect(cue.parentElement!.getAttribute("aria-hidden")).toBe("true");
  expect(container.querySelector("[data-waveform]")).not.toBeNull();

  await act(async () => root!.render(createElement(AudioMedia, props)));
  expect(container.querySelectorAll("button")).toHaveLength(1);
  expect(container.querySelector("button")!.getAttribute("aria-label")).toBe(
    "Play audio",
  );
  const interactiveTime = Array.from(container.querySelectorAll("span")).find(
    (e) => e.textContent === "2:49",
  )!;
  expect(interactiveTime.parentElement!.parentElement!.style.top).toBe("8px");
});

it("does not nest a loading playback button inside a clickable document preview", async () => {
  const container = document.createElement("div");
  root = createRoot(container);
  await act(async () =>
    root!.render(
      createElement(
        "button",
        { "aria-label": "Open audio" },
        createElement(DocumentMedia, {
          node: { type: "audio", attrs: { audioAssetId: 1 } },
          tiled: true,
          previewOnly: true,
        }),
      ),
    ),
  );
  expect(container.querySelectorAll("button")).toHaveLength(1);
  expect(container.querySelector('[data-icon="play"]')).not.toBeNull();
  expect(container.textContent).toContain("2:49");
});

it('hides an untouched tile playhead but keeps the viewer playhead available', async () => {
  const container = document.createElement('div');
  root = createRoot(container);
  const props = { asset: { id: 1, processing_status: 'ready', duration_ms: 169000 }, source: { uri: '/audio' }, tiled: true };
  const progress = () => container.querySelector('[data-waveform]')!.getAttribute('data-progress');
  await act(async () => root!.render(createElement(AudioMedia, props)));
  expect(progress()).toBeNull();
  playback.targetId = '1';
  await act(async () => root!.render(createElement(AudioMedia, props)));
  expect(progress()).toBeNull();
  playback.playing = true;
  await act(async () => root!.render(createElement(AudioMedia, props)));
  expect(progress()).toBe('0');
  playback.playing = false; playback.position = 42.25;
  await act(async () => root!.render(createElement(AudioMedia, props)));
  expect(progress()).toBe('0.25');
  playback.targetId = null; playback.position = 0;
  await act(async () => root!.render(createElement(AudioMedia, { ...props, tiled: false, expanded: true })));
  expect(progress()).toBeNull();
  expect(container.querySelector('[style*="left: 50%"]')).not.toBeNull();
});


it('retains the entry playback context independently of the asset storage source', async () => {
  const { DocumentEntryContext } = await import('../../../../frontend/src/features/content/DocumentContext');
  const container = document.createElement('div'); root = createRoot(container);
  await act(async () => root!.render(createElement(DocumentEntryContext.Provider, { value: 42 }, createElement(AudioMedia, {
    asset: { id: 1, processing_status: 'ready', duration_ms: 169000 }, source: { uri: '/audio' },
  }))));
  await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="Play audio"]')!.click());
  expect(playback.play).toHaveBeenCalledWith('1', expect.objectContaining({ entryId: 42 }));
});

it('holds the first paused seek locally until explicit play', async () => {
  const container = document.createElement('div'); root = createRoot(container);
  await act(async () => root!.render(createElement(AudioMedia, {
    asset: { id: 1, processing_status: 'ready', duration_ms: 169000 }, source: { uri: '/audio' }, expanded: true, seconds: 12,
  })));
  await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="Test seek"]')!.click());
  expect(playback.play).not.toHaveBeenCalled(); expect(playback.seek).not.toHaveBeenCalled();
  expect(container.textContent).toContain('0:42');
  await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="Play audio"]')!.click());
  expect(playback.play).toHaveBeenCalledWith('1', expect.objectContaining({ startAt: 42 }));
});

it('disables the timeline while the current track plays', async () => {
  const container = document.createElement('div'); root = createRoot(container); playback.targetId = '1'; playback.playing = true;
  await act(async () => root!.render(createElement(AudioMedia, {
    asset: { id: 1, processing_status: 'ready', duration_ms: 169000 }, source: { uri: '/audio' }, expanded: true,
  })));
  expect(container.querySelector('[data-timeline-disabled]')?.getAttribute('data-timeline-disabled')).toBe('true');
  expect(container.querySelector<HTMLButtonElement>('[aria-label="Test seek"]')!.disabled).toBe(true);
});

it('keeps an already selected paused track paused while seeking and resumes at that position', async () => {
  const container = document.createElement('div'); root = createRoot(container); playback.targetId = '1'; playback.position = 10;
  const props = { asset: { id: 1, processing_status: 'ready', duration_ms: 169000 }, source: { uri: '/audio' }, expanded: true, seconds: 12 };
  await act(async () => root!.render(createElement(AudioMedia, props)));
  await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="Test seek"]')!.click());
  expect(playback.seek).toHaveBeenCalledWith(42); expect(playback.play).not.toHaveBeenCalled();
  playback.position = 42;
  await act(async () => root!.render(createElement(AudioMedia, props)));
  await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="Play audio"]')!.click());
  expect(playback.play).toHaveBeenCalledWith('1', expect.objectContaining({ startAt: 42 }));
});

it('uses known asset duration while selected playback metadata is not loaded', async () => {
  const container = document.createElement('div'); root = createRoot(container);
  playback.targetId = '1'; playback.duration = 0;
  await act(async () => root!.render(createElement(AudioMedia, {
    asset: { id: 1, processing_status: 'ready', duration_ms: 169000 }, source: { uri: '/audio' }, expanded: true,
  })));
  await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="Test seek"]')!.click());
  expect(playback.seek).toHaveBeenCalledWith(42);
  expect(playback.play).not.toHaveBeenCalled();
});
