import type { TiptapDoc } from '../../../../frontend/src/lib/tiptap'
import { BadRequestException, Inject, Injectable, UnauthorizedException } from '@nestjs/common'
import { createHash, randomBytes } from 'node:crypto'
import type { Prisma, AgentConnection } from '@prisma/client'
import { PrismaService } from '../../../prisma/prisma.service'
import { UploadsService } from '../uploads/uploads.service'
import { AgentConnectionsService, validateCaptureWorkflow, type LinkCapture } from './agent-connections.service'
import { agentResource } from './agent-oauth.service'
import { IMAGE_ACCEPT, IMAGE_UPLOAD_MAX_BYTES } from '../../../../types/image-policy'
import { SUPPORTED_AUDIO_CONTENT_TYPES } from '../../../uploads/audio/audio-formats'
import { SUPPORTED_VIDEO_CONTENT_TYPES } from '../../../uploads/video/video-formats'
import { chatAttachmentNode } from '../../../../frontend/src/lib/chatAttachmentNode'

export type MediaCapture = Omit<LinkCapture, 'url' | 'source_version'> & { sha256: string; byte_size: number; content_type: string; filename: string }
export const MEDIA_MAX_BYTES = 100 * 1024 * 1024
const digest = (value: string | Buffer) => createHash('sha256').update(value).digest('hex')
export function validateMediaCapture(input: MediaCapture) {
  validateCaptureWorkflow(input)
  const allowed = new Set([...IMAGE_ACCEPT.split(','), ...SUPPORTED_AUDIO_CONTENT_TYPES, ...SUPPORTED_VIDEO_CONTENT_TYPES])
  if (!/^[a-f0-9]{64}$/.test(input.sha256) || !Number.isSafeInteger(input.byte_size) || input.byte_size <= 0 || input.byte_size > MEDIA_MAX_BYTES ||
      !allowed.has(input.content_type) || (input.content_type.startsWith('image/') && input.byte_size > IMAGE_UPLOAD_MAX_BYTES) ||
      typeof input.filename !== 'string' || !input.filename.trim() || input.filename.length > 200 || /[\\/\x00-\x1f]/.test(input.filename)) throw new BadRequestException('Provide an image (up to 20 MB), audio or video (up to 100 MB), with its filename, size and SHA-256 digest')
  return input
}
@Injectable()
export class AgentMediaService {
  @Inject(PrismaService) private readonly prisma!: PrismaService
  @Inject(AgentConnectionsService) private readonly agents!: AgentConnectionsService
  @Inject(UploadsService) private readonly uploads!: UploadsService
  async prepare(grant: AgentConnection, input: MediaCapture) {
    validateMediaCapture(input)
    await this.prisma.agentMediaTicket.deleteMany({ where: { expires_at: { lt: new Date() } } })
    const token = `afire_upload_${randomBytes(32).toString('base64url')}`
    const expires = new Date(Date.now() + 20 * 60 * 1000)
    // Retain only allowlisted metadata. No local paths or generated descriptions.
    const manifest: MediaCapture = { operation_id: input.operation_id, ...(input.session_key ? { session_key: input.session_key } : {}), ...(input.new_entry !== undefined ? { new_entry: input.new_entry } : {}), ...(input.entry_id ? { entry_id: input.entry_id } : {}), sha256: input.sha256, byte_size: input.byte_size, content_type: input.content_type, filename: input.filename,
      ...(input.trigger ? { trigger: input.trigger } : {}), ...(input.source ? { source: input.source } : {}), ...(input.acquisition ? { acquisition: input.acquisition } : {}) }
    await this.prisma.agentMediaTicket.create({ data: { hash: digest(token), connection_id: grant.id, manifest, expires_at: expires } })
    return { upload_url: new URL('/api/agent-media', agentResource()).href, upload_token: token, expires_at: expires.toISOString(), method: 'POST', form_field: 'file',
      instructions: 'Send the selected file as multipart field file with Authorization: Bearer <upload_token>. Do not put the token in a URL, log or committed file. The upload saves one Project entry; repeat with the same bytes if the response is lost. No Room sharing.' }
  }
  async authorize(header?: string) {
    if (!header?.startsWith('Bearer afire_upload_') || header.length > 200) throw new UnauthorizedException('Upload ticket required')
    const ticket = await this.prisma.agentMediaTicket.findUnique({ where: { hash: digest(header.slice(7)) } })
    if (!ticket || ticket.expires_at <= new Date()) throw new UnauthorizedException('Upload ticket expired; ask the agent to prepare it again')
    const grant = await this.prisma.agentConnection.findUnique({ where: { id: ticket.connection_id } })
    if (!grant || grant.revoked_at || grant.expires_at <= new Date()) throw new UnauthorizedException('Connection expired or disconnected')
    await this.agents.project(grant)
    return { grant, input: ticket.manifest as unknown as MediaCapture }
  }
  async status(grant: AgentConnection, operationId: string) {
    validateCaptureWorkflow({ operation_id: operationId })
    await this.agents.project(grant)
    const operation = await this.prisma.agentCaptureOperation.findUnique({ where: { user_id_operation_id: { user_id: grant.user_id, operation_id: operationId } } })
    const receipt = operation && await this.prisma.agentCaptureReceipt.findUnique({ where: { id: operation.receipt_id } })
    if (!receipt || receipt.project_id !== grant.project_id) return { outcome: 'not_found' }
    const entry = receipt.entry_id && await this.prisma.entry.findUnique({ where: { id: receipt.entry_id } })
    if (!entry) return { outcome: receipt.entry_id ? 'suppressed_deleted' : 'pending_upload' }
    if (entry.status === 'deleted') return { outcome: 'suppressed_deleted' }
    if (entry.project_id !== grant.project_id) return { outcome: 'suppressed_moved' }
    const where = { source_type: 'Post', source_id: entry.id }
    const [audio, video] = await Promise.all([
      this.prisma.audioAsset.findMany({ where, select: { processing_status: true } }),
      this.prisma.videoAsset.findMany({ where, select: { processing_status: true } }),
    ])
    return { outcome: entry.status === 'published' && (receipt.applied_at || !receipt.session_id) ? 'saved' : 'pending_upload', entry_id: entry.id, path: `/app/projects/${grant.project_id}/entries/${entry.id}`, media: [...audio.map(item => ({ kind: 'audio', status: item.processing_status })), ...video.map(item => ({ kind: 'video', status: item.processing_status }))] }
  }
  async save(authorization: Awaited<ReturnType<AgentMediaService['authorize']>>, file: Express.Multer.File) {
    const { grant, input } = authorization
    if (!file || file.buffer.length !== input.byte_size || digest(file.buffer) !== input.sha256) throw new BadRequestException('The file does not match the prepared capture')
    // The ticket controls the destination and manifest; multipart fields cannot override it.
    const uploadFile = { ...file, originalname: input.filename, mimetype: input.content_type, size: file.buffer.length }
    return this.agents.saveArtifact(grant, input, digest(`media:${input.sha256}`), async (entryId, receiptId) => {
      const receipt = await this.prisma.agentCaptureReceipt.findUniqueOrThrow({ where: { id: receiptId } })
      if (receipt.prepared_content) return receipt.prepared_content as unknown as TiptapDoc
      // Bind each attachment to its own receipt. Other captures may already be
      // attached to this session entry; they must never be reused as this file.
      const prepared = await this.prisma.$transaction(async tx => {
        const payload = await this.uploads.createUpload(grant.user_id, uploadFile, { entry_id: entryId }, {}, tx)
        let node
        if ('audio_asset' in payload && payload.audio_asset) {
          const audio = payload.audio_asset
          node = chatAttachmentNode({ success: 1, audioAsset: { id: audio.id, title: audio.title, status: audio.processing_status, metadataUrl: '', playbackUrl: '', downloadUrl: '' } }, 'audio')
        } else if ('video_asset' in payload && payload.video_asset) {
          const video = payload.video_asset
          node = chatAttachmentNode({ success: 1, videoAsset: { id: video.id, title: video.title, status: video.processing_status, metadataUrl: '', playbackUrl: '', downloadUrl: '', width: video.width, height: video.height, durationMs: video.duration_ms } }, 'video')
        } else {
          node = chatAttachmentNode({ success: 1, file: { url: `/api/v1/uploads/${payload.id}` } }, 'image')
        }
        const document: TiptapDoc = { type: 'doc', content: [node] }
        await tx.agentCaptureReceipt.update({ where: { id: receiptId }, data: { prepared_content: document as unknown as Prisma.InputJsonValue } })
        return { document, blobId: payload.id, contentType: payload.content_type }
      }, { timeout: 30000 })
      await this.uploads.enqueuePostImageVariants({ id: prepared.blobId, content_type: prepared.contentType }, { entry_id: entryId })
      return prepared.document
    })
  }
}
