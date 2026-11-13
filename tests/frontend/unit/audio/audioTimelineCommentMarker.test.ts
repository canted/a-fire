import { afterEach, expect, it, vi } from 'vitest';
import type { Root } from 'react-dom/client';
const motion = vi.hoisted(() => ({ reduced: false, animations: [] as Array<{ duration: number; finish?: (result: { finished: boolean }) => void }> }));
vi.mock('../../../../frontend/node_modules/react-native', async () => {
  const React = await import(String('../../../../frontend/node_modules/react/index.js'));
  const View = ({ children }: any) => React.createElement('div', null, children);
  return { View, Text: ({ children }: any) => React.createElement('span', null, children),
    StyleSheet: { create: (styles: unknown) => styles }, Easing: { cubic: 'cubic', quad: 'quad', out: (value: unknown) => value, inOut: (value: unknown) => value },
    Animated: { View, Value: class { interpolate() { return 20; } }, timing: (_value: unknown, config: { duration: number }) => {
      const animation = { duration: config.duration, finish: undefined as undefined | ((result: { finished: boolean }) => void) };
      motion.animations.push(animation);
      return { start: (finish: typeof animation.finish) => { animation.finish = finish; if (!config.duration) finish?.({ finished: true }); }, stop: vi.fn() };
    } },
  };
});
vi.mock('../../../../frontend/src/components/Button', async () => {
  const React = await import(String('../../../../frontend/node_modules/react/index.js'));
  return { Button: ({ children }: any) => React.createElement('button', null, children) };
});
vi.mock('../../../../frontend/src/components/UserAvatar', () => ({ UserAvatar: () => null }));
vi.mock('../../../../frontend/src/hooks/useReducedMotion', () => ({ useReducedMotion: () => motion.reduced }));
const { act, createElement: h } = await import(String('../../../../frontend/node_modules/react/index.js'));
const { createRoot } = await import(String('../../../../frontend/node_modules/react-dom/client.js'));
const { AudioTimelineCommentMarker } = await import('../../../../frontend/src/features/content/AudioTimelineCommentMarker');
let root: Root;
let container: HTMLDivElement;
async function render(expanded: boolean) {
  if (!root) { container = document.createElement('div'); root = createRoot(container); }
  await act(async () => root.render(h(AudioTimelineCommentMarker, { expanded, previewWidth: 160, text: 'Keep this entrance', username: 'Maya', label: 'Comment', selected: false, hitSlop: 0, onPress() {}, anchor() {} })));
}
afterEach(async () => { await act(async () => root?.unmount()); root = undefined as never; motion.animations = []; motion.reduced = false; });
it('retains the comment copy through the entire collapse, then removes it on completion', async () => {
  await render(true);
  await render(false);
  const collapse = motion.animations.at(-1)!;
  expect(collapse.duration).toBe(190);
  expect(container.textContent).toContain('Keep this entrance');
  await act(async () => collapse.finish?.({ finished: true }));
  expect(container.textContent).not.toContain('Keep this entrance');
});
it('ignores a cancelled collapse after the marker reopens', async () => {
  await render(true);
  await render(false);
  const cancelled = motion.animations.at(-1)!;
  await render(true);
  await act(async () => cancelled.finish?.({ finished: true }));
  expect(container.textContent).toContain('Keep this entrance');
});
it('removes the copy immediately under reduced motion', async () => {
  motion.reduced = true;
  await render(true);
  await render(false);
  expect(motion.animations.at(-1)!.duration).toBe(0);
  expect(container.textContent).not.toContain('Keep this entrance');
});
