import { afterEach, expect, it, vi } from 'vitest';
import type { Root } from 'react-dom/client';
vi.mock('../../../../frontend/src/components/Icon', () => ({ Icon: () => null }));
vi.mock('../../../../frontend/node_modules/react-native', async () => {
  const path = '../../../../frontend/node_modules/react/index.js'; const React = await import(path);
  return { Platform: { OS: "web" }, Text: ({ children }: { children: unknown }) => React.createElement("span", null, children), StyleSheet: { create: (value: unknown) => value, flatten: (value: unknown) => value }, View: ({ children, nativeID, testID }: { children: unknown; nativeID?: string; testID?: string }) => React.createElement('section', { id: nativeID, 'data-testid': testID }, children), Pressable: ({ children, onPress, accessibilityLabel }: { children: unknown; onPress?: () => void; accessibilityLabel?: string }) => React.createElement('button', { onClick: onPress, 'aria-label': accessibilityLabel }, children) };
});
const expo = '../../../../frontend';
const { act, createElement: h } = await import(`${expo}/node_modules/react/index.js`) as typeof import('react');
const { createRoot } = await import(`${expo}/node_modules/react-dom/client.js`) as typeof import('react-dom/client');
const { ViewportToolbarProvider, ViewportToolbar, ViewportToolbarHost } = await import(`${expo}/src/components/ViewportToolbar.tsx`);
let root: Root;
afterEach(async () => { await act(async () => root?.unmount()); });
it('docks the mounted editor controls outside content, updates them, and removes them on exit', async () => {
  const container = document.createElement('div'); root = createRoot(container);
  function Screen({ label }: { label?: string }) { return h(ViewportToolbarProvider, null, h('main', null, 'Document', label && h(ViewportToolbar, null, h('button', null, label))), h('footer', null, h(ViewportToolbarHost))); }
  await act(async () => root.render(h(Screen, { label: 'Bold' })));
  expect(container.querySelector('main button')).toBeNull();
  expect(container.querySelector('footer button')?.textContent).toBe('Bold');
  const original = container.querySelector('footer button');
  await act(async () => root.render(h(Screen, { label: 'Bold selected' })));
  expect(container.querySelector('footer button')).toBe(original);
  expect(container.querySelector('footer button')?.textContent).toBe('Bold selected');
  await act(async () => root.render(h(Screen, {})));
  expect(container.querySelector('footer button')).toBeNull();
});

it('registers a floating action in the existing viewport host and clears its marker on exit', async () => {
  const container = document.createElement('div'); root = createRoot(container);
  function Screen({ floating }: { floating: boolean }) { return h(ViewportToolbarProvider, null, h('main', null, h(ViewportToolbar, { floating }, h('button', null, 'Add'))), h('footer', null, h(ViewportToolbarHost))); }
  await act(async () => root.render(h(Screen, { floating: true })));
  expect(container.querySelector('main button')).toBeNull();
  expect(container.querySelector('footer #floating-viewport-toolbar button')?.textContent).toBe('Add');
  await act(async () => root.render(h(Screen, { floating: false })));
  expect(container.querySelector('#floating-viewport-toolbar')).toBeNull();
  expect(container.querySelector('footer button')?.textContent).toBe('Add');
});


it('composes audio between page actions through the canonical host and hides it while editing', async () => {
  const container = document.createElement('div'); root = createRoot(container);
  const audio = h('button', { 'data-testid': 'player' }, 'Pause');
  function Screen({ editing = false }: { editing?: boolean }) {
    return h(ViewportToolbarProvider, null,
      h('main', null, h(ViewportToolbar, { presentation: editing ? 'editing' : 'actions',
        leadingAction: h('button', null, 'Chat'), trailingAction: h('button', null, 'Share'),
      }, editing ? h('textarea', { 'aria-label': 'Message' }) : undefined)),
      h('footer', null, h(ViewportToolbarHost, { audio })));
  }
  await act(async () => root.render(h(Screen)));
  expect([...container.querySelectorAll('footer button')].map(button => button.textContent)).toEqual(['Chat', 'Pause', 'Share']);
  expect(container.querySelector('main button')).toBeNull();
  await act(async () => root.render(h(Screen, { editing: true })));
  expect(container.querySelector('[data-testid="player"]')).toBeNull();
  expect(container.querySelector('footer textarea')).not.toBeNull();
});

it('coordinates toast and scroll-to-present with audio, retaining the existing toast dismissal', async () => {
  const container = document.createElement('div'); root = createRoot(container);
  const dismiss = vi.fn();
  await act(async () => root.render(h(ViewportToolbarProvider, null,
    h(ViewportToolbar, { presentation: 'stacked',
      scrollToPresent: h('button', null, 'Present'), toast: { message: 'Saved', onDismiss: dismiss },
    }, h('textarea', { 'aria-label': 'Message' })),
    h(ViewportToolbarHost, { audio: h('button', null, 'Pause') }))));
  const host = container.querySelector('#viewport-toolbar')!;
  expect([...host.querySelectorAll('button')].map(button => button.textContent)).toEqual(['', 'Present', 'Pause']);
  expect(host.textContent).toContain('Saved');
  await act(async () => (host.querySelector('[aria-label="Dismiss notice"]') as HTMLButtonElement).click());
  expect(dismiss).toHaveBeenCalledOnce();
});

it('suppresses page controls without suppressing the session player when a Room panel opens', async () => {
  const container = document.createElement('div'); root = createRoot(container);
  await act(async () => root.render(h(ViewportToolbarProvider, null,
    h(ViewportToolbar, null, h('button', null, 'Hidden page action')),
    h(ViewportToolbarHost, { suppressToolbar: true, audio: h('button', null, 'Pause') }))));
  expect(container.querySelector('#viewport-toolbar')).not.toBeNull();
  expect(container.textContent).toBe('Pause');
});


it('uses the shared toast for audio errors and suppresses it in editing presentations', async () => {
  const container = document.createElement('div'); root = createRoot(container);
  const dismiss = vi.fn();
  function Screen({ editing = false }: { editing?: boolean }) {
    return h(ViewportToolbarProvider, null,
      h(ViewportToolbar, { presentation: editing ? 'editing' : 'actions' }),
      h(ViewportToolbarHost, { audio: h('button', null, 'Play'),
        audioToast: { message: 'Audio unavailable. Try again.', onDismiss: dismiss } }));
  }
  await act(async () => root.render(h(Screen)));
  expect(container.textContent).toContain('Audio unavailable. Try again.');
  await act(async () => (container.querySelector('[aria-label="Dismiss notice"]') as HTMLButtonElement).click());
  expect(dismiss).toHaveBeenCalledOnce();
  await act(async () => root.render(h(Screen, { editing: true })));
  expect(container.textContent).not.toContain('Audio unavailable.');
});

it('provides compact audio inside the composer and omits the full player, without leaking into editing', async () => {
  const { useBottomToolbarAudio } = await import(`${expo}/src/components/BottomToolbar.tsx`);
  const container = document.createElement('div'); root = createRoot(container);
  function Composer() { return h('div', { 'data-testid': 'composer' }, useBottomToolbarAudio(), h('textarea')); }
  function Screen({ presentation }: { presentation: 'compact' | 'editing' }) {
    return h(ViewportToolbarProvider, null,
      h(ViewportToolbar, { presentation }, h(Composer)),
      h(ViewportToolbarHost, { audio: h('button', null, 'Band meter') }));
  }
  await act(async () => root.render(h(Screen, { presentation: 'compact' })));
  expect(container.querySelector('[data-testid="composer"]')?.textContent).toBe('Band meter');
  expect(container.textContent).not.toContain('Full waveform');
  await act(async () => root.render(h(Screen, { presentation: 'editing' })));
  expect(container.textContent).not.toContain('Band meter');
  expect(container.querySelector('textarea')).not.toBeNull();
});

it('places the session indicator between Room actions and floats it alone on ordinary pages', async () => {
  const container = document.createElement('div'); root = createRoot(container);
  function Screen({ actions }: { actions: boolean }) {
    return h(ViewportToolbarProvider, null,
      actions && h(ViewportToolbar, { presentation: 'actions',
        leadingAction: h('button', null, 'Chat'), trailingAction: h('button', null, 'Add entry') }),
      h(ViewportToolbarHost, { audio: h('button', null, 'Band meter') }));
  }
  await act(async () => root.render(h(Screen, { actions: true })));
  expect([...container.querySelectorAll('button')].map(button => button.textContent)).toEqual(['Chat', 'Band meter', 'Add entry']);
  await act(async () => root.render(h(Screen, { actions: false })));
  expect([...container.querySelectorAll('button')].map(button => button.textContent)).toEqual(['Band meter']);
  expect(container.querySelector('#viewport-toolbar')).not.toBeNull();
});

it('keeps connection-status notices visible until their source clears, without a dismiss control', async () => {
  const { Toast } = await import('../../../../frontend/src/components/Toast');
  const container = document.createElement('div'); root = createRoot(container);
  vi.useFakeTimers();
  try {
    await act(async () => root.render(h(Toast, { placement: 'top', message: 'Offline — reconnecting…' })));
    await act(async () => vi.advanceTimersByTime(12000));
    expect(container.textContent).toBe('Offline — reconnecting…');
    expect(container.querySelector('button')).toBeNull();
    await act(async () => root.render(h(Toast, { placement: 'top', message: 'Reconnecting…' })));
    expect(container.textContent).toBe('Reconnecting…');
    await act(async () => root.render(h(Toast, { placement: 'top', message: null })));
    expect(container.textContent).toBe('');
  } finally { vi.useRealTimers(); }
});

it('retains timed dismissal for ordinary transient notices', async () => {
  const { Toast } = await import('../../../../frontend/src/components/Toast');
  const container = document.createElement('div'); root = createRoot(container);
  const dismiss = vi.fn(); vi.useFakeTimers();
  try {
    await act(async () => root.render(h(Toast, { message: 'Saved', onDismiss: dismiss })));
    await act(async () => vi.advanceTimersByTime(5999));
    expect(dismiss).not.toHaveBeenCalled();
    await act(async () => vi.advanceTimersByTime(1));
    expect(dismiss).toHaveBeenCalledOnce();
  } finally { vi.useRealTimers(); }
});
