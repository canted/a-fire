import { describe, it, expect, vi } from 'vitest';
import { captureEntryLinks, recoverFailedEntryLinks, entryLinkUrls, visibleEntryLinks } from '../../../../frontend/src/lib/entryLinkPreviews';
const body = (...urls: string[]) => ({ type: 'doc', content: urls.map(url => ({ type: 'paragraph', content: [{ type: 'text', text: 'Work', marks: [{ type: 'link', attrs: { href: url } }] }] })) });
const resolve = vi.fn(async (url: string) => ({ id: 1, url, status: 'ready' as const, title: 'Original title' }));
describe('entry link snapshots', () => {
  it('deduplicates in first occurrence order without losing query or fragment targets', () => {
    expect(entryLinkUrls(body('https://example.org/a?q=1#one', 'https://example.org/b', 'https://example.org/a?q=1#one', 'https://example.org/a?q=1#two'))).toEqual(['https://example.org/a?q=1#one', 'https://example.org/b', 'https://example.org/a?q=1#two']);
  });
  it('retains dismissal and initial metadata through removal, repaste and revalidation, with explicit Undo', async () => {
    resolve.mockClear();
    const content = body('https://example.org/a');
    const first = await captureEntryLinks(content, null, {}, resolve);
    const hidden = await captureEntryLinks(content, first, { dismissed_link_preview_urls: ['https://example.org/a'] }, resolve);
    expect(visibleEntryLinks(content, hidden)).toEqual([]);
    const removed = await captureEntryLinks(body(), hidden, {}, resolve);
    const repasted = await captureEntryLinks(content, removed, {}, resolve);
    expect(visibleEntryLinks(content, repasted)).toEqual([]);
    const restored = await captureEntryLinks(content, repasted, { dismissed_link_preview_urls: [] }, resolve);
    expect(visibleEntryLinks(content, restored)[0].preview?.title).toBe('Original title');
    expect(resolve).toHaveBeenCalledTimes(1);
    expect(visibleEntryLinks(body(), restored)).toEqual([]);
  });
  it('keeps a useful reference when resolution fails and never automatically retries', async () => {
    const failed = vi.fn().mockRejectedValue(new Error('offline'));
    const content = body('https://example.org/a');
    const first = await captureEntryLinks(content, null, {}, failed);
    const saved = await captureEntryLinks(content, first, {}, failed);
    expect(visibleEntryLinks(content, saved)).toEqual([{ url: 'https://example.org/a', hidden: false, preview: null }]);
    expect(failed).toHaveBeenCalledTimes(1);
  });
  it('never trusts incoming metadata or scrapes protected app references', async () => {
    const fetch = vi.fn();
    const saved = await captureEntryLinks(body('https://afire.app/app/projects/1'), null, { entry_link_previews: [{ url: 'https://afire.app/app/projects/1', title: 'Spoof' }] }, fetch);
    expect(fetch).not.toHaveBeenCalled();
    expect(visibleEntryLinks(body('https://afire.app/app/projects/1'), saved)[0].preview).toBeNull();
  });
});

describe('failed entry preview recovery', () => {
  it('repairs visible failures while retaining successful and hidden snapshots', async () => {
    const urls = ['https://example.org/failed', 'https://example.org/ready', 'https://example.org/hidden'];
    const ready = { id: 2, url: urls[1], status: 'ready' as const, title: 'Keep original' };
    const stored = { other: 'retained', entry_link_previews: [
      { url: urls[0], hidden: false, preview: { id: 1, url: urls[0], status: 'failed' as const } },
      { url: urls[1], hidden: false, preview: ready },
      { url: urls[2], hidden: true, preview: null },
    ] };
    const resolver = vi.fn(async (url: string) => ({ id: 1, url, status: 'ready' as const, image_url: 'https://example.org/art.jpg' }));
    const result = await recoverFailedEntryLinks(body(...urls), stored, resolver);
    expect(resolver).toHaveBeenCalledExactlyOnceWith(urls[0]);
    expect(result).toMatchObject({ other: 'retained', entry_link_previews: [{ preview: { image_url: 'https://example.org/art.jpg' } }, { preview: ready }, { hidden: true, preview: null }] });
    expect(stored.entry_link_previews[0].preview?.status).toBe('failed');
  });
  it('keeps the reference usable when recovery fails and ignores removed links', async () => {
    const stored = { entry_link_previews: [{ url: 'https://example.org/a', hidden: false, preview: null }] };
    const resolver = vi.fn().mockRejectedValue(new Error('offline'));
    expect(await recoverFailedEntryLinks(body('https://example.org/a'), stored, resolver)).toBe(stored);
    resolver.mockClear();
    expect(await recoverFailedEntryLinks(body(), stored, resolver)).toBe(stored);
    expect(resolver).not.toHaveBeenCalled();
  });
});
