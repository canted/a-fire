import { materialDocument } from "./materialDocument";
import { visibleEntryLinks } from "./entryLinkPreviews";
import type { TiptapNode } from "./tiptap";
import type { EntryLinkPreview } from "../contracts/linkPreviews";

/** One ordering contract for mosaic tiles and the full-screen media viewer. */
export function entryMediaItems(entry: Parameters<typeof materialDocument>[0]): Array<{ node: TiptapNode; link?: EntryLinkPreview }> {
  const document = materialDocument(entry);
  return [
    ...(document.content ?? []).filter(node => ["image", "audio", "video"].includes(node.type)).map(node => ({ node })),
    ...visibleEntryLinks(document, entry.format_data).map(link => ({ node: { type: "link" }, link })),
  ];
}
