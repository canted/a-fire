import { createContext, createElement, useContext, type ReactNode } from "react";
import realLinks from "../src/features/content/entryLinkPreviewFixtures.json";
import type { MediaAsset } from "../src/hooks/useMediaSource";
/** Layout-only audio metadata; no private bytes or playable source are loaded. */
export const audioPreviewAsset: MediaAsset = {
  id: 99001,
  title: "Agent-saved audio",
  processing_status: "ready",
  playback_url: "/storybook-audio-preview.wav",
  duration_ms: 169000,
  spectrum: {
    version: 3,
    status: "ready",
    peaks: Array.from({ length: 96 }, (_, index) =>
      Math.max(
        0.05,
        Math.sin((index / 95) * Math.PI) *
          (0.6 + 0.3 * Math.abs(Math.sin(index * 1.7))),
      ),
    ),
    bands: Array.from({ length: 96 }, (_, index) => [
      index / 95,
      0.4 + 0.3 * Math.sin(index / 9),
      1 - index / 95,
    ]),
  },
};
const MediaFixtures = createContext<MediaAsset[]>([]);
export function StoryMediaProvider({ assets, children }: { assets: MediaAsset[]; children: ReactNode }) {
  return createElement(MediaFixtures.Provider, { value: assets }, children);
}
const publicPreviewImages = new Set(
  realLinks.snapshots
    .flatMap((item) => [item.preview.image_url, item.preview.favicon_url])
    .filter(Boolean),
);
/** No authenticated media/network access from the isolated fixture gallery. */
export function useMediaSource(value?: string | null) {
  const assets = useContext(MediaFixtures);
  return {
    data:
      assets.some(asset => asset.playback_url === value) || publicPreviewImages.has(value ?? "") ||
      value === audioPreviewAsset.playback_url ||
      value?.startsWith("data:image/") ||
      ["/wall-study.jpg", "/wall-spunky.jpg", "/wall-cool.jpg"].includes(
        value ?? "",
      )
        ? { uri: value }
        : undefined,
    error: undefined,
    isLoading: false,
    mutate: async () => undefined,
  };
}

export function useMediaAsset(kind?: string, id?: unknown) {
  const assets = useContext(MediaFixtures);
  const custom = kind === "audio" ? assets.find(asset => asset.id === Number(id)) : undefined;
  return {
    data: custom ?? (
      kind === "audio" && Number(id) === audioPreviewAsset.id
        ? audioPreviewAsset
        : undefined),
    error: undefined,
    isLoading: false,
  };
}

/** Editor bridges may request fixture metadata; never authorize private media in stories. */
export async function fetchMediaAsset(kind: "audio" | "video", id: string): Promise<MediaAsset> {
  if (kind === "audio" && Number(id) === audioPreviewAsset.id) return audioPreviewAsset;
  throw new Error(`No ${kind} asset fixture for ${id}.`);
}
