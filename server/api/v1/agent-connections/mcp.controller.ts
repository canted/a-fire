import { AgentSharingService } from './agent-sharing.service'
import { AgentMediaService } from './agent-media.service'
import { agentResource } from './agent-oauth.service'
import { getOAuthProtectedResourceMetadataUrl } from '@modelcontextprotocol/sdk/server/auth/router.js'
import { Controller, Get, Post, Delete, Inject, Req, Res } from '@nestjs/common'
import type { Request, Response } from 'express'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import { z } from 'zod'
import { AgentConnectionsService } from './agent-connections.service'
import { captureTriggers, captureAcquisitions, captureSources } from '../../../../types/capture-analytics'

@Controller('api/mcp')
export class McpController {
  @Inject(AgentConnectionsService) private readonly agents!: AgentConnectionsService
  @Inject(AgentSharingService) private readonly sharing!: AgentSharingService
  @Inject(AgentMediaService) private readonly media!: AgentMediaService
  @Get() get(@Res() response: Response) { response.status(405).set('Allow', 'POST').end() }
  @Delete() delete(@Res() response: Response) { response.status(405).set('Allow', 'POST').end() }
  @Post() async handle(@Req() request: Request, @Res() response: Response) {
    // Native/CLI clients send no Origin. Browser clients must be same-origin.
    if (request.headers.origin && request.headers.origin !== `${request.protocol}://${request.get('host')}`) {
      response.status(403).json({ error: 'Cross-origin MCP requests are not allowed' }); return
    }
    response.setHeader('WWW-Authenticate', `Bearer resource_metadata="${getOAuthProtectedResourceMetadataUrl(agentResource())}", scope="project:capture"`)
    const grant = await this.agents.authenticate(request.headers.authorization)
    response.removeHeader('WWW-Authenticate')
    const server = new McpServer({ name: 'a-fire', version: '0.1.0' }, { instructions:
      'Use one stable UUID session_key per agent conversation. Captures append to its work-session entry until a four-hour capture gap. Use new_entry only on an explicit request; entry_id can explicitly continue a session entry from this connection. Never invent commentary. Preserve creative work without generating commentary. This connection can save links and selected media to its authorized Project. Room sharing requires an explicitly authorized Room and a user request to share a specific entry. Use list_project_entries to obtain the source_revision before sharing. Never publish automatically or add commentary. Room history contains only the owner’s shares from this Project. Saving never implies sharing. After sharing, ask before adding more to that entry; the Room copy will not change. Reuse the same operation_id when retrying. Never change source_version to bypass a suppressed capture. URLs are references, not archived websites. No monitoring schedule is created by connecting. Use prepare_media_capture only for a selected local media file; upload its bytes directly, then use get_capture_status if processing is pending.' })
    const result = (value: unknown) => ({ content: [{ type: 'text' as const, text: JSON.stringify(value) }] })
    server.registerTool('get_capture_project', { description: 'Read the Project and audience authorized for this connection.', annotations: { readOnlyHint: true } }, async () => result(await this.agents.project(grant)))
    if (grant.room_id) {
      server.registerTool('list_project_entries', { description: 'List your own saved Project material and its sharing status in the authorized Room. Defaults to unshared entries; metadata only, no feedback or other authors. Use the returned cursor to continue.', annotations: { readOnlyHint: true }, inputSchema: { before: z.number().int().positive().optional(), view: z.enum(['unshared', 'shared', 'all']).optional() } }, async input => result(await this.sharing.list(grant, input)))
      server.registerTool('list_room_shares', { description: 'Read the log of your own previous shares from this Project to the authorized Room. No other members, Chat or feedback.', annotations: { readOnlyHint: true }, inputSchema: { before: z.number().int().positive().optional() } }, async input => result(await this.sharing.list(grant, { ...input, view: 'shared' })))
      server.registerTool('share_entry_to_room', { description: 'On the user’s explicit request, publish an independent copy of their saved Project entry to the authorized Room. Includes their material only; no saved feedback or generated statement. Read its source_revision from list_project_entries first. Reuse all arguments on retry. Existing shares are not updated.', annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false }, inputSchema: { operation_id: z.string().uuid(), entry_id: z.number().int().positive(), source_revision: z.string().regex(/^[0-9a-f]{64}$/) } }, async input => result(await this.sharing.share(grant, input)))
    }
    server.registerTool('save_link', { description: 'Save a supplied HTTP(S) link as a private Project entry. No generated captions. No Room sharing.',
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
      inputSchema: { session_key: z.string().uuid(), new_entry: z.boolean().optional(), entry_id: z.number().int().positive().optional(), operation_id: z.string().uuid(), url: z.string().max(4096), source_version: z.string().min(1).max(200).optional(),
        trigger: z.enum(captureTriggers).optional(), acquisition: z.enum(captureAcquisitions).optional(), source: z.enum(captureSources).optional() },
    }, async input => result(await this.agents.saveLink(grant, input)))
    server.registerTool('prepare_media_capture', { description: 'Prepare a direct upload of one selected image, audio file or video. Requires local file access to send multipart bytes to the returned URL. Do not send base64 through MCP. One file per upload; successive captures append to the work-session entry. No captions or Room sharing.',
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
      inputSchema: { session_key: z.string().uuid(), new_entry: z.boolean().optional(), entry_id: z.number().int().positive().optional(), operation_id: z.string().uuid(), sha256: z.string().regex(/^[a-f0-9]{64}$/), filename: z.string().min(1).max(200), byte_size: z.number().int().positive(), content_type: z.string(),
        trigger: z.enum(captureTriggers).optional(), acquisition: z.enum(captureAcquisitions).optional(), source: z.enum(captureSources).optional() },
    }, async input => result(await this.media.prepare(grant, input)))
    server.registerTool('get_capture_status', { description: 'Check a capture and audio/video processing without reading other Project entries.', annotations: { readOnlyHint: true }, inputSchema: { operation_id: z.string().uuid() } }, async input => result(await this.media.status(grant, input.operation_id)))
    server.registerTool('report_capture_outcome', { description: 'Optionally report a declined, skipped, unavailable or failed capture when workflow reporting was authorized. No artwork, filenames, paths or commentary. Reuse the attempt UUID when retrying.',
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
      inputSchema: { attempt_id: z.string().uuid(), outcome: z.enum(['declined', 'skipped', 'no_material', 'source_unavailable', 'failed']), trigger: z.enum(captureTriggers), source: z.enum(captureSources), acquisition: z.enum(captureAcquisitions).optional(), artifact_count: z.number().int().nonnegative().optional(), duration_ms: z.number().int().nonnegative().optional() },
    }, async input => result(await this.agents.reportOutcome(grant, input)))
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true })
    response.once('close', () => { void server.close().catch(() => {}) })
    await server.connect(transport)
    await transport.handleRequest(request, response, request.body)
  }
}
