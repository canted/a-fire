import { ApplicationPolicy, type SessionIdentity } from "../runtime/application-policy"
import { roomEntryRoomId } from "../api/v1/entries/room-entry-scope"
import { Inject } from "@nestjs/common"
import {
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from "@nestjs/websockets"
import type { Server, Socket } from "socket.io"
import { AuthService } from "../api/v1/auth/auth.service"
import { NotificationActivityService } from "../notifications/notification-activity.service"
import { PrismaService } from "../prisma/prisma.service"
import { RealtimeService, type ChannelName, type DeliveryDecision } from "./realtime.service"
import { RoomAccessService } from "../api/v1/rooms/room-access.service"
import { isProjectEntry } from "../api/v1/projects/project-access"

type SubscribePayload = {
  channel: "EntryChannel" | "NoteChannel" | "NotificationChannel" | "ChatChannel"
  id?: number | string
}

const CHAT_PRESENCE_TTL_MS = 90_000

@WebSocketGateway({ cors: { origin: true, credentials: true } })
export class RealtimeGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect {
  @Inject(ApplicationPolicy) private readonly policy: ApplicationPolicy = new ApplicationPolicy()
  @WebSocketServer()
  server!: Server

  @Inject(AuthService)
  private readonly authService!: AuthService

  @Inject(PrismaService)
  private readonly prisma!: PrismaService

  @Inject(RealtimeService)
  private readonly realtime!: RealtimeService

  @Inject(NotificationActivityService)
  private readonly notificationActivity!: NotificationActivityService

  @Inject(RoomAccessService)
  private readonly circleAccess!: RoomAccessService

  afterInit() {
    this.realtime.setServer(this.server, (client, channel, room) => this.canReceive(client, channel, room))
  }

  private async canReceive(client: Socket, channel: ChannelName, room: string): Promise<DeliveryDecision> {
    const userId = this.userId(client)
    if (!userId || !(await this.validSession(client))) return false
    if (channel === "NotificationChannel") return room === this.realtime.notificationRoom(userId)
    const [prefix, rawId, extra] = room.split(":")
    const id = Number(rawId)
    if (extra !== undefined || !Number.isSafeInteger(id) || id <= 0) return false
    if (!(await this.policy.allowsResource(client.data.sessionIdentity ?? { userId, sessionId: null, exp: null }, prefix === "chat" ? "room" : prefix, id))) return false
    if (channel === "EntryChannel" && prefix === "entry") return this.canReadPost(id, userId, true)
    if (channel === "NoteChannel" && prefix === "note") return this.canReadPage(id, userId)
    // Parent changes and visit expiry apply while a socket remains connected.
    if (channel === "ChatChannel" && prefix === "chat") {
      const access = await this.circleAccess.resolve(id, userId)
      return access?.kind === "visitor" ? "refresh" : Boolean(access)
    }
    return false
  }

  async handleConnection(client: Socket) {
    client.data.sessionReady = this.initializeSession(client)
    const userId = await client.data.sessionReady
    if (!userId) return
    await this.withSession(client, async () => {
      this.realtime.markUserActive(userId)
      await this.notificationActivity.recordActivity(userId)
    })
  }

  private async initializeSession(client: Socket): Promise<number | null> {
    const userId = await this.authenticate(client)
    if (!userId || client.connected === false) {
      client.disconnect()
      return null
    }
    client.data.userId = userId
    if (client.data.sessionAdmission?.pollIntervalMs) {
      const timer = setInterval(() => { void this.validSession(client) }, client.data.sessionAdmission.pollIntervalMs);
      client.data.sessionTimer = timer;
    }
    return userId
  }

  async handleDisconnect(client: Socket) {
    if (client.data.sessionTimer) clearInterval(client.data.sessionTimer);
    const userId = this.userId(client)
    if (!userId) return
    await this.leaveChatRooms(client, userId)
    this.realtime.markUserInactive(userId)
    await this.notificationActivity.recordActivity(userId, new Date(), { cancelScheduledPushes: false })
  }

  @SubscribeMessage("subscribe")
  async subscribe(client: Socket, payload: SubscribePayload) {
    return this.withSession(client, async () => {
    if (!payload?.channel || !(await this.validSession(client))) return
    const userId = this.userId(client)
    if (!userId) return

    if (payload.channel === "NotificationChannel") {
      client.join(this.realtime.notificationRoom(userId))
      return
    }

    const id = this.numberId(payload.id)
    if (!id) return
    const kind = payload.channel === "ChatChannel" ? "room" : payload.channel === "EntryChannel" ? "entry" : "note"
    if (!(await this.policy.allowsResource(client.data.sessionIdentity ?? { userId, sessionId: null, exp: null }, kind, id))) return

    if (payload.channel === "EntryChannel") {
      const allowed = await this.canReadPost(id, userId)
      if (!allowed) return
      client.join(this.realtime.entryRoom(id))
      return
    }


    if (payload.channel === "ChatChannel") {
      const allowed = await this.canReadCommunity(id, userId)
      if (!allowed) return
      await client.join(this.realtime.chatRoom(id))
      await this.enterChatRoom(client, id, userId)
      return { subscribed: true }
    }

    if (payload.channel === "NoteChannel") {
      const allowed = await this.canReadPage(id, userId)
      if (!allowed) return
      client.join(this.realtime.noteRoom(id))
    }
    })
  }

  @SubscribeMessage("unsubscribe")
  async unsubscribe(client: Socket, payload: SubscribePayload) {
    if (!payload?.channel) return
    const userId = this.userId(client)
    if (!userId) return

    if (payload.channel === "NotificationChannel") {
      client.leave(this.realtime.notificationRoom(userId))
      return
    }

    const id = this.numberId(payload.id)
    if (!id) return

    if (payload.channel === "EntryChannel") {
      client.leave(this.realtime.entryRoom(id))
    } else if (payload.channel === "NoteChannel") {
      client.leave(this.realtime.noteRoom(id))
    } else if (payload.channel === "ChatChannel") {
      client.leave(this.realtime.chatRoom(id))
      await this.leaveChatRoom(client, id, userId)
    }
  }

  @SubscribeMessage("chat_presence")
  async refreshChatPresence(client: Socket, payload: { id?: number | string }) {
    return this.withSession(client, async () => {
    if (!(await this.validSession(client))) return
    const userId = this.userId(client)
    const communityId = this.numberId(payload?.id)
    if (!userId || !communityId || !this.chatCircleIds(client).includes(communityId)) return
    if (!(await this.canReadCommunity(communityId, userId))) {
      await client.leave(this.realtime.chatRoom(communityId))
      await this.leaveChatRoom(client, communityId, userId)
      return
    }

    await this.prisma.chatPresenceSession.updateMany({
      where: { room_id: communityId, connection_id: client.id, user_id: userId, left_at: null },
      data: { last_seen_at: new Date() },
    })
    })
  }

  private async authenticate(client: Socket): Promise<number | null> {
    const header = client.handshake.headers.authorization
    const token = typeof client.handshake.auth?.token === "string" ? client.handshake.auth.token
      : typeof header === "string" && header.startsWith("Bearer ") ? header.slice(7) : null
    if (!token) return null
    try {
      const identity = this.authService.verifyAccessToken(token)
      const admission = this.policy.requiresValidation(identity) ? await this.policy.validateSession(identity) : null
      client.data.sessionIdentity = identity
      client.data.sessionAdmission = admission
      return identity.userId
    } catch { return null }
  }

  private async withSession<T>(client: Socket, work: () => Promise<T>): Promise<T | undefined> {
    if (client.data.sessionReady && !(await client.data.sessionReady)) return
    if (client.connected === false) return
    const identity: SessionIdentity = client.data.sessionIdentity ?? { userId: this.userId(client) ?? 0, sessionId: null, exp: null }
    if (!this.policy.requiresValidation(identity)) return work()
    if (!(await this.validSession(client))) return
    return this.policy.withSession(identity, "socket", work)
  }

  private async validSession(client: Socket): Promise<boolean> {
    const identity: SessionIdentity = client.data.sessionIdentity ?? { userId: 0, sessionId: null, exp: null }
    if (!this.policy.requiresValidation(identity)) return true
    try {
      await this.policy.validateSession(identity)
      return true
    } catch { client.emit("session_ended"); client.disconnect(true); return false }
  }

  private userId(client: Socket): number | null {
    const value = client.data.userId
    return typeof value === "number" ? value : null
  }

  private chatCircleIds(client: Socket): number[] {
    const value = client.data.chatCircleIds
    return Array.isArray(value) ? value.filter((id): id is number => typeof id === "number") : []
  }

  private async enterChatRoom(client: Socket, communityId: number, userId: number) {
    const now = new Date()
    await this.prisma.chatPresenceSession.upsert({
      where: { room_id_connection_id: { room_id: communityId, connection_id: client.id } },
      create: {
        room_id: communityId,
        user_id: userId,
        connection_id: client.id,
        entered_at: now,
        last_seen_at: now,
        left_at: null,
      },
      update: {
        user_id: userId,
        entered_at: now,
        last_seen_at: now,
        left_at: null,
      },
    })
    client.data.chatCircleIds = Array.from(new Set([...this.chatCircleIds(client), communityId]))
    await this.emitChatPresence(communityId)
  }

  private async leaveChatRoom(client: Socket, communityId: number, userId: number) {
    const now = new Date()
    await this.prisma.chatPresenceSession.updateMany({
      where: { room_id: communityId, connection_id: client.id, user_id: userId, left_at: null },
      data: { left_at: now, last_seen_at: now },
    })
    client.data.chatCircleIds = this.chatCircleIds(client).filter((id) => id !== communityId)
    await this.emitChatPresence(communityId, now)
  }

  private async leaveChatRooms(client: Socket, userId: number) {
    const communityIds = this.chatCircleIds(client)
    if (communityIds.length === 0) return
    const now = new Date()
    await this.prisma.chatPresenceSession.updateMany({
      where: { room_id: { in: communityIds }, connection_id: client.id, user_id: userId, left_at: null },
      data: { left_at: now, last_seen_at: now },
    })
    client.data.chatCircleIds = []
    await Promise.all(communityIds.map((communityId) => this.emitChatPresence(communityId, now)))
  }

  private async emitChatPresence(communityId: number, now = new Date()) {
    const activeSince = new Date(now.getTime() - CHAT_PRESENCE_TTL_MS)
    const sessions = await this.prisma.chatPresenceSession.findMany({
      where: { room_id: communityId, left_at: null, last_seen_at: { gte: activeSince } },
      select: { user_id: true },
    })
    this.realtime.emit("ChatChannel", this.realtime.chatRoom(communityId), {
      type: "presence",
      room_id: communityId,
      present_user_ids: Array.from(new Set(sessions.map((session) => session.user_id))),
    })
  }

  private numberId(value: unknown): number | null {
    const parsed = typeof value === "string" ? Number(value) : typeof value === "number" ? value : null
    if (!parsed || Number.isNaN(parsed)) return null
    return parsed
  }

  private async canReadPost(postId: number, userId: number, delivery = false): Promise<DeliveryDecision> {
    const post = await this.prisma.entry.findUnique({ where: { id: postId } })
    // Private entries have no circle discussion channel. Project queries recheck membership on every read.
    if (!post || post.status === "deleted" || isProjectEntry(post)) return false
    const communityId = roomEntryRoomId(post)
    if (!communityId) return post.user_id === userId

    const access = await this.circleAccess.resolve(communityId, userId)
    if (!access) return false
    if (access.kind === "member" && post.creation_origin !== "chat_attachment") return true
    const visible = await this.circleAccess.canReadPublishedPostWithRoomHistory(post, access)
    return visible && delivery && access.kind === "visitor" ? "refresh" : visible
  }

  private async canReadPage(pageId: number, userId: number): Promise<boolean> {
    const page = await this.prisma.page.findUnique({ where: { id: pageId } })
    if (!page || page.deleted_at) return false
    if (!page.room_id) return true

    const access = await this.circleAccess.resolve(page.room_id, userId)
    return access?.kind === "member"
  }

  private async canReadCommunity(communityId: number, userId: number): Promise<boolean> {
    return Boolean(await this.circleAccess.resolve(communityId, userId))
  }
}
