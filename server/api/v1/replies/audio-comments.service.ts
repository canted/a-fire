import { entryContentAfterRichBodyEdit } from "../../../../frontend/src/lib/materialNodes"
import type { TiptapDoc } from "../../../../frontend/src/lib/tiptap"
import { presentImageDocuments } from "../uploads/image-presentation"
import { entryMembershipMap, serializeEntryUser } from "../entries/entry-user-presentation"
import { AudioAssetsService } from "../audio-assets/audio-assets.service"
import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, NotFoundException } from "@nestjs/common"
import { PrismaService } from "../../../prisma/prisma.service"
import { RoomAccessService } from "../rooms/room-access.service"
import { canReadProjectEntry, canCommentOnProjectEntry, isProjectEntry } from "../projects/project-access"
import { canReplyToEntry } from "./reply-access"
import { RepliesService } from "./replies.service"
import { audioCommentDocument, entryAudioContext } from "./audio-comment-content"
import { audioCommentText, audioCommentAnchor } from "../../../../frontend/src/lib/audioComments"
@Injectable()
export class AudioCommentsService {
  @Inject(PrismaService) private readonly prisma!: PrismaService
  @Inject(RoomAccessService) private readonly access!: RoomAccessService
  @Inject(AudioAssetsService) private readonly audio!: AudioAssetsService
  @Inject(RepliesService) private readonly replies!: RepliesService
  private async parent(entryId: number, userId: number) {
    const entry = await this.prisma.entry.findUnique({ where: { id: entryId } })
    if (!entry || !(isProjectEntry(entry) ? await canReadProjectEntry(this.prisma, entry, userId) : await canReplyToEntry(this.access, entry, userId))) throw new NotFoundException("Entry unavailable")
    return entry
  }
  async list(entryId: number, userId: number, assetId?: number) {
    const entry = await this.parent(entryId, userId)
    if (assetId !== undefined && (!Number.isSafeInteger(assetId) || assetId <= 0)) throw new BadRequestException("Invalid audio")
    const { ids: attached, replyDocuments: documents, replies } = await entryAudioContext(this.prisma, entryId)
    const annotations = await this.prisma.audioAnnotation.findMany({ where: { audio_asset_id: { in: assetId ? attached.filter(id => id === assetId) : attached }, reply: { entry_id: entryId, status: "published" } }, orderBy: [{ anchor_ms: "asc" }, { id: "asc" }] })
    const byReply = new Map(annotations.map(annotation => [annotation.reply_id, { audio_asset_id: annotation.audio_asset_id, anchor_ms: annotation.anchor_ms }]))
    for (const document of documents) {
      const anchor = audioCommentAnchor(document.content)
      if (anchor && attached.includes(anchor.assetId) && (assetId === undefined || assetId === anchor.assetId) && !byReply.has(document.docable_id)) byReply.set(document.docable_id, { audio_asset_id: anchor.assetId, anchor_ms: Math.round(anchor.seconds * 1000) })
    }
    const replyMap = new Map(replies.map(reply => [reply.id, reply]))
    const documentMap = new Map(documents.map(document => [document.docable_id, document.content]))
    const presented = await presentImageDocuments(this.prisma, [...byReply.keys()].map(id => documentMap.get(id)))
    const presentedMap = new Map([...byReply.keys()].map((id, index) => [id, presented[index]]))
    const memberships = await entryMembershipMap(this.prisma, entry.room_id, replies.flatMap(reply => reply.user_id ? [reply.user_id] : []))
    const comments = [...byReply].flatMap(([replyId, annotation]) => {
      const reply = replyMap.get(replyId)
      if (!reply) return []
      const user = reply.user ? serializeEntryUser(reply.user, memberships.get(`${reply.user_id}:${entry.room_id}`)) : null
      return [{ id: String(reply.id), assetId: String(annotation.audio_asset_id), seconds: annotation.anchor_ms / 1000,
        body: audioCommentText(documentMap.get(replyId)), author: user?.display_username ?? user?.username ?? "Former member",
        content: presentedMap.get(replyId), avatarUrl: user?.display_avatar_url ?? user?.avatar_url, authorId: reply.user_id, revision: reply.updated_at.getTime(), canEdit: reply.user_id === userId }]
    })
    return { comments: comments.sort((a, b) => a.seconds - b.seconds || Number(a.id) - Number(b.id)), canAdd: (assetId === undefined || attached.includes(assetId)) && (isProjectEntry(entry) ? await canCommentOnProjectEntry(this.prisma, entry, userId) : true), room: entry.room_id ? await this.prisma.room.findUnique({ where: { id: entry.room_id }, select: { id: true, name: true } }) : null }
  }
  async create(entryId: number, userId: number, input: { assetId?: unknown; seconds?: unknown; body?: unknown }) {
    await this.parent(entryId, userId)
    const assetId = Number(input.assetId), seconds = Number(input.seconds)
    if (!Number.isSafeInteger(assetId) || assetId <= 0) throw new BadRequestException("Invalid audio")
    const asset = await this.audio.getAudioAssetForUser(assetId, userId)
    return this.replies.create(entryId, userId, { content: audioCommentDocument(entryId, assetId, seconds, input.body, asset.blob.filename), status: "published" }, { assetId, seconds })
  }
  async update(entryId: number, replyId: number, userId: number, input: { body?: unknown; revision?: unknown; deleted?: unknown }) {
    const entry = await this.parent(entryId, userId)
    let annotation: { audio_asset_id: number; anchor_ms: number } | null = await this.prisma.audioAnnotation.findFirst({ where: { reply_id: replyId, reply: { entry_id: entryId, status: "published" } } })
    const document = await this.prisma.document.findFirst({ where: { docable_type: "Reply", docable_id: replyId } })
    const historicalAnchor = audioCommentAnchor(document?.content)
    if (!annotation && historicalAnchor) annotation = { audio_asset_id: historicalAnchor.assetId, anchor_ms: historicalAnchor.seconds * 1000 }
    const reply = await this.prisma.reply.findUnique({ where: { id: replyId } })
    if (!annotation || !reply || reply.entry_id !== entryId || reply.status !== "published") throw new NotFoundException("Comment unavailable")
    if (reply.user_id !== userId) throw new ForbiddenException("Only the author can change this comment")
    if (typeof input.revision !== "number" || input.revision !== reply.updated_at.getTime()) throw new ConflictException("This comment changed. Reload before editing.")
    // Annotation rows may outlive a removed attachment; their Room reply remains editable.
    return this.replies.update(entry.id, replyId, userId, { expected_revision: input.revision,
      status: input.deleted === true ? "deleted" : "published",
      ...(input.deleted === true ? { content: document?.content } : { content: entryContentAfterRichBodyEdit((document?.content ?? { type: "doc", content: [] }) as TiptapDoc, audioCommentDocument(entryId, annotation.audio_asset_id, annotation.anchor_ms / 1000, input.body, historicalAnchor?.title)) }),
    })
  }
}
