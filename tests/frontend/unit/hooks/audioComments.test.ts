import { afterEach, expect, it, vi } from 'vitest';
import type { Root } from 'react-dom/client';
const io = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), subscribe: vi.fn(), unsubscribe: vi.fn() }));
vi.mock('../../../../frontend/src/lib/api', () => ({ client: { get: io.get, post: io.post, patch: io.patch } }));
vi.mock('../../../../frontend/src/lib/cable', () => ({ cable: { getCableConsumer: () => ({ subscriptions: { create: (...args: unknown[]) => { io.subscribe(...args); return { unsubscribe: io.unsubscribe }; } } }) } }));
const { act, createElement: h } = await import(String('../../../../frontend/node_modules/react/index.js'));
const { createRoot } = await import(String('../../../../frontend/node_modules/react-dom/client.js'));
const { SWRConfig } = await import('../../../../frontend/node_modules/swr/dist/index/index.mjs');
const { useAudioComments } = await import('../../../../frontend/src/hooks/useAudioComments');
let root: Root, current: ReturnType<typeof useAudioComments>;
afterEach(async () => { await act(async () => root?.unmount()); vi.clearAllMocks(); });
it('scopes reads and writes to the entry and asset, carrying the edit revision and deletion state', async () => {
  io.get.mockResolvedValue({ comments: [], room: { name: 'Studio' }, canAdd: true }); io.post.mockResolvedValue({}); io.patch.mockResolvedValue({});
  function Harness({ entry }: { entry: number }) { current = useAudioComments(entry, 7); return null; }
  const cache = new Map(), container = document.createElement('div'); root = createRoot(container);
  const render = (entry: number) => h(SWRConfig, { value: { provider: () => cache, dedupingInterval: 0 } }, h(Harness, { entry }));
  await act(async () => root.render(render(42)));
  expect(io.get).toHaveBeenCalledWith('/v1/entries/42/audio-comments?audio_asset_id=7');
  await act(async () => { await current.write({ seconds: 2, body: 'New comment' }); });
  expect(io.post).toHaveBeenCalledWith('/v1/entries/42/audio-comments', { assetId: 7, seconds: 2, body: 'New comment' });
  await act(async () => { await current.write({ id: '3', body: 'Edited', revision: 10 }); });
  expect(io.patch).toHaveBeenLastCalledWith('/v1/entries/42/audio-comments/3', { id: '3', body: 'Edited', revision: 10 });
  await act(async () => { await current.write({ id: '3', deleted: true, revision: 11 }); });
  expect(io.patch).toHaveBeenLastCalledWith('/v1/entries/42/audio-comments/3', { id: '3', deleted: true, revision: 11 });
  await act(async () => root.render(render(99)));
  expect(io.get).toHaveBeenLastCalledWith('/v1/entries/99/audio-comments?audio_asset_id=7');
  expect(io.unsubscribe).toHaveBeenCalled();
});
