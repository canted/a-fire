import { withTestDependencies } from "../helpers/service";
import { AgentSharingService } from '../../../server/api/v1/agent-connections/agent-sharing.service'
import { EntriesService } from '../../../server/api/v1/entries/entries.service'
import { RoomAccessService } from '../../../server/api/v1/rooms/room-access.service'
import 'reflect-metadata'
import { beforeAll, afterAll, it, expect, vi } from 'vitest'
import { createHash, randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import sharp from 'sharp'
import { Module, type INestApplication } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { PrismaService } from '../../../server/prisma/prisma.service'
import { AgentConnectionsService } from '../../../server/api/v1/agent-connections/agent-connections.service'
import { AgentMediaService, validateMediaCapture } from '../../../server/api/v1/agent-connections/agent-media.service'
import { AgentMediaController, AgentMediaGuard } from '../../../server/api/v1/agent-connections/agent-media.controller'
import { ProjectEntriesService } from '../../../server/api/v1/projects/project-entries.service'
import { UploadsService } from '../../../server/api/v1/uploads/uploads.service'
const prisma = new PrismaService(), agents = new AgentConnectionsService(), media = new AgentMediaService(), entries = new ProjectEntriesService(), uploads = new UploadsService()
const enqueue = vi.fn(async () => 'job'), put = vi.fn(async () => {})
let userId: number, projectId: number, app: INestApplication, origin: string, grant: Awaited<ReturnType<AgentConnectionsService['authenticate']>>
beforeAll(async () => {
  Object.assign(agents, { prisma, entries }); Object.assign(media, { prisma, agents, uploads }); Object.assign(entries, { prisma, uploads })
  Object.assign(uploads, { prisma, storage: { put }, boss: { enqueue, enqueueInTransaction: enqueue } })
  const now = new Date()
  userId = (await prisma.user.create({ data: { email: `${randomUUID()}@media.test`, username: 'Media pilot', created_at: now, updated_at: now } })).id
  projectId = (await prisma.project.create({ data: { owner_id: userId, name: 'Media', created_at: now, updated_at: now } })).id
  const created = await agents.create(userId, { project_id: projectId, name: 'Media test', reporting_consent: false })
  grant = await agents.authenticate(`Bearer ${created.token}`)
  @Module({ controllers: [AgentMediaController], providers: [AgentMediaGuard, { provide: AgentMediaService, useValue: media }] }) class MediaTestModule {}
  app = await NestFactory.create(MediaTestModule, { logger: false }); await app.listen(0, '127.0.0.1'); origin = await app.getUrl()
})
afterAll(async () => {
  await app.close()
  const ids = (await prisma.entry.findMany({ where: { user_id: userId } })).map(item => item.id)
  const blobs = [...(await prisma.activeStorageAttachment.findMany({ where: { record_type: 'Post', record_id: { in: ids } } })), ...(await prisma.audioAsset.findMany({ where: { owner_id: userId } })), ...(await prisma.videoAsset.findMany({ where: { owner_id: userId } }))].map(item => item.blob_id)
  await prisma.document.deleteMany({ where: { docable_type: 'Post', docable_id: { in: ids } } })
  await prisma.activeStorageAttachment.deleteMany({ where: { record_type: 'Post', record_id: { in: ids } } })
  await prisma.audioAsset.deleteMany({ where: { owner_id: userId } }); await prisma.videoAsset.deleteMany({ where: { owner_id: userId } })
  await prisma.activeStorageBlob.deleteMany({ where: { id: { in: blobs } } })
  const connectionIds = (await prisma.agentConnection.findMany({ where: { user_id: userId }, select: { id: true } })).map(row => row.id)
  await prisma.agentMediaTicket.deleteMany({ where: { connection_id: { in: connectionIds } } })
  await prisma.agentCaptureOperation.deleteMany({ where: { user_id: userId } }); await prisma.agentCaptureReceipt.deleteMany({ where: { user_id: userId } })
  await prisma.agentCaptureSession.deleteMany({ where: { user_id: userId } })
  await prisma.agentConnection.deleteMany({ where: { user_id: userId } }); await prisma.entry.deleteMany({ where: { user_id: userId } })
  await prisma.roomMembership.deleteMany({ where: { room: { owner_id: userId } } }); await prisma.room.deleteMany({ where: { owner_id: userId } });
  await prisma.project.delete({ where: { id: projectId } }); await prisma.user.delete({ where: { id: userId } }); await prisma.$disconnect()
})
function manifest(bytes: Buffer, type = 'image/png') { return { operation_id: randomUUID(), filename: 'Selected work', content_type: type, byte_size: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') } }
async function upload(token: string, bytes: Buffer) {
  const form = new FormData(); form.append('file', new Blob([new Uint8Array(bytes)]), 'ignored-name')
  const response = await fetch(`${origin}/api/agent-media`, { method: 'POST', headers: { authorization: `Bearer ${token}` }, body: form })
  return { status: response.status, body: await response.json() }
}
it('saves an actual image through canonical upload and document services, deduplicates and suppresses deleted media', async () => {
  const bytes = await sharp({ create: { width: 8, height: 8, channels: 3, background: 'red' } }).png().toBuffer()
  const input = manifest(bytes), ticket = await media.prepare(grant, input)
  expect((await upload(ticket.upload_token, Buffer.from('wrong'))).status).toBe(400)
  const saved = await upload(ticket.upload_token, bytes)
  expect(saved.status).toBe(201); expect(saved.body.outcome).toBe('saved')
  const doc = await prisma.document.findFirstOrThrow({ where: { docable_type: 'Post', docable_id: saved.body.entry_id } })
  expect(doc.content).toMatchObject({ content: [{ type: 'image', attrs: { src: expect.stringMatching(/^\/api\/v1\/uploads\//) } }] })
  expect((await upload(ticket.upload_token, bytes)).body.outcome).toBe('duplicate')
  const second = await media.prepare(grant, { ...input, operation_id: randomUUID() })
  expect((await upload(second.upload_token, bytes)).body.entry_id).toBe(saved.body.entry_id)
  expect(await media.status(grant, input.operation_id)).toMatchObject({ outcome: 'saved', entry_id: saved.body.entry_id })
  const entry = await prisma.entry.findUniqueOrThrow({ where: { id: saved.body.entry_id } })
  await entries.changeLocation(projectId, entry.id, userId, entry.updated_at.getTime(), null)
  expect((await upload(ticket.upload_token, bytes)).body.outcome).toBe('suppressed_deleted')
})
it('recovers after audio upload succeeds but publication response is lost, without another asset', async () => {
  const bytes = readFileSync('tests/e2e/fixtures/assets/spunky.mp3'), input = manifest(bytes, 'audio/mpeg'), ticket = await media.prepare(grant, input)
  const update = entries.update.bind(entries)
  entries.update = async (...args) => { await update(...args); throw new Error('Lost response') }
  try { expect((await upload(ticket.upload_token, bytes)).status).toBe(500) } finally { entries.update = update }
  const recovered = await upload(ticket.upload_token, bytes)
  expect(recovered.body.outcome).toBe('duplicate')
  expect(await prisma.audioAsset.count({ where: { source_type: 'Post', source_id: recovered.body.entry_id } })).toBe(1)
  expect(await media.status(grant, input.operation_id)).toMatchObject({ outcome: 'saved', media: [{ kind: 'audio', status: 'ready' }] })
  expect(enqueue).toHaveBeenCalledWith(expect.anything(), 'uploads.audio', expect.anything())
})
it('creates a video entry with canonical pending processing and queues it transactionally', async () => {
  const bytes = readFileSync('tests/backend/agent-connections/fixtures/pilot.mp4'), input = manifest(bytes, 'video/mp4')
  const ticket = await media.prepare(grant, input), saved = await upload(ticket.upload_token, bytes)
  expect(saved.body.outcome).toBe('saved')
  expect(await media.status(grant, input.operation_id)).toMatchObject({ outcome: 'saved', media: [{ kind: 'video', status: 'pending' }] })
  expect(enqueue).toHaveBeenCalledWith(expect.anything(), 'uploads.video', expect.anything(), expect.anything())
  const doc = await prisma.document.findFirstOrThrow({ where: { docable_type: 'Post', docable_id: saved.body.entry_id } })
  expect(doc.content).toMatchObject({ content: [{ type: 'video', attrs: { videoAssetId: expect.any(Number) } }] })
})
it('groups different media into one session and reuses only the receipt’s own upload after a failure', async () => {
  const session_key = randomUUID()
  const image = await sharp({ create: { width: 9, height: 9, channels: 3, background: 'green' } }).png().toBuffer()
  const imageInput = { ...manifest(image), session_key }
  const imageTicket = await media.prepare(grant, imageInput)
  const first = await upload(imageTicket.upload_token, image)
  const audio = readFileSync('tests/e2e/fixtures/assets/spunky.mp3')
  // A distinct audio source avoids the global deduplication exercised above.
  const audioBytes = Buffer.concat([audio, Buffer.from([0])])
  const input = { ...manifest(audioBytes, 'audio/mpeg'), session_key }, ticket = await media.prepare(grant, input)
  const update = entries.update.bind(entries), before = put.mock.calls.length
  entries.update = async () => { throw new Error('Interrupted before publication') }
  try { expect((await upload(ticket.upload_token, audioBytes)).status).toBe(500) } finally { entries.update = update }
  expect(await media.status(grant, input.operation_id)).toMatchObject({ outcome: 'pending_upload' })
  const saved = await upload(ticket.upload_token, audioBytes)
  expect(saved.body).toMatchObject({ outcome: 'saved', entry_id: first.body.entry_id })
  expect(put.mock.calls.length - before).toBe(1)
  const video = readFileSync('tests/backend/agent-connections/fixtures/pilot.mp4')
  const videoBytes = Buffer.concat([video, Buffer.from([0])])
  const videoTicket = await media.prepare(grant, { ...manifest(videoBytes, 'video/mp4'), session_key })
  expect((await upload(videoTicket.upload_token, videoBytes)).body.entry_id).toBe(first.body.entry_id)
  const document = await prisma.document.findFirstOrThrow({ where: { docable_type: 'Post', docable_id: first.body.entry_id } })
  expect((document.content as any).content.map((node: any) => node.type).filter((type: string) => type !== 'paragraph')).toEqual(['image', 'audio', 'video'])
  expect((await upload(ticket.upload_token, audioBytes)).body.outcome).toBe('duplicate')
})

it('rejects invalid manifests, fake images, expired tickets and disconnected grants before upload', async () => {
  const bytes = Buffer.from('not an image'), input = manifest(bytes)
  for (const bad of [{ filename: '/private/path' }, { content_type: 'text/html' }, { byte_size: 100 * 1024 * 1024 + 1 }, { sha256: 'bad' }]) expect(() => validateMediaCapture({ ...input, ...bad })).toThrow()
  const ticket = await media.prepare(grant, input)
  expect((await upload(ticket.upload_token, bytes)).status).toBe(400)
  await prisma.agentMediaTicket.updateMany({ where: { connection_id: grant.id }, data: { expires_at: new Date(0) } })
  expect((await upload(ticket.upload_token, bytes)).status).toBe(401)
  const current = await media.prepare(grant, input)
  await agents.revoke(userId, grant.id)
  expect((await upload(current.upload_token, bytes)).status).toBe(401)
})

it('saves a selected image in an isolated entry and publishes only that image to the authorized Room', async () => {
  const now = new Date(), session_key = randomUUID()
  const rooms = withTestDependencies(new RoomAccessService(), { prisma })
  Object.assign(agents, { rooms }); Object.assign(entries, { circleAccess: rooms }); Object.assign(uploads, { circleAccess: rooms })
  const room = await prisma.room.create({ data: { name: 'Direct sharing', owner_id: userId, created_at: now, updated_at: now } })
  await prisma.roomMembership.create({ data: { room_id: room.id, user_id: userId, created_at: now, updated_at: now } })
  const connection = await agents.create(userId, { project_id: projectId, room_id: room.id, name: 'Direct sharing test', reporting_consent: false })
  const sharingGrant = await agents.authenticate(`Bearer ${connection.token}`)
  const publisher = withTestDependencies(new EntriesService(), { prisma, circleAccess: rooms,
    notifications: { createPostNotification: vi.fn(async () => null), createMentionNotifications: vi.fn(async () => []), enqueueNotificationEvents: vi.fn(async () => {}) },
    realtime: { emit: vi.fn(), chatRoom: () => 'test' }, read: { draftPayload: async (id: number) => ({ id }) } })
  const sharing = withTestDependencies(new AgentSharingService(), { prisma, projects: entries, entries: publisher, rooms })
  const earlier = await sharp({ create: { width: 13, height: 13, channels: 3, background: 'blue' } }).png().toBuffer()
  const first = await media.prepare(sharingGrant, { ...manifest(earlier), session_key })
  const firstSave = await upload(first.upload_token, earlier)
  expect(firstSave.status).toBe(201)
  const selected = await sharp({ create: { width: 17, height: 17, channels: 3, background: 'green' } }).png().toBuffer()
  const capture = { ...manifest(selected), session_key, new_entry: true }
  const ticket = await media.prepare(sharingGrant, capture)
  const saved = await upload(ticket.upload_token, selected)
  expect(saved.status).toBe(201)
  expect(saved.body.entry_id).not.toBe(firstSave.body.entry_id)
  const source = (await sharing.list(sharingGrant, { view: 'all' })).entries.find(row => row.entry_id === saved.body.entry_id)!
  const request = { operation_id: randomUUID(), entry_id: source.entry_id, source_revision: source.source_revision }
  const result = await sharing.share(sharingGrant, request)
  expect(result.outcome).toBe('shared')
  const copy = await prisma.entry.findUniqueOrThrow({ where: { id: result.entry_id } })
  expect(copy).toMatchObject({ room_id: room.id, source_entry_id: saved.body.entry_id, status: 'published' })
  const document = await prisma.document.findFirstOrThrow({ where: { docable_type: 'Post', docable_id: copy.id } })
  expect(document.content).toMatchObject({ content: [{ type: 'image' }] })
  expect((document.content as { content: unknown[] }).content).toHaveLength(1)
  expect((await sharing.share(sharingGrant, request)).entry_id).toBe(copy.id)
  expect(await prisma.entry.count({ where: { source_entry_id: saved.body.entry_id, room_id: room.id, status: 'published' } })).toBe(1)
})
