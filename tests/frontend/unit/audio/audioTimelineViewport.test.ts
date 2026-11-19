import { afterEach, expect, it, vi } from 'vitest';
import type { Root } from 'react-dom/client';
const { act, createElement: h } = await import(String('../../../../frontend/node_modules/react/index.js'));
const { createRoot } = await import(String('../../../../frontend/node_modules/react-dom/client.js'));
const { AudioTimelineViewport } = await import('../../../../frontend/src/features/content/AudioTimelineViewport.web');
let root: Root;
afterEach(async () => { await act(async () => root?.unmount()); vi.unstubAllGlobals(); vi.restoreAllMocks(); });
function setup() {
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  const frames = new Map<number, FrameRequestCallback>(); let id = 0;
  vi.stubGlobal('requestAnimationFrame', (fn: FrameRequestCallback) => { frames.set(++id, fn); return id; });
  vi.stubGlobal('cancelAnimationFrame', (key: number) => frames.delete(key));
  const container = document.createElement('div'); root = createRoot(container);
  const seek = vi.fn(), interact = vi.fn(), key = vi.fn();
  const props = { position: 4, duration: 25, onSeek: seek, onInteract: interact, reducedMotion: false,
    control: { accessibilityLabel: 'Seek recording', accessibilityValue: { text: '4 seconds' }, onKeyDown: key } as never,
    children: (width: number) => h('div', { 'data-world': width }, 'waveform'),
  };
  return { container, frames, seek, interact, key, props };
}
it('maps ten seconds to the viewport and synchronizes playback without seeking back', async () => {
  const { container, props, seek, key } = setup();
  await act(async () => root.render(h(AudioTimelineViewport, props)));
  const viewport = container.querySelector<HTMLElement>('[data-audio-timeline-scroll]')!;
  expect(container.querySelector('[data-world]')?.getAttribute('data-world')).toBe('800');
  expect(viewport.scrollLeft).toBe(128);
  await act(async () => viewport.dispatchEvent(new Event('scroll', { bubbles: true })));
  expect(seek).not.toHaveBeenCalled();
  await act(async () => container.querySelector('[role="slider"]')!.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'ArrowRight' })));
  expect(key).toHaveBeenCalledOnce();
});
it('seeks while dragging and continues the throw with bounded inertia', async () => {
  const { container, props, frames, seek, interact } = setup();
  let now = 100; vi.spyOn(performance, 'now').mockImplementation(() => now);
  await act(async () => root.render(h(AudioTimelineViewport, props)));
  const viewport = container.querySelector<HTMLElement>('[data-audio-timeline-scroll]')!;
  viewport.setPointerCapture = vi.fn();
  const pointer = (type: string, x: number) => { const event = new MouseEvent(type, { bubbles: true, clientX: x }); Object.defineProperty(event, 'pointerType', { value: 'mouse' }); return event; };
  await act(async () => viewport.dispatchEvent(pointer('pointerdown', 200)));
  now += 40;
  await act(async () => viewport.dispatchEvent(pointer('pointermove', 160)));
  expect(viewport.scrollLeft).toBe(168);
  await act(async () => viewport.dispatchEvent(new Event('scroll', { bubbles: true })));
  expect(seek).toHaveBeenCalledWith(5.25);
  expect(interact).toHaveBeenCalledOnce();
  await act(async () => viewport.dispatchEvent(pointer('pointerup', 160)));
  const coast = [...frames.values()].at(-1)!;
  await act(async () => coast(now + 16));
  expect(viewport.scrollLeft).toBeGreaterThan(168);
});

it('supports mouse-wheel seeking through the same scroll position', async () => {
  const { container, props, interact } = setup();
  await act(async () => root.render(h(AudioTimelineViewport, props)));
  const viewport = container.querySelector<HTMLElement>('[data-audio-timeline-scroll]')!;
  await act(async () => viewport.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: 32 })));
  expect(viewport.scrollLeft).toBe(160);
  expect(interact).toHaveBeenCalledOnce();
});

it('fits the entire recording and preserves playback position when changing zoom without seeking', async () => {
  const { container, props, seek } = setup();
  await act(async () => root.render(h(AudioTimelineViewport, props)));
  await act(async () => root.render(h(AudioTimelineViewport, { ...props, full: true })));
  const viewport = container.querySelector<HTMLElement>('[data-audio-timeline-scroll]')!;
  expect(container.querySelector('[data-world]')?.getAttribute('data-world')).toBe('320');
  expect(viewport.scrollLeft).toBe(0);
  await act(async () => viewport.dispatchEvent(new Event('scroll', { bubbles: true })));
  expect(seek).not.toHaveBeenCalled();
  await act(async () => root.render(h(AudioTimelineViewport, props)));
  expect(viewport.scrollLeft).toBe(128);
  expect(seek).not.toHaveBeenCalled();
});
it('seeks the full waveform without requesting playback', async () => {
  const { container, props, seek, interact } = setup();
  await act(async () => root.render(h(AudioTimelineViewport, { ...props, full: true })));
  const viewport = container.querySelector<HTMLElement>('[data-audio-timeline-scroll]')!;
  viewport.setPointerCapture = vi.fn();
  vi.spyOn(viewport, 'getBoundingClientRect').mockReturnValue({ left: 20, width: 320 } as DOMRect);
  await act(async () => viewport.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: 180 })));
  expect(seek).toHaveBeenCalledWith(12.5);
  expect(interact).not.toHaveBeenCalled();
});

it('does not throw after holding the pointer still before release', async () => {
  const { container, props, frames } = setup();
  let now = 100; vi.spyOn(performance, 'now').mockImplementation(() => now);
  await act(async () => root.render(h(AudioTimelineViewport, props)));
  const viewport = container.querySelector<HTMLElement>('[data-audio-timeline-scroll]')!;
  viewport.setPointerCapture = vi.fn();
  const pointer = (type: string, x: number) => { const event = new MouseEvent(type, { bubbles: true, clientX: x }); Object.defineProperty(event, 'pointerType', { value: 'mouse' }); return event; };
  await act(async () => viewport.dispatchEvent(pointer('pointerdown', 200)));
  now += 20;
  await act(async () => viewport.dispatchEvent(pointer('pointermove', 140)));
  const stoppedAt = viewport.scrollLeft;
  now += 150;
  await act(async () => viewport.dispatchEvent(pointer('pointerup', 140)));
  expect(frames.size).toBe(0);
  expect(viewport.scrollLeft).toBe(stoppedAt);
});

it.each([false, true])('ignores pointer, wheel and keyboard seeking while playing (full=%s)', async full => {
  const { container, props, frames, seek, interact, key } = setup();
  await act(async () => root.render(h(AudioTimelineViewport, { ...props, full, disabled: true })));
  const viewport = container.querySelector<HTMLElement>('[data-audio-timeline-scroll]')!;
  viewport.setPointerCapture = vi.fn();
  await act(async () => {
    viewport.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: 100 }));
    viewport.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 40 }));
    viewport.dispatchEvent(new MouseEvent('pointerup', { bubbles: true, clientX: 40 }));
    viewport.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: 32 }));
    container.querySelector('[role="slider"]')!.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'ArrowRight' }));
  });
  expect(seek).not.toHaveBeenCalled(); expect(interact).not.toHaveBeenCalled(); expect(key).not.toHaveBeenCalled();
  expect(viewport.setPointerCapture).not.toHaveBeenCalled(); expect(frames.size).toBe(0);
  expect(container.querySelector('[role="slider"]')?.getAttribute('aria-disabled')).toBe('true');
});

it('does not coast after pointer cancellation', async () => {
  const { container, props, frames } = setup();
  await act(async () => root.render(h(AudioTimelineViewport, props)));
  const viewport = container.querySelector<HTMLElement>('[data-audio-timeline-scroll]')!;
  viewport.setPointerCapture = vi.fn();
  const event = new MouseEvent('pointerdown', { bubbles: true, clientX: 200 }); Object.defineProperty(event, 'pointerType', { value: 'mouse' });
  await act(async () => viewport.dispatchEvent(event));
  await act(async () => viewport.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 120 })));
  await act(async () => viewport.dispatchEvent(new Event('pointercancel', { bubbles: true })));
  expect(frames.size).toBe(0);
});
