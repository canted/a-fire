import { createAudioSeekTransition } from "../src/lib/audioSeekTransition.web";
import type { AudioSeekTransition } from "../src/lib/audioSeekTransition.types";
import { useEffect, useRef, useState } from "react";
import type { useAudioPlayback } from "../src/hooks/useAudioPlayback";

type Playback = ReturnType<typeof useAudioPlayback>;
type AudioFixture = { id: string; title: string; url: string; duration: number };
/** Browser-only Storybook adapter. One real audio element owns playback and time. */
export function useStoryAudioFile(fixture: AudioFixture): Playback {
  const element = useRef<HTMLAudioElement | null>(null);
  const transition = useRef<AudioSeekTransition | null>(null);
  const [active, setActive] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>();
  const [position, setPosition] = useState(0);
  const [duration, setDuration] = useState(fixture.duration);
  useEffect(() => {
    const audio = new Audio(fixture.url);
    audio.preload = "metadata";
    element.current = audio;
    const transport = { media: audio, seekTo: async (seconds: number) => { audio.currentTime = seconds; setPosition(seconds); }, play: () => audio.play() };
    transition.current = createAudioSeekTransition(transport);
    const syncTime = () => setPosition(audio.currentTime);
    const onPlay = () => { setPlaying(true); setError(undefined); };
    const onPause = () => { setPlaying(false); syncTime(); };
    const onReady = () => { setLoading(false); if (Number.isFinite(audio.duration)) setDuration(audio.duration); };
    const onWaiting = () => setLoading(true);
    const onError = () => { setLoading(false); setPlaying(false); setError("The audio excerpt could not play. Try again."); };
    audio.addEventListener("play", onPlay);
    audio.addEventListener("pause", onPause);
    audio.addEventListener("ended", onPause);
    audio.addEventListener("seeked", syncTime);
    audio.addEventListener("loadedmetadata", onReady);
    audio.addEventListener("canplay", onReady);
    audio.addEventListener("waiting", onWaiting);
    audio.addEventListener("error", onError);
    return () => {
      audio.removeEventListener("play", onPlay);
      audio.removeEventListener("pause", onPause);
      audio.removeEventListener("ended", onPause);
      audio.removeEventListener("seeked", syncTime);
      audio.removeEventListener("loadedmetadata", onReady);
      audio.removeEventListener("canplay", onReady);
      audio.removeEventListener("waiting", onWaiting);
      audio.removeEventListener("error", onError);
      audio.pause();
      transition.current?.dispose(); transition.current = null;
      audio.removeAttribute("src");
      audio.load();
      element.current = null;
    };
  }, [fixture.url]);
  useEffect(() => {
    if (!playing) return;
    let frame: number;
    const tick = () => {
      if (element.current) setPosition(element.current.currentTime);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing]);
  const seek: Playback["seek"] = (seconds, options) => {
    const audio = element.current;
    if (!audio || !Number.isFinite(seconds)) return;
    if (options?.play) {
      transition.current?.prepare();
      void transition.current?.jump(Math.max(0, Math.min(duration, seconds)), { play: true, fade: true }).catch(() => setError("Could not seek. Try again."));
      return;
    }
    audio.currentTime = Math.max(0, Math.min(duration, seconds));
    setPosition(audio.currentTime);
  };
  const play: Playback["play"] = async (id, options) => {
    if (id !== fixture.id || !element.current) return;
    setActive(true);
    setError(undefined);
    if (options?.fadeIn && transition.current) {
      transition.current.prepare();
      try { await transition.current.jump(options.startAt ?? element.current.currentTime, { play: true, fade: true }); }
      catch { setError("Could not play this audio. Try again."); }
      return;
    }
    if (options?.startAt !== undefined) seek(options.startAt);
    try { await element.current.play(); }
    catch { setLoading(false); setError("The audio excerpt could not play. Try again."); }
  };
  return {
    targetId: active ? fixture.id : undefined,
    track: { id: fixture.id, title: fixture.title, playbackUrl: fixture.url, downloadUrl: fixture.url },
    playing, loading, error, position, duration,
    play, seek, pause: () => { element.current?.pause(); transition.current?.cancel(); },
    toggle: () => { if (element.current?.paused) void play(fixture.id); else element.current?.pause(); },
    close: () => { element.current?.pause(); transition.current?.cancel(); setActive(false); },
  };
}
