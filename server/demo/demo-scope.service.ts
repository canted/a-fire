import { ForbiddenException, Inject, Injectable } from "@nestjs/common"
import type { Request } from "express"
import { PrismaService } from "../prisma/prisma.service"
import type { SessionIdentity } from "../runtime/application-policy"

export type DemoResource = "room" | "project" | "entry" | "user" | "audio" | "video" | "upload" | "reply" | "message"
/** Additional demo boundary, never a replacement for the resource's ordinary authorization. */
@Injectable()
export class DemoScopeService {
  @Inject(PrismaService) private readonly prisma!: PrismaService

  private async owner(kind: DemoResource, id: number): Promise<number | null> {
    switch (kind) {
      case "user": return id
      case "room": return (await this.prisma.room.findUnique({ where: { id }, select: { owner_id: true } }))?.owner_id ?? null
      case "project": return (await this.prisma.project.findUnique({ where: { id }, select: { owner_id: true } }))?.owner_id ?? null
      case "entry": return (await this.prisma.entry.findUnique({ where: { id }, select: { user_id: true } }))?.user_id ?? null
      case "reply": return (await this.prisma.reply.findUnique({ where: { id }, select: { user_id: true } }))?.user_id ?? null
      case "message": return (await this.prisma.chatMessage.findUnique({ where: { id }, select: { author_id: true } }))?.author_id ?? null
      case "audio": return (await this.prisma.audioAsset.findUnique({ where: { id }, select: { owner_id: true } }))?.owner_id ?? null
      case "video": return (await this.prisma.videoAsset.findUnique({ where: { id }, select: { owner_id: true } }))?.owner_id ?? null
      default: return null
    }
  }
  async allows(identity: SessionIdentity, kind: string, id: number): Promise<boolean> {
    const actor = await this.prisma.user.findUnique({ where: { id: identity.userId }, select: { demo_generation_id: true } })
    if (!actor) return false
    const generation = actor.demo_generation_id
    if (kind === "upload") {
      const attachments = await this.prisma.activeStorageAttachment.findMany({ where: { blob_id: id }, select: { record_type: true, record_id: true } })
      const types: Record<string, DemoResource> = { User: "user", Circle: "room", Project: "project", Post: "entry", Reply: "reply", ChatMessage: "message" }
      for (const attachment of attachments) {
        const type = types[attachment.record_type]
        if (type && await this.allows(identity, type, attachment.record_id)) return true
      }
      // Pending uploads are still authorized by the canonical upload owner. Check asset owners too.
      const audio = await this.prisma.audioAsset.findFirst({ where: { blob_id: id }, select: { owner_id: true } })
      const video = await this.prisma.videoAsset.findFirst({ where: { blob_id: id }, select: { owner_id: true } })
      const owner = audio?.owner_id ?? video?.owner_id
      if (owner) return this.allows(identity, "user", owner)
      return !generation
    }
    const owner = await this.owner(kind as DemoResource, id)
    if (!owner) return !generation
    const target = await this.prisma.user.findUnique({ where: { id: owner }, select: { demo_generation_id: true } })
    return Boolean(target && target.demo_generation_id === generation)
  }
  async assertRequest(identity: SessionIdentity, req: Request) {
    const path = req.path
    const types: Record<string, DemoResource> = { rooms: "room", projects: "project", entries: "entry", users: "user", "audio-assets": "audio", "video-assets": "video", uploads: "upload", replies: "reply", messages: "message" }
    const segments = path.split("/")
    for (let i = 0; i < segments.length - 1; i++) {
      const kind = segments[i] === "members" && ["entries", "introductions"].includes(segments[i + 2]) ? "user" : types[segments[i]], id = Number(segments[i + 1])
      if (kind && Number.isSafeInteger(id) && id > 0 && !(await this.allows(identity, kind, id))) throw new ForbiddenException("This content isn't available in this demo")
    }
    // New routes are not implicitly granted to demo identities, including read-only discovery.
    if (!identity.restriction) return
    const readAllowed = [
      /^\/api\/v[12]\/rooms$/,
      /^\/api\/v[12]\/rooms\/\d+(?:\/(?:home|events|members|menu|first-entry-prompts|adjacent-rooms|rounds(?:\/overview)?|walls|chat\/(?:messages(?:\/\d+(?:\/replies)?)?|people|rounds)))?$/,
      /^\/api\/v1\/rooms\/\d+\/members\/\d+\/(?:entries|introductions)$/,
      /^\/api\/v1\/projects(?:\/home|\/\d+)?$/,
      /^\/api\/v1\/projects\/\d+\/entries(?:\/\d+(?:\/(?:copies|share-selection|share-request\/[a-zA-Z0-9_-]+))?)?$/,
      /^\/api\/v1\/projects\/\d+\/reply-keeps\/\d+$/,
      /^\/api\/v1\/entries(?:\/\d+(?:\/(?:replies|draft|project-shares|audio-comments))?)?$/,
      /^\/api\/v1\/uploads\/\d+(?:\/variants\/[^/]+)?$/,
      /^\/api\/v1\/(?:audio|video)-assets\/\d+(?:\/(?:spectrum|download))?$/,
      /^\/api\/v1\/(?:memberships|mentions|unseen\/count|notices|navigation\/slide_menu|auth\/me)$/,
      /^\/api\/v1\/introductions\/rooms\/\d+\/pairs$/,
    ].some(pattern => pattern.test(path))
    if (/^(GET|HEAD)$/.test(req.method) && !readAllowed) throw new ForbiddenException("This page isn't available in the demo")
    const keys: Record<string, DemoResource> = { room_id: "room", roomId: "room", roomIds: "room", project_id: "project", projectId: "project", entry_id: "entry", entryId: "entry", source_entry_id: "entry", user_id: "user", userId: "user", reply_id: "reply", audio_asset_id: "audio", video_asset_id: "video", blob_id: "upload" }
    const inspect = async (value: unknown): Promise<void> => {
      if (!value || typeof value !== "object") return
      for (const [key, raw] of Object.entries(value)) {
        const kind = keys[key]
        if (kind) {
          for (const item of Array.isArray(raw) ? raw : [raw]) {
            if (item === null || item === undefined || item === "") continue
            const id = Number(item)
            if (!Number.isSafeInteger(id) || id <= 0 || !(await this.allows(identity, kind, id))) throw new ForbiddenException("Demo content required")
          }
        } else await inspect(raw)
      }
    }
    await inspect(req.body)
    await inspect(req.query)
  }
}
