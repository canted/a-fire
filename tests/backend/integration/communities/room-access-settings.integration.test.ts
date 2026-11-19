import "reflect-metadata"
import { expect, it, vi } from "vitest"
import { PrismaService } from "@server/prisma/prisma.service"
import { RoomAccessService } from "@server/api/v1/rooms/room-access.service"
import { RoomRelationshipsService } from "@server/api/v1/rooms/room-relationships.service"
import { RoomsService } from "@server/api/v1/rooms/rooms.service"
import { EntriesReadService } from "@server/api/v1/entries/entries.read.service"
import { AudioAssetsService } from "@server/api/v1/audio-assets/audio-assets.service"
import { withTestDependencies } from "@tests/backend/helpers/service"

it("creates Knock-only side Rooms atomically and preserves owner-only policy changes and visitor boundaries", async () => {
  const prisma = new PrismaService(), rollback = new Error('Rollback policy fixtures')
  try {
    await prisma.$transaction(async tx => {
      const now = new Date()
      const [owner, peer] = await Promise.all(['Owner', 'Peer'].map(username => tx.user.create({ data: { username, email: `${crypto.randomUUID()}@room-policy.test`, created_at: now, updated_at: now } })))
      const parent = await tx.room.create({ data: { name: 'Parent', owner_id: owner.id, porosity: 'open', created_at: now, updated_at: now } })
      await tx.roomMembership.createMany({ data: [owner, peer].map(user => ({ room_id: parent.id, user_id: user.id, created_at: now, updated_at: now })) })
      const db = Object.assign(Object.create(tx), { $transaction: (fn: (db: typeof tx) => unknown) => fn(tx) })
      const access = withTestDependencies(new RoomAccessService(), { prisma: db })
      const relationships = withTestDependencies(new RoomRelationshipsService(), { prisma: db, circleAccess: access, boss: { enqueueInTransaction: vi.fn() } })
      const rooms = withTestDependencies(new RoomsService(), { prisma: db, circleAccess: access })
      await expect(relationships.createSideRoom(parent.id, owner.id, { porosity: 'typo' })).rejects.toThrow('Choose Visit only or Knock only')
      const closed = await relationships.createSideRoom(parent.id, owner.id, { userIds: [peer.id], porosity: 'closed' })
      expect(closed.room.porosity).toBe('closed')
      expect(await tx.roomMembership.count({ where: { room_id: closed.room.id, disabled: false } })).toBe(1)
      expect(await tx.roomMemberInvitation.findUnique({ where: { room_id_user_id: { room_id: closed.room.id, user_id: peer.id } } })).toMatchObject({ status: 'pending' })
      expect(await access.resolve(closed.room.id, peer.id)).toBeNull()
      await expect(access.visit(closed.room.id, peer.id)).rejects.toThrow('unavailable')
      const entry = await tx.entry.create({ data: { user_id: owner.id, room_id: closed.room.id, status: 'published', published_at: now, created_at: now, updated_at: now } })
      const reads = withTestDependencies(new EntriesReadService(), { prisma: db, circleAccess: access })
      await expect(reads.fetchEntry(entry.id, peer.id)).rejects.toThrow()
      const blob = await tx.activeStorageBlob.create({ data: { key: crypto.randomUUID(), filename: 'closed.wav', content_type: 'audio/wav', service_name: 'test', byte_size: 1, created_at: now } })
      const asset = await tx.audioAsset.create({ data: { blob_id: blob.id, owner_id: owner.id, source_type: 'Post', source_id: entry.id, title: 'Closed audio', original_filename: 'closed.wav', processing_status: 'ready', created_at: now, updated_at: now } })
      const audio = withTestDependencies(new AudioAssetsService(), { prisma: db, circleAccess: access })
      await expect(audio.getAudioAssetForUser(asset.id, peer.id)).rejects.toThrow('Forbidden')
      await expect(rooms.updateRoom(closed.room.id, peer.id, { porosity: 'masked' })).rejects.toThrow('Forbidden')
      await expect(rooms.updateRoom(closed.room.id, owner.id, { porosity: 'invalid' })).rejects.toThrow('valid Room access policy')
      expect((await tx.room.findUniqueOrThrow({ where: { id: closed.room.id } })).porosity).toBe('closed')
      const visitOnly = await relationships.createSideRoom(parent.id, owner.id, {})
      expect(visitOnly.room.porosity).toBe('masked')
      await access.visit(visitOnly.room.id, peer.id)
      expect(await access.resolve(visitOnly.room.id, peer.id)).toMatchObject({ kind: 'visitor' })
      await rooms.updateRoom(visitOnly.room.id, owner.id, { porosity: 'closed' })
      expect(await access.resolve(visitOnly.room.id, peer.id)).toBeNull()
      await expect(access.visit(visitOnly.room.id, peer.id)).rejects.toThrow('unavailable')
      expect(await access.resolve(visitOnly.room.id, owner.id)).toMatchObject({ kind: 'member' })
      await rooms.updateRoom(visitOnly.room.id, owner.id, { porosity: 'masked' })
      await expect(access.visit(visitOnly.room.id, peer.id)).resolves.toMatchObject({ kind: 'visitor' })
      throw rollback
    }, { timeout: 15000 })
  } catch (error) { if (error !== rollback) throw error }
  finally { await prisma.$disconnect() }
})
