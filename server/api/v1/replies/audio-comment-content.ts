import { audioCommentText, audioCommentAnchor } from "../../../../frontend/src/lib/audioComments"
import { BadRequestException } from "@nestjs/common"
import type { Prisma } from "@prisma/client"

export function audioCommentDocument(entryId: number, assetId: number, seconds: number, body: unknown, title?: string) {
  if (typeof body !== "string" || !body.trim() || body.length > 10000) throw new BadRequestException("Write a comment of up to 10,000 characters")
  return { type: "doc" as const, content: [{ type: "paragraph", content: [
    { type: "audioTimestamp", attrs: { audioAssetId: String(assetId), seconds, sourcePath: `/app/entries/${entryId}`, ...(title ? { title } : {}) } },
    { type: "text", text: ` ${body.trim()}` },
  ] }] }
}
export function audioIds(content: unknown): number[] {
  const ids: number[] = []
  const walk = (node: unknown) => {
    if (Array.isArray(node)) { node.forEach(walk); return }
    if (!node || typeof node !== "object") return
    const value = node as { type?: string; attrs?: { audioAssetId?: unknown }; content?: unknown[] }
    if (value.type === "audio" && Number.isSafeInteger(Number(value.attrs?.audioAssetId))) ids.push(Number(value.attrs!.audioAssetId))
    if (value.content) walk(value.content)
  }
  walk(content); return ids
}
/** Current published discussion attachments are part of the same entry context. */
export async function entryAudioContext(tx: Prisma.TransactionClient, entryId: number) {
  const entry = await tx.entry.findUnique({ where: { id: entryId } })
  const document = await tx.document.findFirst({ where: { docable_type: "Post", docable_id: entryId } })
  const replies = await tx.reply.findMany({ where: { entry_id: entryId, status: "published" }, include: { user: true } })
  const replyDocuments = await tx.document.findMany({ where: { docable_type: "Reply", docable_id: { in: replies.map(reply => reply.id) } }, select: { docable_id: true, content: true } })
  return { ids: [...new Set(audioIds([document?.content, entry?.shared_feedback, ...replyDocuments.map(document => document.content)]))], replyDocuments, replies }
}
export async function assertAudioOnEntry(tx: Prisma.TransactionClient, entryId: number, assetId: number, seconds: number) {
  const context = await entryAudioContext(tx, entryId)
  if (!context.ids.includes(assetId)) throw new BadRequestException("This audio is no longer attached to this entry")
  const asset = await tx.audioAsset.findUnique({ where: { id: assetId } })
  if (!asset || !Number.isFinite(seconds) || seconds < 0 || seconds * 1000 > (asset.duration_ms ?? 0)) throw new BadRequestException("Choose a time within this audio")
}

export async function entryAudioComments(db: Prisma.TransactionClient, entryId: number, content: unknown) {
  const rows = await db.audioAnnotation.findMany({ where: { audio_asset_id: { in: audioIds(content) }, reply: { entry_id: entryId, status: "published" } }, include: { reply: { include: { user: true } } }, orderBy: { id: "asc" } })
  const documents = rows.length ? await db.document.findMany({ where: { docable_type: "Reply", docable_id: { in: rows.map(row => row.reply_id) } }, select: { docable_id: true, content: true } }) : []
  const byReply = new Map(documents.map(document => [document.docable_id, document.content]))
  return rows.map(row => ({ id: String(row.reply_id), assetId: String(row.audio_asset_id), seconds: row.anchor_ms / 1000,
    author: row.reply.user?.username ?? "Former member", authorId: row.reply.user_id, body: audioCommentText(byReply.get(row.reply_id)), revision: row.reply.updated_at.getTime() }))
}

/** Ordinary timestamped replies join the same timeline without creating a second message. */
export async function linkTimestampedReply(tx: Prisma.TransactionClient, entryId: number, replyId: number, userId: number, content: unknown) {
  const anchor = audioCommentAnchor(content)
  if (!anchor || await tx.audioAnnotation.findFirst({ where: { reply_id: replyId } })) return
  const context = await entryAudioContext(tx, entryId)
  if (!context.ids.includes(anchor.assetId)) return
  const asset = await tx.audioAsset.findUnique({ where: { id: anchor.assetId } })
  if (!asset || anchor.seconds * 1000 > (asset.duration_ms ?? 0)) return
  await tx.audioAnnotation.create({ data: { reply_id: replyId, audio_asset_id: anchor.assetId, anchor_ms: Math.round(anchor.seconds * 1000), tolerance_ms: 0, created_by_id: userId, created_at: new Date() } })
}
