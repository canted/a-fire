import { ChatService } from "../api/v2/rooms/chat.service"
import { Inject, Injectable } from "@nestjs/common"
import type { Prisma } from "@prisma/client"
import { createHash } from "node:crypto"
import { readFile } from "node:fs/promises"
import path from "node:path"
import { PrismaService } from "../prisma/prisma.service"
import { ProjectsService } from "../api/v1/projects/projects.service"
import { ProjectEntriesService } from "../api/v1/projects/project-entries.service"
import { EntriesService } from "../api/v1/entries/entries.service"
import { RoomsService } from "../api/v1/rooms/rooms.service"
import { activateRoomMembership } from "../api/v1/rooms/room-membership"
import { UploadsService } from "../api/v1/uploads/uploads.service"
import { RepliesService } from "../api/v1/replies/replies.service"
import { AudioCommentsService } from "../api/v1/replies/audio-comments.service"
import { AudioProcessor } from "../uploads/audio/audio.processor"
import { ImageVariantsService } from "../uploads/images/image-variants.service"
import { imageVariantsForAttachment } from "../uploads/images/image-variants"
import { BoardsDetailService } from "../api/v1/boards/boards.detail.service"
import { withRuntimeContext } from "../runtime/runtime-policy"
import { assertDemoDeployment } from "./demo-config"
import { demoChat, demoAudioDocument, demoTrackPresentation, demoRoomName, demoRoomArtwork, demoPeople, demoTracks, demoWall, DEMO_TEMPLATE_VERSION } from "./demo-content"

const textDoc = (text: string) => ({ type: "doc", content: [{ type: "paragraph", content: text ? [{ type: "text", text }] : [] }] })
export type DemoManifest = {
  alexId: number; roomId: number; users: Record<string, number>; projects: Record<string, number>;
  tracks: Record<string, { original: number; shared: number; assetId: number }>; sourceHashes: Record<string, string>; preparedEntryId: number;
}
@Injectable()
export class DemoProvisioner {
  @Inject(ChatService) private readonly chat!: ChatService
  @Inject(PrismaService) private readonly prisma!: PrismaService
  @Inject(ProjectsService) private readonly projects!: ProjectsService
  @Inject(ProjectEntriesService) private readonly materials!: ProjectEntriesService
  @Inject(EntriesService) private readonly entries!: EntriesService
  @Inject(RoomsService) private readonly rooms!: RoomsService
  @Inject(UploadsService) private readonly uploads!: UploadsService
  @Inject(RepliesService) private readonly replies!: RepliesService
  @Inject(AudioCommentsService) private readonly comments!: AudioCommentsService
  @Inject(AudioProcessor) private readonly processor!: AudioProcessor
  @Inject(ImageVariantsService) private readonly variants!: ImageVariantsService
  @Inject(BoardsDetailService) private readonly boards!: BoardsDetailService

  private async file(relative: string): Promise<Express.Multer.File> {
    const filename = path.basename(relative)
    const buffer = await readFile(path.resolve(process.env.DEMO_CONTENT_ROOT ?? "demo-assets", relative)).catch(error => {
      if (relative !== demoRoomArtwork.file || error.code !== "ENOENT") throw error
      return readFile(path.resolve("server/demo/assets/sunday-listening-party.jpg"))
    })
    return { originalname: filename, buffer, size: buffer.length, mimetype: /\.png$/i.test(filename) ? "image/png" : /\.jpe?g$/i.test(filename) ? "image/jpeg" : /\.wav$/i.test(filename) ? "audio/wav" : "audio/mpeg" } as Express.Multer.File
  }

  async provision(sandboxId: number) {
    return withRuntimeContext({ allowExternalDelivery: false, allowTelemetry: false }, () => this.provisionContent(sandboxId))
  }

  async seedChat(manifest: DemoManifest) {
    assertDemoDeployment()
    return withRuntimeContext({ allowExternalDelivery: false, allowTelemetry: false }, async () => {
      const start = Date.now() - 45 * 60_000
      for (const [index, message] of demoChat.entries()) {
        await this.chat.sendMessage(manifest.roomId, manifest.users[message.by], {
          body: message.text, clientNonce: `demo-chat-${manifest.roomId}-${message.key}`,
          now: new Date(start + index * 90_000),
        })
      }
    })
  }

  private async provisionContent(sandboxId: number) {
    assertDemoDeployment()
    // Read every source before allocating anything. A failed build never becomes active.
    const files = new Map<string, Express.Multer.File>()
    for (const name of [demoRoomArtwork.file, ...demoPeople.map(p => `Demo avatars/${p.avatar}`), ...demoTracks.map(t => `audio/${t.file}`)]) files.set(name, await this.file(name))
    const generation = await this.prisma.demoGeneration.create({ data: { sandbox_id: sandboxId, template_version: DEMO_TEMPLATE_VERSION } })
    const manifest: DemoManifest = { alexId: 0, roomId: 0, users: {}, projects: {}, tracks: {}, sourceHashes: Object.fromEntries([...files].map(([name, f]) => [name, createHash("sha256").update(f.buffer).digest("hex")])), preparedEntryId: 0 }
    const checkpoint = () => this.prisma.demoGeneration.update({ where: { id: generation.id }, data: { manifest: manifest as unknown as Prisma.InputJsonValue } })
    try {
      for (const person of demoPeople) {
        const now = new Date()
        const user = await this.prisma.user.create({ data: { email: `demo.${generation.id}.${person.key}@example.invalid`, username: person.name, demo_generation_id: generation.id, created_at: now, updated_at: now } })
        manifest.users[person.key] = user.id
        await checkpoint()
        const image = await this.uploads.createAttachmentUpload(user.id, files.get(`Demo avatars/${person.avatar}`)!, { record_type: "User", record_id: user.id, name: "avatar" })
        await this.variants.ensure(image.id, imageVariantsForAttachment({ record_type: "User", name: "avatar" }))
      }
      manifest.alexId = manifest.users.alex
      const room = await this.rooms.createRoom(manifest.alexId, { name: demoRoomName, porosity: "closed", avatarFile: files.get(demoRoomArtwork.file)! })
      manifest.roomId = Number(room.id)
      const roomAvatar = await this.prisma.activeStorageAttachment.findFirstOrThrow({ where: { record_type: "Circle", record_id: manifest.roomId, name: "avatar" }, orderBy: [{ created_at: "desc" }, { id: "desc" }] })
      await this.variants.ensure(roomAvatar.blob_id, imageVariantsForAttachment({ record_type: "Circle", name: "avatar" }))
      for (const person of demoPeople) {
        const userId = manifest.users[person.key]
        if (person.key !== "alex") {
          const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } })
          await this.prisma.$transaction(tx => activateRoomMembership(tx, manifest.roomId, user, new Date()))
        }
        const project = await this.projects.create(userId, { name: person.project, roomIds: [manifest.roomId] })
        manifest.projects[person.key] = Number(project.id)
      }
      await this.prisma.roomMembership.updateMany({ where: { room_id: manifest.roomId }, data: { notify: false } })
      await checkpoint()
      for (const [index, track] of demoTracks.entries()) {
        const userId = manifest.users[track.owner], projectId = manifest.projects[track.owner]
        const draft = await this.materials.create(projectId, userId, { fresh: true })
        const upload = await this.uploads.createUpload(userId, files.get(`audio/${track.file}`)!, { entry_id: draft.id }, {}, undefined, "caller")
        if (!("audio_asset" in upload)) throw new Error("Missing audio asset")
        const assetId = upload.audio_asset.id
        await this.processor.process({ audioAssetId: assetId })
        const asset = await this.prisma.audioAsset.findUniqueOrThrow({ where: { id: assetId }, include: { blob: true } })
        const metadata = JSON.parse(asset.blob.metadata ?? "{}") as { spectrum?: unknown }
        if (asset.processing_status !== "ready" || !asset.duration_ms || !metadata.spectrum) throw new Error(`Audio analysis incomplete: ${track.key}`)
        for (const reply of track.replies) if (reply.seconds !== undefined && reply.seconds * 1000 >= asset.duration_ms) throw new Error(`Comment outside audio: ${track.key}`)
        const presentation = demoTrackPresentation(track, assetId)
        await this.materials.update(projectId, draft.id, userId, { expected_revision: Date.parse(draft.updated_at), content: presentation.content, format_data: presentation.formatData, save: true })
        const share = await this.materials.shareDraft(projectId, draft.id, userId, { room_id: manifest.roomId, room_statement: presentation.roomStatement })
        await this.entries.publish(share.entry_id, userId)
        const time = new Date(Date.now() - (24 - index) * 3600_000)
        await this.prisma.entry.updateMany({ where: { id: { in: [draft.id, share.entry_id] } }, data: { created_at: time, published_at: time } })
        manifest.tracks[track.key] = { original: draft.id, shared: share.entry_id, assetId }
        await checkpoint()
        // The sharing owner creates independent authorized media identities for the Room copy.
        const sharedAsset = await this.prisma.audioAsset.findFirstOrThrow({ where: { source_type: "Post", source_id: share.entry_id } })
        for (const reply of track.replies) {
          const actor = manifest.users[reply.by]
          const created = reply.seconds === undefined
            ? await this.replies.create(share.entry_id, actor, { status: "published", content: textDoc(reply.text) })
            : await this.comments.create(share.entry_id, actor, { assetId: sharedAsset.id, seconds: reply.seconds, body: reply.text })
          if (reply.keep) await this.materials.toggleReplyKeep(projectId, userId, share.entry_id, [created.id], true)
        }
      }
      // Initial member sorting uses latest-entry creation time, not a separate demo UI order.
      for (const [index, key] of demoWall.entries()) await this.prisma.entry.update({ where: { id: manifest.tracks[key].shared }, data: { created_at: new Date(Date.now() - (index + 1) * 60_000), published_at: new Date(Date.now() - (index + 1) * 60_000) } })
      const draft = await this.materials.create(manifest.projects.alex, manifest.alexId, { fresh: true })
      // Separate draft attachment; preserve all eight original versions and their shared history.
      const upload = await this.uploads.createUpload(manifest.alexId, files.get("audio/mailboxing v4.mp3")!, { entry_id: draft.id }, {}, undefined, "caller")
      if (!("audio_asset" in upload)) throw new Error("Missing draft audio")
      await this.processor.process({ audioAssetId: upload.audio_asset.id })
      await this.materials.update(manifest.projects.alex, draft.id, manifest.alexId, { expected_revision: Date.parse(draft.updated_at), save: true, intent: "next idea", format_data: { title: "next idea" }, content: demoAudioDocument(upload.audio_asset.id, "mailboxing") })
      manifest.preparedEntryId = draft.id
      const home = await this.boards.fetchRoomHome(manifest.roomId, manifest.alexId)
      if (home.members.map(m => m.userId).join() !== demoPeople.map(p => manifest.users[p.key]).join()) throw new Error("Unexpected Wall order")
      const sharedIds = demoTracks.map(t => manifest.tracks[t.key].shared)
      const [replyCount, roundCount, prepared] = await Promise.all([
        this.prisma.reply.count({ where: { entry_id: { in: sharedIds }, status: "published" } }),
        this.prisma.round.count({ where: { room_id: manifest.roomId } }),
        this.prisma.entry.findUniqueOrThrow({ where: { id: manifest.preparedEntryId } }),
      ])
      if (replyCount !== demoTracks.reduce((n, t) => n + t.replies.length, 0) || roundCount !== 0 || prepared.status !== "published" || prepared.room_id !== null)
        throw new Error("Demo content verification failed")
      if (home.members.some((member, index) => member.latestEntry?.id !== String(manifest.tracks[demoWall[index]].shared))) throw new Error("Unexpected Wall recording")
      if (home.members.some((member, index) => (member.latestEntry?.savedResponses?.length ?? 0) !== demoTracks.find(track => track.key === demoWall[index])!.replies.filter(reply => reply.keep).length))
        throw new Error("Unexpected saved replies on the Wall")
      await this.seedChat(manifest)
      await checkpoint()
      await this.prisma.demoGeneration.update({ where: { id: generation.id }, data: { status: "ready" } })
      return { generationId: generation.id, manifest }
    } catch (error) {
      await checkpoint()
      await this.prisma.demoGeneration.update({ where: { id: generation.id }, data: { status: "failed" } })
      throw error
    }
  }
}
