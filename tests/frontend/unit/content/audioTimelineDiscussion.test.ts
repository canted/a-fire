import { afterEach, expect, it, vi } from 'vitest';
import type { Root } from 'react-dom/client';
const state = vi.hoisted(() => ({ manage: vi.fn(), playback: { targetId: '42', position: 8.5, playing: false, loading: false, worldWidth: 960, pause: vi.fn(), seek: vi.fn(), play: vi.fn() } }));
vi.mock('../../../../frontend/src/hooks/useAudioComments', () => ({ useAudioReplyManagement: () => ({ trigger: state.manage, isMutating: false, error: null }) }));
vi.mock('../../../../frontend/node_modules/expo-router', async () => {
  const React = await import(String('../../../../frontend/node_modules/react/index.js'));
  return { Link: ({ children, href }: any) => React.cloneElement(children, { href }) };
});
vi.mock('../../../../frontend/src/components/Icon', () => ({ Icon: () => null }));
vi.mock('../../../../frontend/src/hooks/useAudioPlayback', () => ({ useAudioPlayback: () => state.playback }));
vi.mock('../../../../frontend/src/components/RoomIcon', () => ({ RoomIcon: () => null }));
vi.mock('../../../../frontend/src/components/ObjectIdentity', () => ({ ObjectIdentity: () => null }));
vi.mock('../../../../frontend/src/features/rooms/AuthorStripe', async () => {
  const React = await import(String('../../../../frontend/node_modules/react/index.js'));
  return { AuthorStripe: ({ name }: { name: string }) => React.createElement('span', { 'data-author-stripe': name }) };
});
vi.mock('../../../../frontend/src/components/UserIdentity', async () => {
  const React = await import(String('../../../../frontend/node_modules/react/index.js'));
  return { UserIdentityName: ({ username }: { username: string }) => React.createElement('span', { 'data-reply-author': true }, username) };
});
vi.mock('../../../../frontend/src/features/content/AudioTimelineCommentMarker', async () => {
  const React = await import(String('../../../../frontend/node_modules/react/index.js'));
  return { AudioTimelineCommentMarker: ({ expanded, text, label, onPress }: any) => React.createElement('button', { 'aria-label': label, onClick: onPress }, expanded ? React.createElement('span', { 'data-preview': true }, text) : null) };
});
vi.mock('../../../../frontend/src/components/UserAvatar', () => ({ UserAvatar: () => null }));
vi.mock('../../../../frontend/src/components/PopupMenu', async () => {
  const React = await import(String('../../../../frontend/node_modules/react/index.js'));
  return { PopupMenu: ({ open, actions, children }: { children?: unknown; open: boolean; actions: { id: string; content?: unknown; label: string; onSelect: () => void }[] }) => open ? React.createElement('div', { role: 'menu' }, children, actions.map(action => React.createElement('button', { key: action.id, onClick: action.onSelect }, action.content ?? action.label))) : null };
});
vi.mock('../../../../frontend/src/features/content/DocumentContent', () => ({ DocumentContent: () => null }));
vi.mock('../../../../frontend/src/features/content/DocumentMedia', async () => {
  const React = await import(String('../../../../frontend/node_modules/react/index.js'));
  return { DocumentMedia: ({ audioTimeline, audioTimelineAction }: { audioTimeline: unknown; audioTimelineAction?: unknown }) => React.createElement('div', null, typeof audioTimeline === 'function' ? audioTimeline(320, state.playback.worldWidth) : audioTimeline, audioTimelineAction) };
});
vi.mock('../../../../frontend/src/components/Input', async () => {
  const React = await import(String('../../../../frontend/node_modules/react/index.js'));
  return { Input: ({ value, onChangeText, ref }: { value: string; onChangeText: (text: string) => void; ref: unknown }) => React.createElement('textarea', { ref, value, onChange: (event: { target: { value: string } }) => onChangeText(event.target.value) }) };
});
vi.mock('../../../../frontend/node_modules/react-native', async () => {
  const React = await import(String('../../../../frontend/node_modules/react/index.js'));
  return { Platform: { OS: 'web' }, StyleSheet: { create: (value: unknown) => value, flatten: (value: unknown) => value },
    View: ({ children }: { children: unknown }) => React.createElement('div', null, children),
    Text: ({ children }: { children: unknown }) => React.createElement('span', null, children),
    Pressable: ({ children, onPress, disabled, accessibilityLabel, href }: any) => React.createElement(href ? 'a' : 'button', { href, onClick: onPress, disabled, 'aria-label': accessibilityLabel }, children) };
});
const { act, createElement: h } = await import(String('../../../../frontend/node_modules/react/index.js'));
const { createRoot } = await import(String('../../../../frontend/node_modules/react-dom/client.js'));
const { AudioTimelineDiscussion } = await import('../../../../frontend/src/features/content/AudioTimelineDiscussion');
let root: Root;
afterEach(async () => { await act(async () => root?.unmount()); vi.clearAllMocks(); state.playback.position = 8.5; state.playback.playing = false; state.playback.worldWidth = 960; });
const messages = [{ id: 'near', assetId: '42', seconds: 4.2, author: 'Jon', body: 'Separate nearby comment' }, { id: '1', assetId: '42', seconds: 4, author: 'Maya', body: 'Keep this entrance' }, { id: '2', assetId: 'other', seconds: 5, author: 'Alex', body: 'Different file' }];
it('filters to the active audio and seeks through its existing session player', async () => {
  const container = document.createElement('div'); root = createRoot(container);
  await act(async () => root.render(h(AudioTimelineDiscussion, { node: { type: 'audio', attrs: { audioAssetId: 42 } }, duration: 30, audience: 'Only you', messages })));
  expect(container.textContent).not.toContain('Keep this entrance');
  expect(container.textContent).not.toContain('Different file');
  await act(async () => container.querySelector<HTMLButtonElement>('[aria-label^="1 comment at 0:04"]')!.click());
  expect(state.playback.seek).toHaveBeenCalledWith(4);
  expect(container.querySelector('[role="menu"]')?.textContent).toContain('Keep this entrance');
  expect(container.querySelector('[data-author-stripe="Maya"]')).not.toBeNull();
  expect(container.querySelector('[data-reply-author]')?.textContent).toBe('Maya');
  expect(container.querySelector('[role="menu"]')?.textContent).not.toContain('Maya ·');
  expect(container.querySelector('[role="menu"]')?.textContent).not.toContain('Separate nearby comment');
  expect(container.querySelectorAll('[aria-label^="1 comment at"]')).toHaveLength(2);
});
it('retains the chosen timestamp and draft after a failed save, allowing retry', async () => {
  const save = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(undefined);
  const container = document.createElement('div'); document.body.append(container); root = createRoot(container);
  const props = { node: { type: 'audio', attrs: { audioAssetId: 42 } }, duration: 30, audience: 'Only you', messages, onAdd: save };
  await act(async () => root.render(h(AudioTimelineDiscussion, props)));
  await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="Comment at 0:08"]')!.click());
  expect(state.playback.pause).toHaveBeenCalledOnce();
  const field = container.querySelector('textarea')!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(field, 'Bring the bass forward');
    field.dispatchEvent(new Event('input', { bubbles: true }));
  });
  state.playback.position = 15;
  await act(async () => root.render(h(AudioTimelineDiscussion, props)));
  const send = () => [...container.querySelectorAll('button')].find(button => button.textContent === 'Save comment')!.click();
  await act(async () => send());
  expect(save).toHaveBeenLastCalledWith({ assetId: '42', seconds: 8.5, body: 'Bring the bass forward' });
  expect(container.textContent).toContain('Could not save your comment');
  expect(field.value).toBe('Bring the bass forward');
  await act(async () => send());
  expect(container.querySelector('textarea')).toBeNull();
  container.remove();
});


it('edits and deletes only authored comments while preserving the edit revision', async () => {
  const edit = vi.fn().mockResolvedValue(undefined), remove = vi.fn().mockResolvedValue(undefined), add = vi.fn();
  const container = document.createElement('div'); document.body.append(container); root = createRoot(container);
  const props = { node: { type: 'audio', attrs: { audioAssetId: 42 } }, duration: 30, audience: 'Only you',
    messages: [{ ...messages[1], canEdit: true, revision: 10 }], onAdd: add, onEdit: edit, onDelete: remove };
  await act(async () => root.render(h(AudioTimelineDiscussion, props)));
  await act(async () => container.querySelector<HTMLButtonElement>('[aria-label^="1 comment at 0:04"]')!.click());
  await act(async () => [...container.querySelectorAll('button')].find(button => button.textContent === 'Edit comment')!.click());
  const field = container.querySelector('textarea')!;
  expect(field.value).toBe('Keep this entrance');
  await act(async () => { Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(field, 'A revised entrance'); field.dispatchEvent(new Event('input', { bubbles: true })); });
  await act(async () => [...container.querySelectorAll('button')].find(button => button.textContent === 'Save comment')!.click());
  expect(edit).toHaveBeenCalledWith('1', 'A revised entrance', 10);
  expect(add).not.toHaveBeenCalled();
  await act(async () => container.querySelector<HTMLButtonElement>('[aria-label^="1 comment at 0:04"]')!.click());
  await act(async () => [...container.querySelectorAll('button')].find(button => button.textContent === 'Delete comment')!.click());
  expect(remove).toHaveBeenCalledWith('1', 10);
  container.remove();
});


it('keeps author management available in the reply area without loading the removed audio', async () => {
  const { AudioReplyActions } = await import('../../../../frontend/src/features/entries/AudioReplyActions');
  state.manage.mockResolvedValue(undefined);
  const container = document.createElement('div'); document.body.append(container); root = createRoot(container);
  const reply = { id: 7, revision: 10, can_edit: true, user: { id: 2, username: 'You' }, content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'audioTimestamp', attrs: { audioAssetId: 99, seconds: 3 } }, { type: 'text', text: 'Orphaned comment' }] }, { type: 'image', attrs: { src: '/uploads/kept-image' } }] } };
  await act(async () => root.render(h(AudioReplyActions, { entryId: '42', reply })));
  await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="Manage audio comment"]')!.click());
  await act(async () => [...container.querySelectorAll('button')].find(button => button.textContent === 'Edit comment')!.click());
  expect(container.querySelector('textarea')!.value).toBe('Orphaned comment');
  await act(async () => [...container.querySelectorAll('button')].find(button => button.textContent === 'Save comment')!.click());
  expect(state.manage).toHaveBeenCalledWith(expect.objectContaining({ id: 7, revision: 10, content: expect.objectContaining({ content: expect.arrayContaining([{ type: 'image', attrs: { src: '/uploads/kept-image' } }]) }) }));
  await act(async () => root.render(h(AudioReplyActions, { entryId: '42', reply: { ...reply, revision: 11 } })));
  await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="Manage audio comment"]')!.click());
  await act(async () => [...container.querySelectorAll('button')].find(button => button.textContent === 'Delete comment')!.click());
  expect(state.manage).toHaveBeenLastCalledWith(expect.objectContaining({ id: 7, revision: 11, deleted: true }));
  await act(async () => root.render(h(AudioReplyActions, { entryId: '42', reply: { ...reply, can_edit: false } })));
  expect(container.querySelector('button')).toBeNull();
  container.remove();
});

it('links the authorized Room and requests the viewer to reveal the focused comment form', async () => {
  const reveal = vi.fn(), navigate = vi.fn();
  const container = document.createElement('div'); document.body.append(container); root = createRoot(container);
  await act(async () => root.render(h(AudioTimelineDiscussion, {
    node: { type: 'audio', attrs: { audioAssetId: 42 } }, duration: 30, audience: 'Studio', messages,
    room: { id: 101, name: 'Studio' }, onAdd: vi.fn(), onComposeVisible: reveal, onNavigate: navigate,
  })));
  expect(container.querySelector('a')?.getAttribute('href')).toBe('/app/rooms/101');
  await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="Comment at 0:08"]')!.click());
  await vi.waitFor(() => expect(reveal).toHaveBeenCalledOnce());
  expect(document.activeElement).toBe(container.querySelector('textarea'));
  container.querySelector('a')!.addEventListener('click', event => event.preventDefault());
  await act(async () => container.querySelector('a')!.click());
  expect(navigate).toHaveBeenCalledOnce();
  container.remove();
});

it('retains overlapping comment previews for a minimum open time, without author copy or opening a popup', async () => {
  const container = document.createElement('div'); root = createRoot(container);
  const props = { node: { type: 'audio', attrs: { audioAssetId: 42 } }, duration: 30, audience: 'Studio', messages };
  const render = async () => act(async () => root.render(h(AudioTimelineDiscussion, props)));
  Object.assign(state.playback, { playing: true, position: 4.1 });
  await render();
  expect(container.querySelector('[data-preview]')?.textContent).toBe('Keep this entrance');
  expect(container.querySelector('[role="menu"]')).toBeNull();
  state.playback.position = 4.3;
  await render();
  expect([...container.querySelectorAll('[data-preview]')].map(node => node.textContent)).toEqual(['Keep this entrance', 'Separate nearby comment']);
  state.playback.position = 8.7;
  await render();
  expect([...container.querySelectorAll('[data-preview]')].map(node => node.textContent)).toEqual(['Separate nearby comment']);
  state.playback.position = 8.9;
  await render();
  expect(container.querySelector('[data-preview]')).toBeNull();
  Object.assign(state.playback, { playing: false, position: 4.3 });
  await render();
  expect(container.querySelector('[data-preview]')).toBeNull();
});

it('collapses at the pill right edge in either zoom mode, rather than on a fixed timer', async () => {
  const container = document.createElement('div'); root = createRoot(container);
  const props = { node: { type: 'audio', attrs: { audioAssetId: 42 } }, duration: 30, audience: 'Studio', messages: [messages[1]] };
  const render = async () => act(async () => root.render(h(AudioTimelineDiscussion, props)));
  for (const [worldWidth, edgeTime] of [[960, 8.6875], [320, 18.0625]]) {
    Object.assign(state.playback, { playing: true, worldWidth, position: edgeTime - 0.02 });
    await render();
    expect(container.querySelectorAll('[data-preview]')).toHaveLength(1);
    state.playback.position = edgeTime + 0.02;
    await render();
    expect(container.querySelectorAll('[data-preview]')).toHaveLength(0);
  }
});
it('retains the minimum open time when the cursor crosses a narrow pill sooner', async () => {
  const container = document.createElement('div'); root = createRoot(container);
  const props = { node: { type: 'audio', attrs: { audioAssetId: 42 } }, duration: 30, audience: 'Studio', messages: [messages[1]] };
  const render = async () => act(async () => root.render(h(AudioTimelineDiscussion, props)));
  Object.assign(state.playback, { playing: true, worldWidth: 9600, position: 5 });
  await render();
  expect(container.querySelectorAll('[data-preview]')).toHaveLength(1);
  state.playback.position = 6.01;
  await render();
  expect(container.querySelectorAll('[data-preview]')).toHaveLength(0);
});
