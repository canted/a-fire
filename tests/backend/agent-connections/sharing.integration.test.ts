import { withTestDependencies } from "../helpers/service";
import 'reflect-metadata'
import { randomUUID } from 'node:crypto'
import { PrismaService } from '../../../server/prisma/prisma.service'
import { AgentConnectionsService } from '../../../server/api/v1/agent-connections/agent-connections.service'
import { AgentSharingService } from '../../../server/api/v1/agent-connections/agent-sharing.service'
import { ProjectEntriesService } from '../../../server/api/v1/projects/project-entries.service'
import { EntriesService } from '../../../server/api/v1/entries/entries.service'
import { RoomAccessService } from '../../../server/api/v1/rooms/room-access.service'
import { UploadsService } from '../../../server/api/v1/uploads/uploads.service'
import { vi, it, expect } from 'vitest'

it('scopes history, publishes canonical independent copies, recovers retries and honors revoked permissions', async () => {
  const prisma = new PrismaService(), rollback = new Error('rollback sharing pilot')
  try { await prisma.$transaction(async tx => {
    const now = new Date()
    const user = await tx.user.create({ data: { email: `${randomUUID()}@sharing.test`, username: 'Artist', created_at: now, updated_at: now } })
    const other = await tx.user.create({ data: { email: `${randomUUID()}@sharing.test`, username: 'Other artist', created_at: now, updated_at: now } })
    const room = await tx.room.create({ data: { name: 'Peers', owner_id: user.id, created_at: now, updated_at: now } })
    const membership = await tx.roomMembership.create({ data: { user_id: user.id, room_id: room.id, created_at: now, updated_at: now } })
    const project = await tx.project.create({ data: { owner_id: user.id, name: 'Work', created_at: now, updated_at: now } })
    const database = Object.assign(Object.create(tx), { $transaction: (fn: (db: typeof tx) => unknown) => fn(tx) })
    const rooms = withTestDependencies(new RoomAccessService(), { prisma: database })
    const uploads = withTestDependencies(new UploadsService(), { prisma: database, circleAccess: rooms })
    const projects = withTestDependencies(new ProjectEntriesService(), { prisma: database, circleAccess: rooms, uploads })
    const entries = withTestDependencies(new EntriesService(), { prisma: database, circleAccess: rooms,
      notifications: { createPostNotification: vi.fn(async () => null), createMentionNotifications: vi.fn(async () => []), enqueueNotificationEvents: vi.fn(async () => {}) },
      realtime: { emit: vi.fn(), chatRoom: () => 'test' }, read: { draftPayload: async (id: number) => ({ id }) } })
    const agents = withTestDependencies(new AgentConnectionsService(), { prisma: database, entries: projects, rooms })
    const sharing = withTestDependencies(new AgentSharingService(), { prisma: database, projects, entries, rooms })
    const created = await agents.create(user.id, { project_id: project.id, room_id: room.id, name: 'Codex', reporting_consent: false })
    const grant = await agents.authenticate(`Bearer ${created.token}`)
    expect(await agents.project(grant)).toMatchObject({ room_sharing: true, room: { id: room.id } })
    const captureOnly = await agents.create(user.id, { project_id: project.id, name: 'Old grant', reporting_consent: false })
    await expect(sharing.list(await agents.authenticate(`Bearer ${captureOnly.token}`))).rejects.toThrow('authorize a Room')
    await expect(agents.create(other.id, { project_id: project.id, room_id: room.id, name: 'Denied', reporting_consent: false })).rejects.toThrow()
    const source = await tx.entry.create({ data: { user_id: user.id, project_id: project.id, room_id: null, creation_origin: 'project_material', status: 'published', created_at: now, updated_at: now } })
    const content = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Human material' }] }] }
    await tx.document.create({ data: { docable_type: 'Post', docable_id: source.id, content, version: 1, created_at: now, updated_at: now } })
    await tx.entry.createMany({ data: [
      { user_id: other.id, project_id: project.id, creation_origin: 'project_material', status: 'published', created_at: now, updated_at: now },
      { user_id: user.id, project_id: project.id, creation_origin: 'project_feedback', status: 'published', created_at: now, updated_at: now },
      { user_id: user.id, project_id: project.id, creation_origin: 'project_material', status: 'draft', created_at: now, updated_at: now },
    ] })
    const log = await sharing.list(grant)
    expect(log.entries.map(row => row.entry_id)).toEqual([source.id])
    const input = { operation_id: randomUUID(), entry_id: source.id, source_revision: log.entries[0].source_revision }
    await expect(sharing.share(grant, { ...input, source_revision: '0'.repeat(64) })).rejects.toThrow()
    const publish = entries.publish.bind(entries)
    const spy = vi.spyOn(entries, 'publish').mockRejectedValueOnce(new Error('Interrupted before publication'))
    await expect(sharing.share(grant, input)).rejects.toThrow('Interrupted')
    spy.mockRestore()
    const prepared = await tx.entry.findUniqueOrThrow({ where: { user_id_share_request_key: { user_id: user.id, share_request_key: `agent_share_${input.operation_id}` } } })
    const preparedDocument = await tx.document.findFirstOrThrow({ where: { docable_type: 'Post', docable_id: prepared.id } })
    await tx.document.update({ where: { id: preparedDocument.id }, data: { version: 2 } })
    await expect(sharing.share(grant, input)).rejects.toThrow('prepared share changed')
    expect((await tx.entry.findUniqueOrThrow({ where: { id: prepared.id } })).status).toBe('draft')
    await tx.document.update({ where: { id: preparedDocument.id }, data: { version: 1 } })
    const lost = vi.spyOn(entries, 'publish').mockImplementationOnce(async (...args) => { await publish(...args); throw new Error('Lost response') })
    await expect(sharing.share(grant, input)).rejects.toThrow('Lost response')
    lost.mockRestore()
    const published = await sharing.share(grant, input)
    expect(published.outcome).toBe('shared')
    expect(await tx.entry.findUnique({ where: { id: published.entry_id } })).toMatchObject({ status: 'published', room_id: room.id, source_entry_id: source.id, automated_sharing: true, room_statement: null, shared_feedback: [] })
    expect(await tx.document.findFirst({ where: { docable_type: 'Post', docable_id: published.entry_id } })).toMatchObject({ content })
    expect(await sharing.share(grant, input)).toEqual(published)
    expect((await sharing.share(grant, { ...input, operation_id: randomUUID() })).outcome).toBe('already_shared')
    expect((await sharing.list(grant)).entries).toHaveLength(0)
    expect((await sharing.list(grant, { view: 'shared' })).entries[0].shares[0].id).toBe(published.entry_id)
    await tx.document.updateMany({ where: { docable_type: 'Post', docable_id: source.id }, data: { content: { type: 'doc', content: [] }, version: { increment: 1 } } })
    expect(await tx.document.findFirst({ where: { docable_type: 'Post', docable_id: published.entry_id } })).toMatchObject({ content })
    await tx.entry.update({ where: { id: published.entry_id }, data: { status: 'deleted' } })
    expect((await sharing.list(grant)).entries).toHaveLength(0)
    expect((await sharing.list(grant, { view: 'all' })).entries[0].sharing_suppressed).toBe(true)
    await expect(sharing.share(grant, input)).rejects.toThrow('removed')
    await expect(sharing.share(grant, { ...input, operation_id: randomUUID() })).rejects.toThrow('removed')
    await tx.roomMembership.update({ where: { id: membership.id }, data: { disabled: true } })
    await expect(sharing.list(grant)).rejects.toThrow()
    await tx.roomMembership.update({ where: { id: membership.id }, data: { disabled: false } })
    await agents.revoke(user.id, grant.id)
    await expect(sharing.list(grant)).rejects.toThrow('revoked')
    await expect(sharing.share(grant, input)).rejects.toThrow('revoked')
    throw rollback
  }, { timeout: 30_000 }) } catch (error) { if (error !== rollback) throw error } finally { await prisma.$disconnect() }
})
