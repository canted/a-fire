import { expect, it } from 'vitest';
const { act, createElement: h } = await import(String('../../../../frontend/node_modules/react/index.js'));
const { createRoot } = await import(String('../../../../frontend/node_modules/react-dom/client.js'));
const { MobilePreview } = await import('../../../../frontend/.storybook/MobilePreview');
const { StoryTheme } = await import('../../../../frontend/.storybook/StoryTheme');
it('passes the selected Storybook theme into the actual mobile viewport story', async () => {
  const container = document.createElement('div'), root = createRoot(container);
  for (const theme of ['dark', 'light'] as const) {
    await act(async () => root.render(h(StoryTheme.Provider, { value: theme }, h(MobilePreview, { story: 'waveform-pins', group: 'expo-audio-media-viewer-comments' }))));
    const source = new URL(container.querySelector('iframe')!.getAttribute('src')!, 'http://localhost/');
    expect(source.searchParams.get('globals')).toBe(`theme:${theme}`);
    expect(source.searchParams.get('id')).toBe('expo-audio-media-viewer-comments--waveform-pins');
  }
  await act(async () => root.unmount());
});
