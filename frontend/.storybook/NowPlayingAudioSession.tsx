import { useState, type ReactNode } from "react";
import { SWRConfig, unstable_serialize } from "swr";
import { StoryAudioPlaybackProvider } from "./playbackFixture";
import { StoryMediaProvider } from "./mediaFixture";
import { useStoryAudioFile } from "./useStoryAudioFile";
import analysis from "./nowPlayingAudioAnalysis.json";
import { AUDIO_SPECTRUM_VERSION, type AudioSpectrum } from "../../types/audio-spectrum";
import type { MediaAsset } from "../src/hooks/useMediaSource";
export const nowPlayingAsset: MediaAsset = { id: 99003, title: `${analysis.source.title} (excerpt)`, duration_ms: Math.round(analysis.duration * 1000),
  processing_status: "ready", playback_url: "/audio/ready-for-the-floor-excerpt.mp3", spectrum: analysis.spectrum as AudioSpectrum };
const audio = { id: String(nowPlayingAsset.id), title: nowPlayingAsset.title!, url: nowPlayingAsset.playback_url!, duration: analysis.duration };
/** Shared real-audio session for responsive toolbar demonstrations. */
export function NowPlayingAudioSession({ children, unavailable = false }: { children: ReactNode; unavailable?: boolean }) {
  const [cache] = useState(() => new Map());
  const playback = useStoryAudioFile(audio);
  const spectrum: AudioSpectrum = unavailable ? { version: AUDIO_SPECTRUM_VERSION, status: "unavailable" } : nowPlayingAsset.spectrum!;
  return <SWRConfig value={{ provider: () => cache, fallback: {
    [unstable_serialize(["audio-spectrum", AUDIO_SPECTRUM_VERSION, nowPlayingAsset.id])]: spectrum,
  }, isPaused: () => true, revalidateOnMount: false, revalidateOnFocus: false }}>
    <StoryMediaProvider assets={[{ ...nowPlayingAsset, spectrum }]}><StoryAudioPlaybackProvider value={playback}>{children}</StoryAudioPlaybackProvider></StoryMediaProvider>
  </SWRConfig>;
}
