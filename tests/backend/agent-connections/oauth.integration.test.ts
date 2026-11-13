import 'reflect-metadata'
import { beforeAll, afterAll, it, expect } from 'vitest'
import { randomUUID, createHash } from 'node:crypto'
import { Module } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import type { INestApplication } from '@nestjs/common'
import { mcpAuthRouter } from '@modelcontextprotocol/sdk/server/auth/router.js'
import { AgentOAuthService } from '../../../server/api/v1/agent-connections/agent-oauth.service'
import { AgentConnectionsService } from '../../../server/api/v1/agent-connections/agent-connections.service'
import { PrismaService } from '../../../server/prisma/prisma.service'

const prisma = new PrismaService(), agents = new AgentConnectionsService(), oauth = new AgentOAuthService()
let userId: number, projectId: number, origin: string, app: INestApplication
const clients: string[] = []
beforeAll(async () => {
  Object.assign(agents, { prisma }); Object.assign(oauth, { prisma, agents })
  const now = new Date()
  userId = (await prisma.user.create({ data: { email: `${randomUUID()}@oauth.test`, username: 'OAuth pilot', created_at: now, updated_at: now } })).id
  projectId = (await prisma.project.create({ data: { owner_id: userId, name: 'OAuth', created_at: now, updated_at: now } })).id
  @Module({}) class OAuthTestModule {}
  app = await NestFactory.create(OAuthTestModule, { logger: false })
  app.getHttpAdapter().getInstance().set('trust proxy', 1)
  process.env.AFIRE_PUBLIC_URL = 'http://localhost:4000'
  app.use(mcpAuthRouter({ provider: oauth, issuerUrl: new URL('http://localhost:4000'), resourceServerUrl: new URL('http://localhost:4000/api/mcp'), scopesSupported: ['project:capture'] }))
  await app.listen(0, '127.0.0.1')
  origin = await app.getUrl()
})
afterAll(async () => {
  await app.close()
  await prisma.agentOAuthToken.deleteMany({ where: { client_id: { in: clients } } })
  await prisma.agentOAuthRequest.deleteMany({ where: { client_id: { in: clients } } })
  await prisma.agentOAuthClient.deleteMany({ where: { id: { in: clients } } })
  await prisma.agentConnection.deleteMany({ where: { user_id: userId } })
  await prisma.project.delete({ where: { id: projectId } }); await prisma.user.delete({ where: { id: userId } })
  delete process.env.AFIRE_PUBLIC_URL
  await prisma.$disconnect()
})
async function register() {
  const response = await fetch(`${origin}/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ client_name: 'Codex test', redirect_uris: ['http://127.0.0.1:1455/callback'], token_endpoint_auth_method: 'none', grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'] }) })
  expect(response.status).toBe(201)
  const client = await response.json(); clients.push(client.client_id); return client
}
async function request(clientId: string) {
  const verifier = 'x'.repeat(64)
  const params = new URLSearchParams({ client_id: clientId, response_type: 'code', redirect_uri: 'http://127.0.0.1:1455/callback', code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256', state: 'bound-state', scope: 'project:capture', resource: 'http://localhost:4000/api/mcp' })
  const response = await fetch(`${origin}/authorize?${params}`, { redirect: 'manual' })
  expect(response.status).toBe(302)
  return { verifier, id: new URL(response.headers.get('location')!).searchParams.get('request')! }
}
async function exchange(body: Record<string, string>) {
  const response = await fetch(`${origin}/token`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(body) })
  return { status: response.status, body: await response.json() }
}
it('discovers, registers, approves, exchanges PKCE once, rotates refresh and disconnects', async () => {
  const metadata = await (await fetch(`${origin}/.well-known/oauth-protected-resource/api/mcp`)).json()
  expect(metadata.resource).toBe('http://localhost:4000/api/mcp')
  const client = await register(), pending = await request(client.client_id)
  expect(await oauth.describe(pending.id)).toMatchObject({ client_name: 'Codex test' })
  await expect(oauth.decide(userId + 100000, pending.id, { approve: true, project_id: projectId })).rejects.toThrow()
  const decision = await oauth.decide(userId, pending.id, { approve: true, project_id: projectId, reporting_consent: true })
  const callback = new URL(decision.redirect)
  expect(callback.searchParams.get('state')).toBe('bound-state')
  const input = { grant_type: 'authorization_code', code: callback.searchParams.get('code')!, client_id: client.client_id, code_verifier: pending.verifier, redirect_uri: 'http://127.0.0.1:1455/callback', resource: 'http://localhost:4000/api/mcp' }
  expect((await exchange({ ...input, code_verifier: 'bad'.repeat(20) })).status).toBe(400)
  expect((await exchange({ ...input, resource: `${origin}/wrong` })).status).toBe(400)
  const token = await exchange(input)
  expect(token.status).toBe(200)
  const grant = await agents.authenticate(`Bearer ${token.body.access_token}`)
  expect(grant).toMatchObject({ project_id: projectId, reporting_consent: true })
  expect((await exchange(input)).status).toBe(400)
  const refresh = { grant_type: 'refresh_token', refresh_token: token.body.refresh_token, client_id: client.client_id }
  const rotated = await exchange(refresh)
  expect(rotated.status).toBe(200)
  expect((await exchange(refresh)).status).toBe(400)
  await agents.revoke(userId, grant.id)
  await expect(agents.authenticate(`Bearer ${rotated.body.access_token}`)).rejects.toThrow()
  expect((await exchange({ ...refresh, refresh_token: rotated.body.refresh_token })).status).toBe(400)
})
it('cancels without allocating a connection and rejects unregistered redirects', async () => {
  const client = await register(), pending = await request(client.client_id)
  const count = await prisma.agentConnection.count({ where: { user_id: userId } })
  expect(new URL((await oauth.decide(userId, pending.id, { approve: false })).redirect).searchParams.get('error')).toBe('access_denied')
  expect(await prisma.agentConnection.count({ where: { user_id: userId } })).toBe(count)
  await expect(oauth.describe(pending.id)).rejects.toThrow()
  const response = await fetch(`${origin}/authorize?${new URLSearchParams({ client_id: client.client_id, response_type: 'code', redirect_uri: 'https://attacker.test/callback', code_challenge: 'x'.repeat(43), code_challenge_method: 'S256' })}`, { redirect: 'manual' })
  expect(response.status).toBe(400)
  expect(response.headers.get('location')).toBeNull()
})
