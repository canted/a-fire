import { afterEach, expect, it, vi } from 'vitest';
import type { Root } from 'react-dom/client';
// Use Expo's React 19 at runtime. Dynamic paths keep native ambient declarations
// out of the legacy app's TypeScript program while exercising the real hook.
const expo = '../../../../frontend';
const { act, createElement } = await import(`${expo}/node_modules/react/index.js`) as typeof import('react');
const { createRoot } = await import(`${expo}/node_modules/react-dom/client.js`) as typeof import('react-dom/client');
const { useRoomReading, useMessageReading } = await import(`${expo}/src/hooks/useRoomReading.ts`) as {
  useRoomReading: (input: unknown) => { notice: string | null };
  useMessageReading: (input: unknown) => { notice: string | null };
};
let root: Root | undefined;
afterEach(async () => { if (root) await act(async () => root?.unmount()); root = undefined; vi.useRealTimers(); });

it('waits for fresh access before resolving a warm link against a cached visitor window', async () => {
  vi.useFakeTimers();
  let finish!: () => void;
  const refresh = new Promise<void>(resolve => { finish = resolve; });
  const consumeTarget = vi.fn();
  const room = { live: { data: { viewer_access: { kind: 'visitor' } }, mutate: vi.fn(() => refresh) }, history: { isValidating: false }, messages: [{ id: 61 }, { id: 70 }], hasOlder: false };
  const input = {
    room, draft: { offset: 0, update: vi.fn() }, groups: [] as { key: string; ids: string[]; entries: never[]; continuation: boolean; continues: boolean }[], target: '20', consumeTarget,
    list: { current: { scrollToOffset: vi.fn(), scrollToIndex: vi.fn() } },
    exposure: { rows: { current: new Map() }, viewport: { current: { measureInWindow: (cb: (...values: number[]) => void) => cb(0, 0, 100, 100) } } },
  };
  let notice: string | null = null;
  function Probe() { notice = useRoomReading(input).notice; return null; }
  root = createRoot(document.createElement('div'));
  await act(async () => root!.render(createElement(Probe)));
  await act(async () => { vi.advanceTimersByTime(1000); });
  expect(room.live.mutate).toHaveBeenCalledOnce();
  expect(consumeTarget).not.toHaveBeenCalled();
  expect(notice).toBe('Finding message…');
  room.live.data.viewer_access.kind = 'member';
  room.history.isValidating = true;
  await act(async () => { finish(); root!.render(createElement(Probe)); });
  await act(async () => { vi.advanceTimersByTime(500); });
  expect(consumeTarget).not.toHaveBeenCalled();
  room.history.isValidating = false;
  room.messages = [{ id: 20 }, { id: 70 }];
  input.groups = [{ key: '20', ids: ['20'], entries: [], continuation: false, continues: false }];
  input.exposure.rows.current.set(20, { group: '20', node: { measureInWindow: (cb: (...values: number[]) => void) => cb(0, 38, 100, 24) } } as never);
  await act(async () => { finish(); root!.render(createElement(Probe)); });
  await act(async () => { vi.advanceTimersByTime(500); });
  expect(consumeTarget).toHaveBeenCalledOnce();
  expect(notice).toBeNull();
});


it('retains a reply target through a failed page load and reveals it after retry', async () => {
  vi.useFakeTimers();
  const source = {
    ready: true, error: new Error('Offline') as Error | undefined, validating: false,
    messages: [{ id: 1 }], hasMore: true, loadMore: vi.fn().mockResolvedValue(undefined),
    refresh: vi.fn().mockResolvedValue(undefined),
  };
  const consumeTarget = vi.fn();
  const input = {
    source, draft: { offset: 0, update: vi.fn() }, groups: [{ key: '1', ids: ['1'] }],
    list: { current: { scrollToOffset: vi.fn(), scrollToIndex: vi.fn() } },
    exposure: { rows: { current: new Map() }, viewport: { current: { measureInWindow: (cb: (...values: number[]) => void) => cb(0, 0, 100, 100) } } },
    target: '70', consumeTarget, inverted: false, followInitially: false, noun: 'reply',
  };
  let notice: string | null = null;
  function Probe() { notice = useMessageReading(input).notice; return null; }
  root = createRoot(document.createElement('div'));
  await act(async () => root!.render(createElement(Probe)));
  await act(async () => { vi.advanceTimersByTime(500); });
  expect(notice).toBe('Could not find the reply. Retry loading history.');
  expect(consumeTarget).not.toHaveBeenCalled();
  expect(source.loadMore).not.toHaveBeenCalled();
  source.error = undefined;
  await act(async () => root!.render(createElement(Probe)));
  await act(async () => { vi.advanceTimersByTime(100); });
  expect(source.loadMore).toHaveBeenCalledOnce();
  source.messages.push({ id: 70 });
  input.groups.push({ key: '70', ids: ['70'] });
  input.exposure.rows.current.set(70, { node: { measureInWindow: (cb: (...values: number[]) => void) => cb(0, 38, 100, 24) } });
  await act(async () => root!.render(createElement(Probe)));
  await act(async () => { vi.advanceTimersByTime(500); });
  expect(consumeTarget).toHaveBeenCalledOnce();
  expect(notice).toBeNull();
  expect(input.draft.update).toHaveBeenLastCalledWith({ anchor: { id: 70, top: 38 }, offset: 0 }, false);
});

it('reports a cold reply load failure without consuming the link', async () => {
  vi.useFakeTimers();
  const consumeTarget = vi.fn();
  const source = { ready: false, error: new Error('Denied'), validating: false, messages: [], hasMore: false, loadMore: vi.fn(), refresh: vi.fn().mockRejectedValue(new Error('Denied')) };
  let notice: string | null = null;
  function Probe() {
    notice = useMessageReading({ source, draft: { offset: 0, update: vi.fn() }, groups: [],
      list: { current: null }, exposure: { rows: { current: new Map() }, viewport: { current: null } },
      target: '70', consumeTarget, inverted: false, followInitially: false, noun: 'reply' }).notice;
    return null;
  }
  root = createRoot(document.createElement('div'));
  await act(async () => root!.render(createElement(Probe)));
  await act(async () => { vi.advanceTimersByTime(500); });
  expect(notice).toBe('Could not find the reply. Retry loading history.');
  expect(consumeTarget).not.toHaveBeenCalled();
  expect(source.loadMore).not.toHaveBeenCalled();
});

it('does not scroll, paginate or consume a message target while chat is hidden', async () => {
  vi.useFakeTimers();
  const input = {
    active: false,
    room: { live: { data: {}, mutate: vi.fn().mockResolvedValue(undefined) }, history: {}, messages: [{ id: 1 }], hasOlder: true, loadOlder: vi.fn() },
    draft: { offset: 80, anchor: { id: 1, top: 10 }, update: vi.fn() },
    groups: [{ key: '1', ids: ['1'] }], target: '1', consumeTarget: vi.fn(),
    list: { current: { scrollToOffset: vi.fn(), scrollToIndex: vi.fn() } },
    exposure: { rows: { current: new Map([[1, { node: { measureInWindow: (cb: (...values: number[]) => void) => cb(0, 10, 100, 24) } }]]) }, viewport: { current: { measureInWindow: (cb: (...values: number[]) => void) => cb(0, 0, 100, 100) } } },
  };
  function Probe() { useRoomReading(input); return null; }
  root = createRoot(document.createElement('div'));
  await act(async () => root!.render(createElement(Probe)));
  await act(async () => { vi.advanceTimersByTime(1000); });
  expect(input.list.current.scrollToOffset).not.toHaveBeenCalled();
  expect(input.list.current.scrollToIndex).not.toHaveBeenCalled();
  expect(input.consumeTarget).not.toHaveBeenCalled();
  expect(input.room.loadOlder).not.toHaveBeenCalled();
  input.active = true;
  await act(async () => root!.render(createElement(Probe)));
  await act(async () => { vi.advanceTimersByTime(500); });
  expect(input.consumeTarget).toHaveBeenCalledOnce();
});

it('starts each Chat arrival at the first unread row instead of the retained anchor, then uses latest when fully read', async () => {
  vi.useFakeTimers();
  const scrollToOffset = vi.fn();
  const update = vi.fn();
  const input = {
    active: false,
    room: { live: { data: { first_unseen_message_id: 70 as number | null }, isValidating: false, mutate: vi.fn() }, history: {}, messages: [{ id: 20 }, { id: 70 }], hasOlder: false },
    draft: { offset: 350, anchor: { id: 20, top: 10 }, update },
    groups: [{ key: '70', ids: ['70'] }, { key: '20', ids: ['20'] }], target: null, consumeTarget: vi.fn(),
    list: { current: { scrollToOffset, scrollToIndex: vi.fn() } },
    exposure: { rows: { current: new Map([[70, { group: '70', node: { measureInWindow: (cb: (...values: number[]) => void) => cb(0, 0, 100, 24) } }]]) }, viewport: { current: { measureInWindow: (cb: (...values: number[]) => void) => cb(0, 0, 100, 100) } } },
  };
  function Probe() { useRoomReading(input); return null; }
  root = createRoot(document.createElement('div'));
  await act(async () => root!.render(createElement(Probe)));
  expect(scrollToOffset).not.toHaveBeenCalled();
  input.active = true;
  await act(async () => root!.render(createElement(Probe)));
  await act(async () => { vi.advanceTimersByTime(500); });
  expect(update).toHaveBeenCalledWith({ anchor: { id: 70, top: 0 }, offset: 0 }, false);
  expect(scrollToOffset).not.toHaveBeenCalledWith({ offset: 350, animated: false });
  input.active = false;
  await act(async () => root!.render(createElement(Probe)));
  input.room.live.data.first_unseen_message_id = null;
  input.active = true;
  await act(async () => root!.render(createElement(Probe)));
  expect(scrollToOffset).toHaveBeenLastCalledWith({ offset: 0, animated: false });
});

it('follows live arrivals at the bottom, preserves older reading, and clears new messages on return', async () => {
  vi.useFakeTimers();
  const input = {
    source: { ready: true, error: undefined, validating: false, messages: [{ id: 1 }], hasMore: false, loadMore: vi.fn(), refresh: vi.fn() },
    draft: { offset: 0, update: vi.fn() }, groups: [],
    list: { current: { scrollToOffset: vi.fn(), scrollToIndex: vi.fn() } },
    exposure: { rows: { current: new Map() }, viewport: { current: null }, measure: vi.fn() },
    target: null, consumeTarget: vi.fn(), inverted: true, followInitially: true, noun: 'message',
  };
  let reading!: ReturnType<typeof useMessageReading> & {
    away: boolean; newMessages: boolean; beginReading: () => void; latest: () => void;
    onScroll: (event: unknown) => void;
    onLayout: (height: number) => void; onContentSizeChange: (height: number) => void;
    onKeyDown: (event: { nativeEvent: { key: string }; preventDefault: () => void }) => void;
  };
  function Probe() { reading = useMessageReading(input) as typeof reading; return null; }
  root = createRoot(document.createElement('div'));
  await act(async () => root!.render(createElement(Probe)));
  input.list.current.scrollToOffset.mockClear();
  input.source.messages = [{ id: 1 }, { id: 2 }];
  await act(async () => root!.render(createElement(Probe)));
  await act(async () => { vi.advanceTimersByTime(20); });
  expect(input.list.current.scrollToOffset).toHaveBeenCalledWith({ offset: 0, animated: false });
  expect(reading.newMessages).toBe(false);
  await act(async () => {
    reading.beginReading();
    reading.onScroll({ nativeEvent: { contentOffset: { y: 200 }, contentSize: { height: 1000 }, layoutMeasurement: { height: 400 } } });
  });
  expect(reading.away).toBe(true);
  input.list.current.scrollToOffset.mockClear();
  input.source.messages = [{ id: 1 }, { id: 2 }, { id: 3 }];
  await act(async () => root!.render(createElement(Probe)));
  await act(async () => { vi.advanceTimersByTime(20); });
  expect(reading.newMessages).toBe(true);
  expect(input.list.current.scrollToOffset).not.toHaveBeenCalled();
  // Revalidation/editing the same latest row must not clear the indicator.
  input.source.messages = [...input.source.messages];
  await act(async () => root!.render(createElement(Probe)));
  expect(reading.newMessages).toBe(true);
  await act(async () => reading.latest());
  expect(reading.away).toBe(false);
  expect(reading.newMessages).toBe(false);
  expect(input.list.current.scrollToOffset).toHaveBeenLastCalledWith({ offset: 0, animated: false });
  const preventDefault = vi.fn();
  await act(async () => {
    reading.onLayout(400);
    reading.onContentSizeChange(1000);
    reading.onKeyDown({ nativeEvent: { key: 'PageUp' }, preventDefault });
  });
  expect(preventDefault).toHaveBeenCalledOnce();
  expect(reading.away).toBe(true);
  expect(input.list.current.scrollToOffset).toHaveBeenLastCalledWith({ offset: 360, animated: false });
  await act(async () => reading.onKeyDown({ nativeEvent: { key: 'End' }, preventDefault }));
  expect(reading.away).toBe(false);
  expect(input.list.current.scrollToOffset).toHaveBeenLastCalledWith({ offset: 0, animated: false });
});
