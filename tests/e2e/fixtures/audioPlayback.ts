import type { Page } from '@playwright/test';

/** Observe the real browser player without depending on its compact/full presentation. */
export function observeAudioPlayback(page: Page) {
  return page.addInitScript(() => {
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      const state = window as unknown as { observedAudio?: HTMLMediaElement; observedAudioPlayers?: Set<HTMLMediaElement> };
      state.observedAudio = this;
      (state.observedAudioPlayers ??= new Set()).add(this);
      return play.call(this);
    };
  });
}
export function audioPlayback(page: Page) {
  return page.evaluate(() => {
    const state = window as unknown as { observedAudio?: HTMLMediaElement; observedAudioPlayers?: Set<HTMLMediaElement> };
    return { position: state.observedAudio?.currentTime ?? 0, paused: state.observedAudio?.paused ?? true,
      source: state.observedAudio?.currentSrc, players: state.observedAudioPlayers?.size ?? 0, playingPlayers: [...(state.observedAudioPlayers ?? [])].filter(player => !player.paused).length };
  });
}
