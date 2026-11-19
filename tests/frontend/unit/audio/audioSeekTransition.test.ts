import { afterEach, expect, it, vi } from 'vitest';
import { createAudioSeekTransition } from '../../../../frontend/src/lib/audioSeekTransition.web';
const ramps: number[][] = [], sets: number[][] = [];
function setup(paused = false) {
  vi.useFakeTimers(); vi.setSystemTime(0); ramps.length = 0; sets.length = 0;
  const gain = { value: 1, cancelScheduledValues: vi.fn(), setValueAtTime(value: number, time: number) { this.value = value; sets.push([value, time]); }, linearRampToValueAtTime: (value: number, time: number) => { ramps.push([value, time]); } };
  const connect = vi.fn(), disconnect = vi.fn();
  class Context {
    get currentTime() { return Date.now() / 1000; }
    destination = {};
    resume = async () => {};
    close = async () => {};
    createMediaElementSource = vi.fn(() => ({ connect, disconnect }));
    createGain = () => ({ gain, connect, disconnect });
  }
  vi.stubGlobal('AudioContext', Context);
  const media = new Audio(); Object.defineProperty(media, 'paused', { value: paused });
  const player = { media, seekTo: vi.fn(async (_seconds: number) => {}), play: vi.fn() };
  return { player, transition: createAudioSeekTransition(player), gain };
}
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
it('schedules five-millisecond gain ramps around seeking the existing player and resumes it', async () => {
  const { player, transition } = setup();
  const jump = transition.jump(12, { play: true, fade: true });
  await vi.advanceTimersByTimeAsync(4);
  expect(player.seekTo).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1); await jump;
  expect(player.seekTo).toHaveBeenCalledWith(12);
  expect(player.play).toHaveBeenCalledOnce();
  expect(ramps).toEqual([[0, 0.005], [1, 0.01]]);
  transition.dispose();
});
it('starts a paused source at zero gain, then fades it in', async () => {
  const { player, transition } = setup(true);
  await transition.jump(8, { play: true, fade: true });
  expect(player.play).toHaveBeenCalledOnce();
  expect(sets).toContainEqual([0, 0]);
  expect(ramps).toEqual([[1, 0.005]]);
  transition.dispose();
});
it('cancels a pending jump on pause without resurrecting playback', async () => {
  const { player, transition } = setup();
  const jump = transition.jump(12, { play: true, fade: true });
  await vi.advanceTimersByTimeAsync(1); transition.cancel();
  await vi.advanceTimersByTimeAsync(10); await jump;
  expect(player.seekTo).not.toHaveBeenCalled(); expect(player.play).not.toHaveBeenCalled();
  transition.dispose();
});
it('lets the latest rapid tap win and restores gain if seeking fails', async () => {
  const { player, transition, gain } = setup();
  const first = transition.jump(5, { play: true, fade: true });
  await vi.advanceTimersByTimeAsync(1);
  const second = transition.jump(10, { play: true, fade: true });
  await vi.advanceTimersByTimeAsync(10); await Promise.all([first, second]);
  expect(player.seekTo).toHaveBeenCalledTimes(1); expect(player.seekTo).toHaveBeenCalledWith(10);
  player.seekTo.mockRejectedValueOnce(new Error('seek failed'));
  const failure = expect(transition.jump(15, { play: true, fade: true })).rejects.toThrow('seek failed');
  await vi.advanceTimersByTimeAsync(5); await failure;
  expect(gain.value).toBe(1);
  transition.dispose();
});

it('fades back in when Safari advances audio without a seeked event', async () => {
  const { player, transition } = setup();
  Object.defineProperty(player.media, 'seeking', { get: () => true });
  Object.defineProperty(player.media, 'readyState', { get: () => 4 });
  player.seekTo.mockImplementationOnce(async seconds => { player.media.currentTime = seconds + 0.01; });
  const jump = transition.jump(12, { play: true, fade: true });
  await vi.advanceTimersByTimeAsync(5); await jump;
  expect(ramps.map(ramp => ramp[0])).toEqual([0, 1]);
  expect(vi.getTimerCount()).toBe(0);
  transition.dispose();
});
