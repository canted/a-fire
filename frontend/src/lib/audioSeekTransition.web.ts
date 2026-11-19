import type { AudioSeekPlayer, AudioSeekTransition } from "./audioSeekTransition.types";
const FADE_SECONDS = 0.005;
/** Add gain to the existing Expo session transport, never a second audio player. */
export function createAudioSeekTransition(player: AudioSeekPlayer): AudioSeekTransition {
  let context: AudioContext | undefined;
  let graph: { media: HTMLMediaElement; source: MediaElementAudioSourceNode; gain: GainNode } | undefined;
  let pending: AbortController | undefined;
  const getContext = () => context ??= new AudioContext();
  const prepare = () => { void getContext().resume().catch(() => {}); };
  const bind = () => {
    // expo-audio 57's web player keeps its element in `media`. Isolate this
    // SDK bridge here; browser integration tests cover it when upgrading Expo.
    const media: unknown = Reflect.get(player, "media");
    if (!(media instanceof HTMLMediaElement)) throw new Error("Audio transition unavailable.");
    if (graph?.media === media) return graph;
    graph?.source.disconnect(); graph?.gain.disconnect();
    const engine = getContext(), source = engine.createMediaElementSource(media), gain = engine.createGain();
    source.connect(gain); gain.connect(engine.destination);
    graph = { media, source, gain };
    return graph;
  };
  const cancel = () => {
    pending?.abort(); pending = undefined;
    if (graph && context) {
      graph.gain.gain.cancelScheduledValues(context.currentTime);
      graph.gain.gain.setValueAtTime(1, context.currentTime);
    }
  };
  return { prepare, cancel, dispose() {
    cancel(); graph?.source.disconnect(); graph?.gain.disconnect();
    if (context) void context.close().catch(() => {});
  }, async jump(seconds, options) {
    pending?.abort();
    const request = new AbortController(); pending = request;
    const current = () => pending === request && !request.signal.aborted;
    const audio = options?.fade ? bind() : undefined;
    if (audio) {
      const engine = getContext(); await engine.resume();
      if (!current()) return;
      const now = engine.currentTime, level = audio.gain.gain.value;
      audio.gain.gain.cancelScheduledValues(now);
      audio.gain.gain.setValueAtTime(level, now);
      if (!audio.media.paused) {
        audio.gain.gain.linearRampToValueAtTime(0, now + FADE_SECONDS);
        await new Promise<void>(resolve => setTimeout(resolve, FADE_SECONDS * 1000));
      } else audio.gain.gain.setValueAtTime(0, now);
    } else if (graph && context) {
      graph.gain.gain.cancelScheduledValues(context.currentTime);
      graph.gain.gain.setValueAtTime(1, context.currentTime);
    }
    if (!current()) return;
    try {
      // Subscribe before setting currentTime: Safari can finish a cached seek
      // before the seekTo promise's continuation runs. Advancing audio is also
      // a readiness signal when the browser misses a seeked notification.
      let arm = () => {}, cleanup = () => {};
      const ready = audio ? new Promise<void>(resolve => {
        let armed = false, settled = false, timer: ReturnType<typeof setTimeout> | undefined;
        const events = ["seeked", "canplay", "playing", "timeupdate", "error", "emptied"];
        const done = () => {
          if (settled) return; settled = true; clearTimeout(timer);
          for (const event of events) audio.media.removeEventListener(event, check);
          request.signal.removeEventListener("abort", done); resolve();
        };
        const check = () => {
          if (!armed || settled) return;
          clearTimeout(timer);
          if (!current() || audio.media.error || !audio.media.seeking ||
              (audio.media.readyState >= 3 && audio.media.currentTime > seconds + 0.005)) done();
          else timer = setTimeout(check, 5);
        };
        for (const event of events) audio.media.addEventListener(event, check);
        request.signal.addEventListener("abort", done, { once: true });
        arm = () => { armed = true; check(); }; cleanup = done;
      }) : undefined;
      try { const seeking = player.seekTo(seconds); arm(); await seeking; await ready; }
      finally { cleanup(); }
      if (!current()) return;
      if (options?.play) await player.play();
      if (!current()) return;
      if (audio && context) {
        const now = context.currentTime;
        audio.gain.gain.cancelScheduledValues(now); audio.gain.gain.setValueAtTime(0, now);
        audio.gain.gain.linearRampToValueAtTime(1, now + FADE_SECONDS);
      }
    } catch (error) { if (current()) { cancel(); throw error; } }
  } };
}
