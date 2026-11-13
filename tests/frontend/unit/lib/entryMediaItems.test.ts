import { expect, it } from 'vitest';
import { entryMediaItems } from '../../../../frontend/src/lib/entryMediaItems';
it('keeps mosaic/viewer indices aligned for mixed media, duplicate and dismissed links', () => {
 const entry: Parameters<typeof entryMediaItems>[0] = { content: { type: 'doc', content: [
  { type: 'image', attrs: { src: 'https://example.org/image.png' } },
  { type: 'paragraph', content: [{ type: 'text', text: 'https://example.org/a https://example.org/b https://example.org/a' }] },
  { type: 'audio', attrs: { audioAssetId: 1 } },
 ] }, format_data: { entry_link_previews: [{ url: 'https://example.org/b', hidden: true }] } };
 expect(entryMediaItems(entry).map(item => item.link?.url ?? item.node.type)).toEqual(['image', 'audio', 'https://example.org/a']);
});
