import { AgentSharingService } from '../../../server/api/v1/agent-connections/agent-sharing.service'
import 'reflect-metadata'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { randomUUID } from 'node:crypto'
import { PrismaService } from '../../../server/prisma/prisma.service'
import { ProjectEntriesService } from '../../../server/api/v1/projects/project-entries.service'
import { AgentConnectionsService, captureLinkIdentity } from '../../../server/api/v1/agent-connections/agent-connections.service'
import { Module } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { McpController } from '../../../server/api/v1/agent-connections/mcp.controller'
import { AgentMediaService } from '../../../server/api/v1/agent-connections/agent-media.service'
import { AuthService } from '../../../server/api/v1/auth/auth.service'

const prisma = new PrismaService()
const entries = new ProjectEntriesService()
const agents = new AgentConnectionsService()
let userId: number, projectId: number, otherProjectId: number
let token: string, connectionId: string
beforeAll(async () => {
  Object.assign(entries, { prisma, linkPreviews: { resolve: async (url: string) => ({ id: 1, url, title: "Captured page title", description: "Saved metadata", status: "ready" }) }, uploads: { assertContentMediaAccess: async () => {} } })
  Object.assign(agents, { prisma, entries })
  const now = new Date()
  const user = await prisma.user.create({ data: { email: `${randomUUID()}@agent-capture.test`, username: 'Capture pilot', created_at: now, updated_at: now } })
  userId = user.id
  projectId = (await prisma.project.create({ data: { owner_id: userId, name: 'Capture', created_at: now, updated_at: now } })).id
  otherProjectId = (await prisma.project.create({ data: { owner_id: userId, name: 'Other', created_at: now, updated_at: now } })).id
  const created = await agents.create(userId, { name: 'Codex', project_id: projectId, reporting_consent: false })
  token = created.token; connectionId = created.id
})
afterAll(async () => {
  const ids = (await prisma.entry.findMany({ where: { user_id: userId }, select: { id: true } })).map(item => item.id)
  await prisma.document.deleteMany({ where: { docable_type: 'Post', docable_id: { in: ids } } })
  await prisma.agentCaptureOperation.deleteMany({ where: { user_id: userId } })
  await prisma.agentCaptureReceipt.deleteMany({ where: { user_id: userId } })
  await prisma.agentCaptureSession.deleteMany({ where: { user_id: userId } })
  await prisma.agentConnection.deleteMany({ where: { user_id: userId } })
  await prisma.entry.deleteMany({ where: { user_id: userId } })
  await prisma.project.deleteMany({ where: { id: { in: [projectId, otherProjectId] } } })
  await prisma.user.delete({ where: { id: userId } })
  await prisma.$disconnect()
})

it('hashes connection keys and keeps them separate from ordinary user tokens', async () => {
  const stored = await prisma.agentConnection.findUniqueOrThrow({ where: { id: connectionId } })
  expect(stored.token_hash).not.toContain(token)
  expect(JSON.stringify(await agents.list(userId))).not.toContain(stored.token_hash)
  expect(() => new AuthService().verifyAccessToken(token)).toThrow()
  await expect(agents.authenticate('Bearer invalid')).rejects.toThrow()
  const grant = await agents.authenticate(`Bearer ${token}`)
  expect(await agents.project(grant)).toMatchObject({ id: projectId, room_sharing: false })
  await expect(agents.create(userId + 1000000, { name: 'Denied', project_id: projectId, reporting_consent: false })).rejects.toThrow('Project access')
})

it('saves through the canonical entry service, leaves human drafts alone and serializes duplicates', async () => {
  const human = await entries.create(projectId, userId)
  const grant = await agents.authenticate(`Bearer ${token}`)
  const input = { operation_id: randomUUID(), url: 'https://example.org/art' }
  const results = await Promise.all([agents.saveLink(grant, input), agents.saveLink(grant, input), agents.saveLink(grant, { ...input, operation_id: randomUUID() })])
  expect(results.filter(item => item.outcome === 'saved')).toHaveLength(1)
  const saved = results.find(item => item.outcome === 'saved')!
  expect(new Set(results.map(item => item.entry_id)).size).toBe(1)
  expect(saved.entry_id).not.toBe(human.id)
  expect(await prisma.entry.findUnique({ where: { id: saved.entry_id } })).toMatchObject({ status: 'published', room_id: null, automated_creation: true })
  expect(await entries.show(projectId, saved.entry_id!, userId)).toMatchObject({ automated_creation: true })
  expect(await prisma.entry.findUnique({ where: { id: human.id } })).toMatchObject({ status: 'draft', automated_creation: false })
  await expect(agents.saveLink(grant, { ...input, url: 'https://example.org/different' })).rejects.toThrow('different capture')
  const current = await prisma.entry.findUniqueOrThrow({ where: { id: saved.entry_id } })
  await entries.changeLocation(projectId, current.id, userId, current.updated_at.getTime(), null)
  expect(await agents.saveLink(grant, { ...input, operation_id: randomUUID() })).toEqual({ outcome: 'suppressed_deleted' })
  expect((await agents.saveLink(grant, { ...input, source_version: 'new-artwork', operation_id: randomUUID() })).outcome).toBe('saved')
})

it('resumes after a save succeeds but its caller loses the response without overwriting human edits', async () => {
  const grant = await agents.authenticate(`Bearer ${token}`)
  const input = { operation_id: randomUUID(), url: 'https://example.org/recovery' }
  const original = entries.update.bind(entries)
  entries.update = async (...args) => { await original(...args); throw new Error('Lost response') }
  try { await expect(agents.saveLink(grant, input)).rejects.toThrow('Lost response') } finally { entries.update = original }
  const receipt = await prisma.agentCaptureReceipt.findUniqueOrThrow({ where: { user_id_project_id_source_hash: { user_id: userId, project_id: projectId, source_hash: captureLinkIdentity(input).sourceHash } } })
  const post = await prisma.entry.findUniqueOrThrow({ where: { user_id_creation_request_key: { user_id: userId, creation_request_key: `agent_${receipt.id}` } } })
  await entries.update(projectId, post.id, userId, { expected_revision: post.updated_at.getTime(), intent: 'Human title' })
  expect(await agents.saveLink(grant, input)).toMatchObject({ outcome: 'duplicate', entry_id: post.id })
  expect((await prisma.entry.findUniqueOrThrow({ where: { id: post.id } })).project_intent).toBe('Human title')
  const current = await prisma.entry.findUniqueOrThrow({ where: { id: post.id } })
  await entries.changeLocation(projectId, post.id, userId, current.updated_at.getTime(), otherProjectId)
  expect(await agents.saveLink(grant, { ...input, operation_id: randomUUID() })).toEqual({ outcome: 'suppressed_moved' })
})

it('rejects expired and revoked grants, including an already-authenticated pending call', async () => {
  const grant = await agents.authenticate(`Bearer ${token}`)
  await agents.revoke(userId, connectionId)
  await expect(agents.authenticate(`Bearer ${token}`)).rejects.toThrow('revoked')
  await expect(agents.saveLink(grant, { operation_id: randomUUID(), url: 'https://example.org/denied' })).rejects.toThrow('revoked')
  const expiring = await agents.create(userId, { name: 'Expiry', project_id: projectId, reporting_consent: false })
  await prisma.agentConnection.update({ where: { id: expiring.id }, data: { expires_at: new Date(0) } })
  await expect(agents.authenticate(`Bearer ${expiring.token}`)).rejects.toThrow('expired')
})

it('rejects executable links, embedded credentials and malformed workflow data', () => {
  for (const url of ['javascript:alert(1)', 'file:///tmp/art', 'https://user:pass@example.org']) expect(() => captureLinkIdentity({ operation_id: randomUUID(), url })).toThrow()
  expect(() => captureLinkIdentity({ operation_id: 'invalid', url: 'https://example.org' })).toThrow()
  expect(() => captureLinkIdentity({ operation_id: randomUUID(), url: 'https://example.org', source: 'secret-path' as never })).toThrow()
})

it('serves the real MCP handshake and tools over HTTP with authentication and revocation', async () => {
  @Module({ controllers: [McpController], providers: [{ provide: AgentSharingService, useValue: {} }, { provide: AgentConnectionsService, useValue: agents }, { provide: AgentMediaService, useValue: {} }] })
  class PilotModule {}
  const app = await NestFactory.create(PilotModule, { logger: false })
  await app.listen(0, '127.0.0.1')
  const address = await app.getUrl()
  const credential = await agents.create(userId, { name: 'HTTP trial', project_id: projectId, reporting_consent: false })
  const client = new Client({ name: 'pilot-test', version: '1.0.0' })
  try {
    const denied = await fetch(`${address}/api/mcp`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })
    expect(denied.status).toBe(401)
    const originDenied = await fetch(`${address}/api/mcp`, { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://other.example', authorization: `Bearer ${credential.token}` }, body: '{}' })
    expect(originDenied.status).toBe(403)
    await client.connect(new StreamableHTTPClientTransport(new URL(`${address}/api/mcp`), { requestInit: { headers: { Authorization: `Bearer ${credential.token}` } } }))
    expect((await client.listTools()).tools.map(tool => tool.name)).toEqual(['get_capture_project', 'save_link', 'prepare_media_capture', 'get_capture_status', 'report_capture_outcome'])
    const discovery = await client.callTool({ name: 'get_capture_project', arguments: {} })
    expect(JSON.parse((discovery.content as Array<{ text: string }>)[0].text)).toMatchObject({ id: projectId, room_sharing: false })
    const input = { operation_id: randomUUID(), session_key: randomUUID(), url: 'https://example.org/http' }
    const saved = await client.callTool({ name: 'save_link', arguments: input })
    expect(saved.isError).not.toBe(true)
    expect(JSON.parse((saved.content as Array<{ text: string }>)[0].text)).toMatchObject({ outcome: 'saved' })
    const repeat = await client.callTool({ name: 'save_link', arguments: input })
    expect(JSON.parse((repeat.content as Array<{ text: string }>)[0].text)).toMatchObject({ outcome: 'duplicate' })
    const entryId = JSON.parse((saved.content as Array<{ text: string }>)[0].text).entry_id
    await prisma.document.deleteMany({ where: { docable_type: 'Post', docable_id: entryId } })
    await prisma.entry.delete({ where: { id: entryId } })
    const removed = await client.callTool({ name: 'save_link', arguments: { ...input, operation_id: randomUUID() } })
    expect(JSON.parse((removed.content as Array<{ text: string }>)[0].text)).toEqual({ outcome: 'suppressed_deleted' })
    await agents.revoke(userId, credential.id)
    await expect(client.listTools()).rejects.toThrow()
  } finally { await client.close(); await app.close() }
})

it('does not report workflow outcomes without consent or accept fabricated save outcomes', async () => {
  const created = await agents.create(userId, { project_id: projectId, name: 'No reporting', reporting_consent: false })
  const grant = await agents.authenticate(`Bearer ${created.token}`)
  expect(await agents.reportOutcome(grant, { attempt_id: randomUUID(), outcome: 'declined', trigger: 'completion_offer', source: 'agent_session' })).toEqual({ accepted: false })
  await expect(agents.reportOutcome(grant, { attempt_id: randomUUID(), outcome: 'saved', trigger: 'user_request', source: 'agent_session' })).rejects.toThrow()
})

it('appends concurrent captures to a session, preserves human edits and deduplicates retries', async () => {
  const credential = await agents.create(userId, { project_id: projectId, name: 'Session', reporting_consent: false })
  const grant = await agents.authenticate(`Bearer ${credential.token}`), session_key = randomUUID()
  const inputs = [1, 2, 3].map(number => ({ operation_id: randomUUID(), session_key, url: `https://example.org/session/${credential.id}/${number}` }))
  const results = await Promise.all(inputs.map(input => agents.saveLink(grant, input)))
  expect(new Set(results.map(result => result.entry_id)).size).toBe(1)
  const entryId = results[0].entry_id!
  let document = await prisma.document.findFirstOrThrow({ where: { docable_type: 'Post', docable_id: entryId } })
  for (const input of inputs) expect(JSON.stringify(document.content).split(input.url).length - 1).toBe(2) // link text and href
  const current = await prisma.entry.findUniqueOrThrow({ where: { id: entryId } })
  await entries.update(projectId, entryId, userId, { expected_revision: current.updated_at.getTime(), intent: 'Human title', content: { type: 'doc', content: [...(document.content as any).content, { type: 'paragraph', content: [{ type: 'text', text: 'Human reflection' }] }] } })
  await agents.saveLink(grant, { operation_id: randomUUID(), session_key, url: `https://example.org/session/${credential.id}/4` })
  expect(await agents.saveLink(grant, inputs[0])).toMatchObject({ outcome: 'duplicate', entry_id: entryId })
  document = await prisma.document.findFirstOrThrow({ where: { docable_type: 'Post', docable_id: entryId } })
  expect(JSON.stringify(document.content)).toContain('Human reflection')
  expect((await prisma.entry.findUniqueOrThrow({ where: { id: entryId } })).project_intent).toBe('Human title')
})

it('splits at a four-hour capture gap, isolates conversations, and honors explicit session targets', async () => {
  const credential = await agents.create(userId, { project_id: projectId, name: 'Boundaries', reporting_consent: false })
  const grant = await agents.authenticate(`Bearer ${credential.token}`), session_key = randomUUID()
  const capture = (extra = {}) => agents.saveLink(grant, { operation_id: randomUUID(), session_key, url: `https://example.org/boundary/${randomUUID()}`, ...extra })
  const first = await capture()
  const other = await capture({ session_key: randomUUID() })
  expect(other.entry_id).not.toBe(first.entry_id)
  await prisma.agentCaptureSession.updateMany({ where: { connection_id: grant.id, conversation_key: session_key }, data: { last_capture_at: new Date(Date.now() - 4 * 60 * 60 * 1000 - 1) } })
  const afterGap = await capture()
  expect(afterGap.entry_id).not.toBe(first.entry_id)
  const forced = await capture({ new_entry: true })
  expect(forced.entry_id).not.toBe(afterGap.entry_id)
  expect((await capture({ entry_id: first.entry_id })).entry_id).toBe(first.entry_id)
  const human = await entries.create(projectId, userId)
  await expect(capture({ entry_id: human.id })).rejects.toThrow('session entry')
  const otherConnection = await agents.create(userId, { project_id: projectId, name: 'Other connection', reporting_consent: false })
  await expect(agents.saveLink(await agents.authenticate(`Bearer ${otherConnection.token}`), { operation_id: randomUUID(), session_key, entry_id: first.entry_id, url: 'https://example.org/not-your-session' })).rejects.toThrow('session entry')
})

it('commits an appended capture receipt with its document even when the response is lost', async () => {
  const credential = await agents.create(userId, { project_id: projectId, name: 'Append recovery', reporting_consent: false })
  const grant = await agents.authenticate(`Bearer ${credential.token}`), session_key = randomUUID()
  const first = await agents.saveLink(grant, { operation_id: randomUUID(), session_key, url: `https://example.org/${randomUUID()}` })
  const input = { operation_id: randomUUID(), session_key, url: `https://example.org/${randomUUID()}` }
  const update = entries.update.bind(entries)
  entries.update = async (...args) => { await update(...args); throw new Error('Response lost') }
  try { await expect(agents.saveLink(grant, input)).rejects.toThrow('Response lost') } finally { entries.update = update }
  expect(await agents.saveLink(grant, input)).toMatchObject({ outcome: 'duplicate', entry_id: first.entry_id })
  const document = await prisma.document.findFirstOrThrow({ where: { docable_type: 'Post', docable_id: first.entry_id! } })
  expect(JSON.stringify(document.content).split(input.url).length - 1).toBe(2)
  const current = await prisma.entry.findUniqueOrThrow({ where: { id: first.entry_id! } })
  await entries.changeLocation(projectId, current.id, userId, current.updated_at.getTime(), null)
  expect(await agents.saveLink(grant, input)).toEqual({ outcome: 'suppressed_deleted' })
  expect(await agents.saveLink(grant, { operation_id: randomUUID(), session_key, url: `https://example.org/${randomUUID()}` })).toEqual({ outcome: 'suppressed_deleted' })
})

it('rejects a document-only human edit made during append preparation and preserves it on retry', async () => {
  const credential = await agents.create(userId, { project_id: projectId, name: 'Concurrent edit', reporting_consent: false })
  const grant = await agents.authenticate(`Bearer ${credential.token}`), session_key = randomUUID()
  const first = await agents.saveLink(grant, { operation_id: randomUUID(), session_key, url: `https://example.org/${randomUUID()}` })
  const input = { operation_id: randomUUID(), session_key, url: `https://example.org/${randomUUID()}` }
  const update = entries.update.bind(entries)
  entries.update = async (...args) => {
    const document = await prisma.document.findFirstOrThrow({ where: { docable_type: 'Post', docable_id: first.entry_id! } })
    await prisma.document.update({ where: { id: document.id }, data: { content: { type: 'doc', content: [...(document.content as any).content, { type: 'paragraph', content: [{ type: 'text', text: 'Concurrent human edit' }] }] }, version: { increment: 1 } } })
    return update(...args)
  }
  try { await expect(agents.saveLink(grant, input)).rejects.toThrow('document changed') } finally { entries.update = update }
  expect((await agents.saveLink(grant, input)).outcome).toBe('saved')
  const document = await prisma.document.findFirstOrThrow({ where: { docable_type: 'Post', docable_id: first.entry_id! } })
  expect(JSON.stringify(document.content)).toContain('Concurrent human edit')
})

it('captures link metadata once through the canonical save and preserves URL dismissals', async () => {
  const connection = await agents.create(userId, { name: 'Preview trial', project_id: projectId, reporting_consent: false })
  const grant = await agents.authenticate(`Bearer ${connection.token}`)
  const url = 'https://example.org/snapshot#part'
  const result = await agents.saveLink(grant, { session_key: randomUUID(), operation_id: randomUUID(), url })
  const id = result.entry_id!
  let entry = await entries.show(projectId, id, userId)
  expect(entry.format_data).toMatchObject({ entry_link_previews: [{ url, hidden: false, preview: { title: 'Captured page title' } }] })
  entry = await entries.update(projectId, id, userId, { expected_revision: new Date(entry.updated_at).getTime(), format_data: { dismissed_link_preview_urls: [url] } })
  expect(entry.format_data).toMatchObject({ entry_link_previews: [{ url, hidden: true }] })
  entry = await entries.update(projectId, id, userId, { expected_revision: new Date(entry.updated_at).getTime(), content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Still working' }] }] } })
  entry = await entries.update(projectId, id, userId, { expected_revision: new Date(entry.updated_at).getTime(), content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: url, marks: [{ type: 'link', attrs: { href: url } }] }] }] } })
  expect(entry.format_data).toMatchObject({ entry_link_previews: [{ url, hidden: true, preview: { title: 'Captured page title' } }] })
})
