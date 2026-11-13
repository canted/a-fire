import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useStoryAudioFile } from "../useStoryAudioFile";
import { storyAudioSources } from "./storyAudioSources";

type Track = { id: string; title: string; playbackUrl: string; downloadUrl: string; durationMs: number };
type Session = {
  currentTrack: Track | null;
  currentTime: number;
  isPlaying: boolean;
  isLoading: boolean;
  error?: string;
  clearTrack: () => void;
  togglePlayback: () => void;
  playTrack: (track: Track) => void;
  seekTo: (seconds: number) => void;
};
const Context = createContext<Session | null>(null);
/** The whole lab shares the existing real-audio Storybook transport, including recording comparisons. */
export function WaveformLabSession({ children }: { children: ReactNode }) {
  const [track, setTrack] = useState<Track | null>(null);
  const pending = useRef(false);
  const playback = useStoryAudioFile({ id: track?.id ?? "idle", title: track?.title ?? "", url: track?.playbackUrl ?? storyAudioSources[0].url, duration: (track?.durationMs ?? 0) / 1000 });
  useEffect(() => {
    if (track && pending.current) {
      pending.current = false;
      void playback.play(track.id);
    }
  }, [track]);
  return <Context.Provider value={{
    currentTrack: track, currentTime: track ? playback.position : 0,
    isPlaying: Boolean(track) && playback.playing, isLoading: playback.loading, error: playback.error,
    clearTrack: () => { pending.current = false; playback.close(); setTrack(null); },
    togglePlayback: playback.toggle, seekTo: playback.seek,
    playTrack: next => { playback.pause(); pending.current = true; setTrack(next); },
  }}>{children}</Context.Provider>;
}
export function useAudioPlayer() {
  const session = useContext(Context);
  if (!session) throw new Error("WaveformLabSession missing");
  return session;
}
