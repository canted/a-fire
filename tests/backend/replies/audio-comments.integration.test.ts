import { audioCommentAnchor } from "../../../frontend/src/lib/audioComments"
import { AudioAssetsService } from "@server/api/v1/audio-assets/audio-assets.service"
import "reflect-metadata"
import { withTestDependencies } from "@tests/backend/helpers/service"
import { PrismaClient } from "@prisma/client"
import { randomUUID } from "node:crypto"
import { expect, it, vi } from "vitest"
import { AudioCommentsService } from "@server/api/v1/replies/audio-comments.service"
import { RepliesService } from "@server/api/v1/replies/replies.service"
import { audioCommentDocument } from "@server/api/v1/replies/audio-comment-content"
import { ProjectEntriesService } from "@server/api/v1/projects/project-entries.service"
import { RoomAccessService } from "@server/api/v1/rooms/room-access.service"
import { UploadsService } from "@server/api/v1/uploads/uploads.service"

it("persists scoped comments, silently copies selections, links Room replies and retains independent author management", async () => {
  const prisma = new PrismaClient(), rollback = new Error("rollback audio comment fixtures")
  try {
    await prisma.$transaction(async tx => {
      const now = new Date(), prefix = randomUUID()
      const owner = await tx.user.create({ data: { email: `${prefix}@audio.test`, username: "Owner", created_at: now, updated_at: now } })
      const reviewer = await tx.user.create({ data: { email: `${prefix}-reviewer@audio.test`, username: "Reviewer", created_at: now, updated_at: now } })
      const outsider = await tx.user.create({ data: { email: `${prefix}-outsider@audio.test`, username: "Outsider", created_at: now, updated_at: now } })
      const room = await tx.room.create({ data: { name: "Studio", owner_id: owner.id, created_at: now, updated_at: now } })
      await tx.roomMembership.createMany({ data: [owner, reviewer].map(user => ({ room_id: room.id, user_id: user.id, created_at: now, updated_at: now })) })
      const project = await tx.project.create({ data: { owner_id: owner.id, name: "Private", created_at: now, updated_at: now } })
      const entry = await tx.entry.create({ data: { user_id: owner.id, project_id: project.id, creation_origin: "project_material", status: "published", created_at: now, updated_at: now } })
      const blob = await tx.activeStorageBlob.create({ data: { key: prefix, filename: "test.mp3", content_type: "audio/mpeg", byte_size: 100, service_name: "test", created_at: now } })
      const asset = await tx.audioAsset.create({ data: { source_type: "Post", source_id: entry.id, owner_id: owner.id, blob_id: blob.id, title: "Sketch", original_filename: "test.mp3", duration_ms: 25000, processing_status: "ready", created_at: now, updated_at: now } })
      await tx.activeStorageAttachment.create({ data: { record_type: "Post", record_id: entry.id, blob_id: blob.id, name: "audio", created_at: now } })
      await tx.document.create({ data: { docable_type: "Post", docable_id: entry.id, content: { type: "doc", content: [{ type: "audio", attrs: { audioAssetId: asset.id, nodeId: "audio" } }] }, version: 1, created_at: now, updated_at: now } })
      const db = Object.assign(Object.create(tx), { $transaction: (callback: (client: typeof tx) => unknown) => callback(tx) })
      const access = withTestDependencies(new RoomAccessService(), { prisma: db })
      const queue = { enqueueInTransaction: vi.fn(), enqueue: vi.fn() }
      const replies = withTestDependencies(new RepliesService(), { prisma: db, circleAccess: access, boss: queue,
        realtime: { emit: vi.fn(), entryRoom: (id: number) => `entry:${id}`, chatRoom: (id: number) => `room:${id}` },
        linkPreviews: { prepareAttachment: async () => null, applyPreparedAttachment: async () => null, serializeAttachment: async () => null },
      })
      const audio = withTestDependencies(new AudioAssetsService(), { prisma: db, circleAccess: access })
      const comments = withTestDependencies(new AudioCommentsService(), { prisma: db, access, replies, audio })
      const uploads = withTestDependencies(new UploadsService(), { prisma: db, circleAccess: access })
      const sharing = withTestDependencies(new ProjectEntriesService(), { prisma: db, circleAccess: access, uploads })
      const first = await comments.create(entry.id, owner.id, { assetId: asset.id, seconds: 2, body: "Include this" })
      expect(audioCommentAnchor(first.content)?.title).toBe("test.mp3")
      await comments.create(entry.id, owner.id, { assetId: asset.id, seconds: 8, body: "Keep this private" })
      expect((await comments.list(entry.id, owner.id, asset.id)).comments).toHaveLength(2)
      expect(await tx.notificationEvent.count({ where: { entry_id: entry.id } })).toBe(0)
      await expect(comments.list(entry.id, outsider.id, asset.id)).rejects.toThrow("Entry unavailable")
      await expect(comments.create(entry.id, owner.id, { assetId: asset.id, seconds: 99, body: "Outside duration" })).rejects.toThrow("within this audio")
      const secondEntry = await tx.entry.create({ data: { user_id: owner.id, project_id: project.id, creation_origin: "project_feedback", status: "published", created_at: now, updated_at: now } })
      await tx.document.create({ data: { docable_type: "Post", docable_id: secondEntry.id, content: { type: "doc", content: [{ type: "audio", attrs: { audioAssetId: asset.id } }] }, version: 1, created_at: now, updated_at: now } })
      expect((await comments.list(secondEntry.id, owner.id, asset.id)).comments).toHaveLength(0)
      await comments.create(secondEntry.id, owner.id, { assetId: asset.id, seconds: 3, body: "Another entry, same file" })
      expect((await comments.list(entry.id, owner.id, asset.id)).comments).toHaveLength(2)
      const manifest = await sharing.shareSelection(project.id, entry.id, owner.id, room.id)
      const input = { room_id: room.id, source_revision: manifest.revision, selected_unit_ids: manifest.units.map(unit => unit.id), selected_audio_comment_ids: [String(first.id)], request_key: randomUUID() }
      const copy = await sharing.shareDraft(project.id, entry.id, owner.id, input)
      expect(await sharing.shareDraft(project.id, entry.id, owner.id, input)).toEqual(copy)
      const copied = await tx.reply.findFirstOrThrow({ where: { entry_id: copy.entry_id } })
      expect(await tx.reply.count({ where: { entry_id: copy.entry_id } })).toBe(1)
      expect(await tx.notificationEvent.count({ where: { entry_id: copy.entry_id } })).toBe(0)
      expect(queue.enqueueInTransaction).not.toHaveBeenCalled()
      await tx.entry.update({ where: { id: copy.entry_id }, data: { status: "published", reply_mode: "guided", requested_feedback_types: ["idea"] } })
      const copiedAnnotation = await tx.audioAnnotation.findFirstOrThrow({ where: { reply_id: copied.id } })
      expect(copiedAnnotation.audio_asset_id).not.toBe(asset.id)
      const changed = await comments.update(copy.entry_id, copied.id, owner.id, { body: "Changed Room copy", revision: copied.updated_at.getTime() })
      expect((await comments.list(entry.id, owner.id, asset.id)).comments.find(comment => comment.id === String(first.id))?.body).toBe("Include this")
      await expect(comments.update(copy.entry_id, copied.id, reviewer.id, { body: "Not mine", revision: changed.revision })).rejects.toThrow("Only the author")
      await expect(comments.update(copy.entry_id, copied.id, owner.id, { body: "Stale", revision: copied.updated_at.getTime() })).rejects.toThrow("changed")
      const beforeOriginalEdit = await sharing.shareSelection(project.id, entry.id, owner.id, room.id)
      await comments.update(entry.id, first.id, owner.id, { body: "New private revision", revision: first.revision })
      expect((await comments.list(copy.entry_id, owner.id, copiedAnnotation.audio_asset_id)).room).toEqual({ id: room.id, name: "Studio" })
      expect((await comments.list(copy.entry_id, owner.id, copiedAnnotation.audio_asset_id)).comments.find(comment => comment.id === String(copied.id))?.body).toBe("Changed Room copy")
      await expect(sharing.shareDraft(project.id, entry.id, owner.id, { ...input, source_revision: beforeOriginalEdit.revision, request_key: randomUUID() })).rejects.toThrow("changed")
      const refreshed = await sharing.shareSelection(project.id, entry.id, owner.id, room.id)
      await expect(sharing.shareDraft(project.id, entry.id, owner.id, { ...input, source_revision: refreshed.revision, selected_audio_comment_ids: [String(copied.id)], request_key: randomUUID() })).rejects.toThrow("Select the audio")
      const historical = await tx.reply.create({ data: { entry_id: copy.entry_id, user_id: owner.id, status: "published", published_at: now, created_at: now, updated_at: now } })
      await tx.document.create({ data: { docable_type: "Reply", docable_id: historical.id, content: audioCommentDocument(copy.entry_id, copiedAnnotation.audio_asset_id, 4, "Older timestamped reply"), version: 1, created_at: now, updated_at: now } })
      expect((await comments.list(copy.entry_id, owner.id, copiedAnnotation.audio_asset_id)).comments.some(comment => comment.id === String(historical.id))).toBe(true)
      await comments.update(copy.entry_id, historical.id, owner.id, { revision: historical.updated_at.getTime(), deleted: true })
      const ordinary = await replies.create(copy.entry_id, owner.id, { content: audioCommentDocument(copy.entry_id, copiedAnnotation.audio_asset_id, 5, "From the reply composer"), status: "published", feedback_type: "idea" })
      expect(await tx.audioAnnotation.count({ where: { reply_id: ordinary.id } })).toBe(1)
      await comments.update(copy.entry_id, ordinary.id, owner.id, { revision: ordinary.revision, deleted: true })
      queue.enqueueInTransaction.mockClear()
      const roomComment = await comments.create(copy.entry_id, reviewer.id, { assetId: copiedAnnotation.audio_asset_id, seconds: 12, body: "New Room comment" })
      expect(await tx.notificationEvent.count({ where: { reply_id: roomComment.id } })).toBe(1)
      expect(queue.enqueueInTransaction).toHaveBeenCalledTimes(1)
      await comments.update(copy.entry_id, copied.id, owner.id, { deleted: true, revision: changed.revision })
      expect((await comments.list(copy.entry_id, owner.id, copiedAnnotation.audio_asset_id)).comments).toHaveLength(1)
      expect((await comments.list(entry.id, owner.id, asset.id)).comments).toHaveLength(2)
      // Removing the attachment hides timeline annotations, but its ordinary Room reply survives.
      await tx.document.update({ where: { docable_type_docable_id: { docable_type: "Post", docable_id: copy.entry_id } }, data: { content: { type: "doc", content: [] } } })
      expect(await comments.list(copy.entry_id, reviewer.id, copiedAnnotation.audio_asset_id)).toMatchObject({ comments: [], canAdd: false })
      expect((await tx.reply.findUniqueOrThrow({ where: { id: roomComment.id } })).status).toBe("published")
      await tx.audioAsset.delete({ where: { id: copiedAnnotation.audio_asset_id } })
      const editedOrphan = await replies.update(copy.entry_id, roomComment.id, reviewer.id, { expected_revision: roomComment.revision, status: "published", content: audioCommentDocument(copy.entry_id, copiedAnnotation.audio_asset_id, 12, "Edited orphan") })
      await replies.update(copy.entry_id, roomComment.id, reviewer.id, { expected_revision: editedOrphan.revision, content: audioCommentDocument(copy.entry_id, copiedAnnotation.audio_asset_id, 12, "Edited orphan"), status: "deleted" })
      expect((await tx.reply.findUniqueOrThrow({ where: { id: roomComment.id } })).status).toBe("deleted")
      expect(await tx.notificationEvent.count({ where: { entry_id: copy.entry_id } })).toBe(2)
      throw rollback
    }, { timeout: 60000 })
  } catch (error) { if (error !== rollback) throw error }
  finally { await prisma.$disconnect() }
}, 70000)
