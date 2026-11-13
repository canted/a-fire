import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import type { Response } from 'express'
import type { OAuthServerProvider, AuthorizationParams } from '@modelcontextprotocol/sdk/server/auth/provider.js'
import type { OAuthClientInformationFull, OAuthTokenRevocationRequest } from '@modelcontextprotocol/sdk/shared/auth.js'
import { InvalidClientMetadataError, InvalidGrantError, InvalidScopeError, InvalidTargetError } from '@modelcontextprotocol/sdk/server/auth/errors.js'
import { Prisma, type AgentOAuthRequest } from '@prisma/client'
import { PrismaService } from '../../../prisma/prisma.service'
import { AgentConnectionsService } from './agent-connections.service'

const digest = (value: string) => createHash('sha256').update(value).digest('hex')
const secret = (prefix: string) => prefix + randomBytes(32).toString('base64url')
export const CAPTURE_SCOPE = 'project:capture'
export function agentOrigin() {
  const url = new URL(process.env.AFIRE_PUBLIC_URL || (process.env.NODE_ENV === 'production' ? process.env.APP_BASE_URL : undefined) || (process.env.NODE_ENV === 'production' ? 'https://afire.app' : 'http://localhost:4000'))
  if (url.username || url.password || url.search || url.hash || url.pathname !== '/' ||
      (url.protocol !== 'https:' && !(process.env.NODE_ENV !== 'production' && ['localhost', '127.0.0.1'].includes(url.hostname)))) throw new Error('AFIRE_PUBLIC_URL must be the public HTTPS origin')
  return url.origin
}
export const agentResource = () => new URL('/api/mcp', agentOrigin())

@Injectable()
export class AgentOAuthService implements OAuthServerProvider {
  readonly skipLocalPkceValidation = true
  @Inject(PrismaService) private readonly prisma!: PrismaService
  @Inject(AgentConnectionsService) private readonly agents!: AgentConnectionsService
  get clientsStore() {
    return {
      getClient: async (id: string) => {
        const row = await this.prisma.agentOAuthClient.findUnique({ where: { id } })
        return row ? row.metadata as unknown as OAuthClientInformationFull : undefined
      },
      registerClient: async (input: Omit<OAuthClientInformationFull, 'client_id' | 'client_id_issued_at'>) => {
        if (input.token_endpoint_auth_method !== 'none') throw new InvalidClientMetadataError('This connection supports public clients with PKCE')
        if (!input.redirect_uris.length || input.redirect_uris.length > 10) throw new InvalidClientMetadataError('Provide registered redirect URLs')
        for (const uri of input.redirect_uris) {
          const url = new URL(uri)
          if (url.username || url.password || url.hash ||
              (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['127.0.0.1', '[::1]', 'localhost'].includes(url.hostname)))) throw new InvalidClientMetadataError('Redirects must use HTTPS or loopback HTTP')
        }
        const metadata: OAuthClientInformationFull = { ...input, client_name: (input.client_name || 'Your agent').slice(0, 80), client_id: randomUUID(), client_id_issued_at: Math.floor(Date.now() / 1000) }
        delete metadata.client_secret
        delete metadata.client_secret_expires_at
        await this.prisma.agentOAuthClient.create({ data: { id: metadata.client_id, metadata: metadata as unknown as Prisma.InputJsonValue } })
        return metadata
      },
    }
  }
  private resource(resource?: URL) {
    if (resource && resource.href !== agentResource().href) throw new InvalidTargetError('Choose the A Fire MCP resource')
  }
  async authorize(client: OAuthClientInformationFull, params: AuthorizationParams, response: Response) {
    this.resource(params.resource)
    if (params.scopes?.some(scope => scope !== CAPTURE_SCOPE && scope !== 'offline_access')) throw new InvalidScopeError('Only Project capture is available')
    const row = await this.prisma.agentOAuthRequest.create({ data: {
      client_id: client.client_id, redirect_uri: params.redirectUri, state: params.state, challenge: params.codeChallenge,
      resource: agentResource().href, expires_at: new Date(Date.now() + 10 * 60 * 1000),
    } })
    response.redirect(new URL(`/app/agent-authorize?request=${row.id}`, agentOrigin()).href)
  }
  private async pending(id: string) {
    const row = await this.prisma.agentOAuthRequest.findUnique({ where: { id } })
    if (!row || row.expires_at <= new Date() || row.consumed_at || row.code_hash) throw new NotFoundException('This connection request expired. Start again in your agent.')
    return row
  }
  async describe(id: string) {
    const row = await this.pending(id)
    const client = await this.clientsStore.getClient(row.client_id)
    return { client_name: client?.client_name || 'Your agent', callback_origin: new URL(row.redirect_uri).origin, scope: CAPTURE_SCOPE }
  }
  async decide(userId: number, id: string, input: { approve: boolean; project_id?: number; room_id?: number; reporting_consent?: boolean }) {
    if (!input || typeof input.approve !== 'boolean') throw new BadRequestException('Choose Allow or Cancel')
    await this.pending(id)
    return this.prisma.$transaction(async tx => {
      const rows = await tx.$queryRaw<AgentOAuthRequest[]>`SELECT * FROM agent_oauth_requests WHERE id = ${id} FOR UPDATE`
      const row = rows[0]
      if (!row || row.expires_at <= new Date() || row.consumed_at || row.code_hash) throw new NotFoundException('This connection request expired. Start again in your agent.')
      const redirect = new URL(row.redirect_uri)
      if (row.state) redirect.searchParams.set('state', row.state)
      if (!input.approve) {
        await tx.agentOAuthRequest.update({ where: { id }, data: { consumed_at: new Date() } })
        redirect.searchParams.set('error', 'access_denied')
      } else {
        const client = await this.clientsStore.getClient(row.client_id)
        const grant = await this.agents.create(userId, { project_id: input.project_id, room_id: input.room_id, reporting_consent: input.reporting_consent ?? false, name: client?.client_name || 'Your agent' }, tx)
        const code = secret('afire_code_')
        await tx.agentOAuthRequest.update({ where: { id }, data: { connection_id: grant.id, code_hash: digest(code), expires_at: new Date(Date.now() + 60 * 1000) } })
        redirect.searchParams.set('code', code)
      }
      return { redirect: redirect.href }
    })
  }
  private async code(client: OAuthClientInformationFull, code: string) {
    const row = await this.prisma.agentOAuthRequest.findUnique({ where: { code_hash: digest(code) } })
    if (!row || row.client_id !== client.client_id || row.expires_at <= new Date() || row.consumed_at || !row.connection_id) throw new InvalidGrantError('Authorization code expired or already used')
    return row
  }
  async challengeForAuthorizationCode(client: OAuthClientInformationFull, code: string) { return (await this.code(client, code)).challenge }
  private async issue(tx: Prisma.TransactionClient, connectionId: string, clientId: string) {
    const grant = await tx.agentConnection.findUnique({ where: { id: connectionId } })
    if (!grant || grant.revoked_at || grant.expires_at <= new Date()) throw new InvalidGrantError('Connection expired or disconnected')
    const access = secret('afire_oauth_'), refresh = secret('afire_refresh_')
    const seconds = Math.min(3600, Math.floor((grant.expires_at.getTime() - Date.now()) / 1000))
    await tx.agentOAuthToken.createMany({ data: [
      { hash: digest(access), client_id: clientId, connection_id: connectionId, kind: 'access', expires_at: new Date(Date.now() + seconds * 1000) },
      { hash: digest(refresh), client_id: clientId, connection_id: connectionId, kind: 'refresh', expires_at: grant.expires_at },
    ] })
    return { access_token: access, refresh_token: refresh, token_type: 'Bearer', expires_in: seconds, scope: CAPTURE_SCOPE }
  }
  async exchangeAuthorizationCode(client: OAuthClientInformationFull, code: string, verifier?: string, redirectUri?: string, resource?: URL) {
    this.resource(resource)
    const row = await this.code(client, code)
    if (redirectUri !== row.redirect_uri || !verifier || createHash('sha256').update(verifier).digest('base64url') !== row.challenge) throw new InvalidGrantError('Authorization code binding does not match')
    return this.prisma.$transaction(async tx => {
      const used = await tx.agentOAuthRequest.updateMany({ where: { id: row.id, consumed_at: null, expires_at: { gt: new Date() } }, data: { consumed_at: new Date() } })
      if (!used.count) throw new InvalidGrantError('Authorization code already used')
      return this.issue(tx, row.connection_id!, client.client_id)
    })
  }
  async exchangeRefreshToken(client: OAuthClientInformationFull, token: string, scopes?: string[], resource?: URL) {
    this.resource(resource)
    if (scopes?.some(scope => scope !== CAPTURE_SCOPE)) throw new InvalidScopeError('Scope cannot be expanded')
    return this.prisma.$transaction(async tx => {
      const row = await tx.agentOAuthToken.findUnique({ where: { hash: digest(token) } })
      if (!row || row.kind !== 'refresh' || row.client_id !== client.client_id || row.expires_at <= new Date() || row.consumed_at) throw new InvalidGrantError('Refresh token expired or used')
      const used = await tx.agentOAuthToken.updateMany({ where: { hash: row.hash, consumed_at: null }, data: { consumed_at: new Date() } })
      if (!used.count) throw new InvalidGrantError('Refresh token already used')
      return this.issue(tx, row.connection_id, client.client_id)
    })
  }
  async verifyAccessToken(token: string) {
    await this.agents.authenticate(`Bearer ${token}`)
    const row = await this.prisma.agentOAuthToken.findUniqueOrThrow({ where: { hash: digest(token) } })
    return { token, clientId: row.client_id, scopes: [CAPTURE_SCOPE], expiresAt: Math.floor(row.expires_at.getTime() / 1000), resource: agentResource() }
  }
  async revokeToken(client: OAuthClientInformationFull, input: OAuthTokenRevocationRequest) {
    const row = await this.prisma.agentOAuthToken.findUnique({ where: { hash: digest(input.token) } })
    if (row?.client_id === client.client_id) await this.prisma.agentConnection.updateMany({ where: { id: row.connection_id, revoked_at: null }, data: { revoked_at: new Date() } })
  }
}
