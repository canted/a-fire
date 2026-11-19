import type { ReactNode } from "react";
import { afterEach, expect, it, vi } from 'vitest';
import type { Root } from 'react-dom/client';
const state = vi.hoisted(() => ({ focused: true, targetId: '99001' as string | undefined }));
vi.mock('../../../../frontend/node_modules/expo-router/react-navigation', () => ({ useIsFocused: () => state.focused }));
vi.mock('../../../../frontend/src/hooks/useAudioPlayback', () => ({ useAudioPlayback: () => ({ targetId: state.targetId,
  track: { id: '99001', title: 'Evening sketch', sourceType: 'Note', sourceId: '42', audioNodeId: 'original-audio-node' }, playing: true, position: 12, duration: 169 }) }));
vi.mock('../../../../frontend/src/hooks/useAudioSpectrum', () => ({ useAudioSpectrum: () => ({ data: undefined }) }));
vi.mock('../../../../frontend/src/hooks/useReducedMotion', () => ({ useReducedMotion: () => true }));
vi.mock('../../../../frontend/src/features/content/BandMeter', () => ({ BandMeter: () => null }));
vi.mock('../../../../frontend/node_modules/react-native', async () => {
  const React = await import('../../../../frontend/node_modules/react/index.js');
  return { StyleSheet: { create: (value: unknown) => value },
    View: ({ children, testID }: { children: ReactNode; testID?: string }) => React.createElement('div', { 'data-testid': testID }, children) };
});
vi.mock('../../../../frontend/src/components/Button', async () => {
  const React = await import('../../../../frontend/node_modules/react/index.js');
  return { Button: ({ children, onPress, accessibilityLabel }: { children: ReactNode; onPress: () => void; accessibilityLabel: string }) => React.createElement('button', { onClick: onPress, 'aria-label': accessibilityLabel }, children) };
});
vi.mock('../../../../frontend/src/features/content/EntryMediaViewer', async () => {
  const React = await import('../../../../frontend/node_modules/react/index.js');
  return { AudioAssetMediaViewer: ({ assetId, audioNodeId, onClose }: { assetId: string; audioNodeId: string; onClose: () => void }) =>
    React.createElement('section', { 'aria-label': 'Media viewer', 'data-asset': assetId, 'data-node': audioNodeId }, React.createElement('button', { onClick: onClose }, 'Close viewer')) };
});
const { act } = await import('../../../../frontend/node_modules/react/index.js');
const { createElement: h } = await import('../../../../frontend/node_modules/react/index.js');
const { createRoot } = await import('../../../../frontend/node_modules/react-dom/client.js');
const { AudioPlayerWidget } = await import('../../../../frontend/src/features/content/AudioPlayerWidget');
let root: Root;
afterEach(async () => { await act(async () => root?.unmount()); state.focused = true; state.targetId = '99001'; });
it('shows only the session indicator and opens the canonical viewer with source audio identity', async () => {
  const container = document.createElement('div'); root = createRoot(container);
  await act(async () => root.render(h(AudioPlayerWidget)));
  expect(container.querySelectorAll('button')).toHaveLength(1);
  expect(container.querySelector('[data-testid="audio-session-indicator"]')).not.toBeNull();
  await act(async () => { (container.querySelector('button') as HTMLButtonElement).click(); await vi.dynamicImportSettled(); });
  const viewer = container.querySelector('[aria-label="Media viewer"]');
  expect(viewer?.getAttribute('data-asset')).toBe('99001');
  expect(viewer?.getAttribute('data-node')).toBe('original-audio-node');
  await act(async () => (viewer?.querySelector('button') as HTMLButtonElement).click());
  expect(container.querySelector('[aria-label="Media viewer"]')).toBeNull();
});
it('does not render an idle or unfocused session', async () => {
  const container = document.createElement('div'); root = createRoot(container);
  state.targetId = undefined;
  await act(async () => root.render(h(AudioPlayerWidget)));
  expect(container.textContent).toBe('');
  expect(container.querySelector('button')).toBeNull();
  state.targetId = '99001'; state.focused = false;
  await act(async () => root.render(h(AudioPlayerWidget)));
  expect(container.querySelector('button')).toBeNull();
});
