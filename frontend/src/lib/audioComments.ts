import type { TiptapDoc } from "./tiptap";
export type AudioComment = { id: string; assetId: string; seconds: number; body: string; author: string; avatarUrl?: string | null; authorId?: number; revision: number; canEdit: boolean; content?: TiptapDoc };
/** Timestamp markers are metadata; editable comment text consists only of text nodes. */
export function audioCommentText(value: unknown): string {
  if (!value || typeof value !== "object") return "";
  const node = value as { type?: string; text?: string; content?: unknown[] };
  if (node.type === "text") return node.text ?? "";
  return (node.content ?? []).map(audioCommentText).join(node.type === "doc" ? "\n" : "").trim();
}
export function audioCommentAnchor(value: unknown): { assetId: number; seconds: number; title?: string } | undefined {
  if (!value || typeof value !== "object") return;
  const node = value as { type?: string; attrs?: { audioAssetId?: unknown; seconds?: unknown; title?: unknown }; content?: unknown[] };
  const assetId = Number(node.attrs?.audioAssetId), seconds = Number(node.attrs?.seconds);
  if (node.type === "audioTimestamp" && Number.isSafeInteger(assetId) && assetId > 0 && Number.isFinite(seconds) && seconds >= 0) return { assetId, seconds, ...(typeof node.attrs?.title === "string" ? { title: node.attrs.title } : {}) };
  return node.content?.map(audioCommentAnchor).find(Boolean);
}
