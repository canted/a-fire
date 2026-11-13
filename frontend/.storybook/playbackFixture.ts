import type { useAudioPlayback as useProductionAudioPlayback } from "../src/hooks/useAudioPlayback";
import {
  createContext,
  createElement,
  useContext,
  type ReactNode,
} from "react";
type Playback = ReturnType<typeof useProductionAudioPlayback>;
const PlaybackContext = createContext<Playback | null>(null);
export function StoryAudioPlaybackProvider({
  children,
  value,
}: {
  children: ReactNode;
  value: Playback;
}) {
  return createElement(PlaybackContext.Provider, { value }, children);
}
const unavailable = () => {
  throw new Error(
    "Playback is not enabled in this isolated workspace preview.",
  );
};
/** Idle session only; real media acceptance remains in the application. */
export function useAudioPlayback(): ReturnType<
  typeof useProductionAudioPlayback
> {
  return (
    useContext(PlaybackContext) ?? {
      track: null,
      playing: false,
      loading: false,
      position: 0,
      duration: 0,
      play: unavailable,
      pause: unavailable,
      toggle: unavailable,
      close: unavailable,
      seek: unavailable,
    }
  );
}
