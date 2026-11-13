import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  query: { data: { processing_status: "ready", duration_ms: 52000 }, error: undefined as Error | undefined, mutate: vi.fn() },
  player: { targetId: undefined as string | undefined, playing: false, loading: false, error: undefined as string | undefined, duration: 0, position: 0, play: vi.fn(), pause: vi.fn() },
  read: vi.fn(), spectrum: vi.fn(),
}));
vi.mock('../../../../frontend/src/hooks/useMediaSource', () => ({ useMediaAsset: (...args: unknown[]) => { mocks.read(...args); return mocks.query; } }));
vi.mock('../../../../frontend/src/hooks/useAudioSpectrum', () => ({ useAudioSpectrum: (...args: unknown[]) => { mocks.spectrum(...args); return { data: undefined }; } }));
vi.mock('../../../../frontend/src/hooks/useAudioPlayback', () => ({ useAudioPlayback: () => mocks.player }));
const { useSavedReplyAudio } = await import('../../../../frontend/src/hooks/useSavedReplyAudio');
const node = { type: 'audio', attrs: { audioAssetId: 11, nodeId: 'reply-recording' } };
beforeEach(() => {
  vi.clearAllMocks();
  mocks.query.data = { processing_status: 'ready', duration_ms: 52000 }; mocks.query.error = undefined;
  Object.assign(mocks.player, { targetId: undefined, playing: false, loading: false, error: undefined, duration: 0, position: 0 });
});
it('reads through the canonical media hooks and plays with the retained audio node identity', () => {
  const audio = useSavedReplyAudio(node)!;
  expect(mocks.read).toHaveBeenCalledWith('audio', 11);
  expect(mocks.spectrum).toHaveBeenCalledWith(11, undefined);
  expect(audio.duration).toBe(52);
  audio.onToggle();
  expect(mocks.player.play).toHaveBeenCalledWith('11', { audioNodeId: 'reply-recording', startAt: undefined });
});
it('pauses and resumes the same session player instead of creating a local player', () => {
  Object.assign(mocks.player, { targetId: '11', playing: true, position: 18, duration: 52 });
  useSavedReplyAudio(node)!.onToggle();
  expect(mocks.player.pause).toHaveBeenCalledOnce();
  mocks.player.playing = false;
  useSavedReplyAudio(node)!.onToggle();
  expect(mocks.player.play).toHaveBeenCalledWith('11', { audioNodeId: 'reply-recording', startAt: 18 });
});
it('keeps processing unavailable for playback and retries failed authorized metadata reads', () => {
  mocks.query.data.processing_status = 'processing';
  const pending = useSavedReplyAudio(node)!;
  expect(pending).toMatchObject({ disabled: true, status: 'Processing' });
  pending.onToggle(); expect(mocks.player.play).not.toHaveBeenCalled();
  mocks.query.error = new Error('Access changed');
  const retry = useSavedReplyAudio(node)!;
  expect(retry).toMatchObject({ disabled: false, status: 'Retry' });
  retry.onToggle(); expect(mocks.query.mutate).toHaveBeenCalledOnce();
});
it('does not select an asset for text-only or invalid audio replies', () => {
  expect(useSavedReplyAudio()).toBeUndefined();
  expect(useSavedReplyAudio({ type: 'audio', attrs: { audioAssetId: 'bad' } })).toBeUndefined();
  expect(mocks.read).toHaveBeenCalledWith('audio', undefined);
  expect(mocks.player.play).not.toHaveBeenCalled();
});
