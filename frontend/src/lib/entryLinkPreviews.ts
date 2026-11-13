import { plainTextLinkNodes } from "./linkPreviewDetection";
import type { LinkPreview, EntryLinkPreview } from '../contracts/linkPreviews';
export type { EntryLinkPreview } from '../contracts/linkPreviews';
import type { TiptapDoc, TiptapNode } from './tiptap';

/** Preserve query/fragment navigation. A marked label is not another destination. */
export function entryLinkUrls(content: unknown): string[] {
  const urls = new Set<string>();
  const add = (value: unknown) => {
    if (typeof value !== 'string') return;
    try { const url = new URL(value); if (/^https?:$/.test(url.protocol) && !url.username && !url.password) urls.add(url.href); } catch { /* Not a URL. */ }
  };
  const walk = (node: TiptapNode) => {
    const marks = node.marks?.filter(mark => mark.type === 'link') ?? [];
    if (marks.length) marks.forEach(mark => add(mark.attrs?.href));
    else if (node.type === 'text' && node.text) {
      for (const part of plainTextLinkNodes(node.text)) part.marks?.forEach(mark => add(mark.attrs?.href));
    }
    node.content?.forEach(walk);
  };
  (content as TiptapDoc | null)?.content?.forEach(walk);
  return [...urls];
}
export function entryLinkSnapshots(data: unknown): EntryLinkPreview[] {
  const value = (data as { entry_link_previews?: unknown } | null)?.entry_link_previews;
  return Array.isArray(value) ? value.filter((item): item is EntryLinkPreview => !!item && typeof item.url === 'string' && typeof item.hidden === 'boolean') : [];
}
export function visibleEntryLinks(content: unknown, data: unknown): EntryLinkPreview[] {
  const snapshots = new Map(entryLinkSnapshots(data).map(item => [item.url, item]));
  return entryLinkUrls(content).map(url => snapshots.get(url) ?? { url, hidden: false }).filter(item => !item.hidden);
}

/** Recover visible failures through the server cache while preserving successful snapshots and dismissals. */
export async function recoverFailedEntryLinks(content: unknown, data: Record<string, unknown> | null, resolve: (url: string) => Promise<LinkPreview>) {
  const active = new Set(entryLinkUrls(content));
  const snapshots = entryLinkSnapshots(data);
  let changed = false;
  const recovered = await Promise.all(snapshots.map(async item => {
    if (item.hidden || !active.has(item.url) || item.preview?.status === 'ready' || /^\/app(?:\/|$)/.test(new URL(item.url).pathname)) return item;
    try {
      const preview = await resolve(item.url);
      if (preview.status !== 'ready') return item;
      changed = true;
      return { ...item, preview };
    } catch { return item; }
  }));
  return changed ? { ...data, entry_link_previews: recovered } : data;
}
/** Capture metadata once per entry/URL; retained tombstones survive removing the body link. */
export async function captureEntryLinks(content: unknown, stored: unknown, incoming: Record<string, unknown> | null, resolve: (url: string) => Promise<LinkPreview>) {
  const retained = new Map(entryLinkSnapshots(stored).map(item => [item.url, { ...item }]));
  const dismissals = incoming?.dismissed_link_preview_urls;
  const hidden = Array.isArray(dismissals) ? new Set(dismissals.filter((url): url is string => typeof url === 'string')) : null;
  for (const item of retained.values()) if (hidden) item.hidden = hidden.has(item.url);
  for (const url of entryLinkUrls(content)) {
    if (retained.has(url)) continue;
    let preview: LinkPreview | null = null;
    // Private app routes get a reference tile without scraping protected destinations.
    if (!/^\/app(?:\/|$)/.test(new URL(url).pathname)) {
      try { preview = await resolve(url); } catch { /* Saving the reference must succeed. */ }
    }
    retained.set(url, { url, hidden: hidden?.has(url) ?? false, preview });
  }
  const data = { ...incoming };
  delete data.dismissed_link_preview_urls;
  delete data.entry_link_previews;
  if (retained.size) data.entry_link_previews = [...retained.values()];
  return Object.keys(data).length ? data : null;
}
