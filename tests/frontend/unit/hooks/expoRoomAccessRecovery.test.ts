import { afterEach, expect, it, vi } from "vitest";
import type { Root } from "react-dom/client";
const mocks = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), roomSubscription: vi.fn() }));
vi.mock("../../../../frontend/src/lib/api", () => ({ client: { get: mocks.get, post: mocks.post } }));
vi.mock("../../../../frontend/src/hooks/useRoomSubscription", () => ({ useRoomSubscription: (...args: unknown[]) => mocks.roomSubscription(...args) }));
vi.mock("../../../../frontend/node_modules/expo-router", async () => {
  const runtime = "../../../../frontend/node_modules/react/index.js";
  const { useEffect } = await import(runtime) as typeof import("react");
  return { useFocusEffect: (fn: () => void) => useEffect(fn, [fn]) };
});
const expo = "../../../../frontend";
const { act, createElement } = await import(`${expo}/node_modules/react/index.js`) as typeof import("react");
const { createRoot } = await import(`${expo}/node_modules/react-dom/client.js`) as typeof import("react-dom/client");
const { SWRConfig } = await import(`${expo}/node_modules/swr/dist/index/index.mjs`);
const { ApiError } = await import(`${expo}/src/lib/api/transport.ts`);
const { useRoomVisit } = await import(`${expo}/src/hooks/useRoomVisit.ts`);
const { useEntryQuery } = await import(`${expo}/src/hooks/useEntryQuery.ts`);
let root: Root | undefined;
afterEach(async () => { if (root) await act(async () => root!.unmount()); root = undefined; vi.resetAllMocks(); });
async function mount(Probe: () => null) {
  root = createRoot(document.createElement('div'));
  await act(async () => root!.render(createElement(SWRConfig, { value: { provider: () => new Map(), dedupingInterval: 0, shouldRetryOnError: false } }, createElement(Probe))));
}
it.each([new Error('Connection failed'), new ApiError('Unavailable', 503), new ApiError('Slow down', 429)])('does not describe a temporary failure as lost Room access: %s', async error => {
  mocks.post.mockRejectedValueOnce(error).mockResolvedValue({ kind: 'member', expires_at: null });
  let visit!: ReturnType<typeof useRoomVisit>;
  await mount(function Probe() { visit = useRoomVisit('7'); return null; });
  expect(visit.ready).toBe(false); expect(visit.error).toBe(error); expect(visit.denied).toBe(false);
  await act(async () => { visit.retry(); });
  expect(visit.ready).toBe(true);
});
it.each([401, 403, 404])('keeps genuine denied access distinct (%s)', async status => {
  mocks.post.mockRejectedValue(new ApiError('Denied', status));
  let visit!: ReturnType<typeof useRoomVisit>;
  await mount(function Probe() { visit = useRoomVisit('7'); return null; });
  expect(visit.denied).toBe(true); expect(visit.ready).toBe(false);
});
it('clears an open Entry immediately on Room revocation and reauthorizes its snapshot', async () => {
  mocks.get.mockResolvedValueOnce({ entry: { id: 41, room_id: 7, status: 'published' }, replies: { data: [], pagination: {} } });
  let query!: ReturnType<typeof useEntryQuery>;
  await mount(function Probe() { query = useEntryQuery('41'); void query.error; return null; });
  expect(query.data?.entry.id).toBe(41);
  const subscription = mocks.roomSubscription.mock.calls.slice().reverse().find(args => args[0] === '7');
  expect(subscription).toBeDefined();
  await act(async () => { subscription![3](); });
  expect(query.data).toBeUndefined();
  mocks.get.mockRejectedValue(new ApiError('Forbidden', 403));
  await act(async () => { await subscription![2]().catch(() => {}); });
  expect(query.error.status).toBe(403); expect(query.data).toBeUndefined();
});

it('does not restore a revoked Entry from an older in-flight authorized read', async () => {
  const snapshot = { entry: { id: 41, room_id: 7, status: 'published' }, replies: { data: [], pagination: {} } };
  mocks.get.mockResolvedValueOnce(snapshot);
  let query!: ReturnType<typeof useEntryQuery>;
  await mount(function Probe() { query = useEntryQuery('41'); void query.error; return null; });
  const subscription = mocks.roomSubscription.mock.calls.slice().reverse().find(args => args[0] === '7')!;
  let finish!: (value: typeof snapshot) => void, older!: Promise<unknown>;
  mocks.get.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  await act(async () => { older = subscription[2](); });
  await act(async () => { subscription[3](); });
  mocks.get.mockRejectedValue(new ApiError('Forbidden', 403));
  await act(async () => { await subscription[2]().catch(() => {}); });
  await act(async () => { finish(snapshot); await older; });
  expect(query.data).toBeUndefined();
  expect(query.error.status).toBe(403);
});
