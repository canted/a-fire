import type { AudioSeekPlayer, AudioSeekTransition } from "./audioSeekTransition.types";
/** Native keeps its existing transport; sample-accurate browser gain belongs in the web adapter. */
export function createAudioSeekTransition(player: AudioSeekPlayer): AudioSeekTransition {
  let generation = 0;
  const cancel = () => { generation++; };
  return { prepare() {}, cancel, dispose: cancel, async jump(seconds, options) {
    const current = ++generation;
    await player.seekTo(seconds);
    if (current === generation && options?.play) await player.play();
  } };
}
