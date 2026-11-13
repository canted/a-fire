import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, UnauthorizedException } from '@nestjs/common'
import { Prisma, type AgentConnection } from '@prisma/client'
import { PrismaService } from '../../../prisma/prisma.service'
import { RoomAccessService } from '../rooms/room-access.service'
import { canViewProject } from '../projects/project-access'
import { ProjectEntriesService } from '../projects/project-entries.service'
import { EntriesService } from '../entries/entries.service'
import { capturePosthogEvent } from '../../../runtime/posthog'

/** Bounded metadata reads and explicit publication; never reads Chat or other authors. */
@Injectable()
export class AgentSharingService {
  @Inject(PrismaService) private readonly prisma!: PrismaService
  @Inject(RoomAccessService) private readonly rooms!: RoomAccessService
  @Inject(ProjectEntriesService) private readonly projects!: ProjectEntriesService
  @Inject(EntriesService) private readonly entries!: EntriesService

  private async authorized<T>(grant: AgentConnection, action: (tx: Prisma.TransactionClient, roomId: number) => Promise<T>): Promise<T> {
    return this.prisma.$transaction(async tx => {
      const [current] = await tx.$queryRaw<AgentConnection[]>`SELECT * FROM agent_connections WHERE id = ${grant.id} FOR SHARE`
      if (!current || current.revoked_at || current.expires_at <= new Date()) throw new UnauthorizedException('Agent connection expired or revoked')
      if (!current.room_id || current.user_id !== grant.user_id || current.project_id !== grant.project_id) throw new ForbiddenException('Connect again and authorize a Room to use sharing tools')
      if (!await canViewProject(tx, current.project_id, current.user_id)) throw new ForbiddenException('Project access is required')
      await this.rooms.requireMember(current.room_id, current.user_id)
      return action(tx, current.room_id)
    }, { timeout: 60_000 })
  }

  async list(grant: AgentConnection, input: { before?: number; view?: 'unshared' | 'shared' | 'all' } = {}) {
    if (input.before !== undefined && (!Number.isSafeInteger(input.before) || input.before <= 0)) throw new BadRequestException('Invalid cursor')
    if (input.view && !['unshared', 'shared', 'all'].includes(input.view)) throw new BadRequestException('Invalid view')
    return this.authorized(grant, async (tx, roomId) => {
      const shared = Prisma.sql`EXISTS (SELECT 1 FROM entries copy WHERE copy.source_entry_id = source.id AND copy.room_id = ${roomId} AND copy.user_id = ${grant.user_id} AND copy.status = 'published')`
      const suppressed = Prisma.sql`EXISTS (SELECT 1 FROM entries copy WHERE copy.source_entry_id = source.id AND copy.room_id = ${roomId} AND copy.user_id = ${grant.user_id} AND copy.automated_sharing = true AND copy.status = 'deleted')`
      const ids = await tx.$queryRaw<{ id: number }[]>(Prisma.sql`SELECT source.id FROM entries source
        WHERE source.project_id = ${grant.project_id} AND source.user_id = ${grant.user_id}
        AND source.room_id IS NULL AND source.creation_origin = 'project_material' AND source.status = 'published'
        ${input.before ? Prisma.sql`AND source.id < ${input.before}` : Prisma.empty}
        ${input.view === 'shared' ? Prisma.sql`AND ${shared}` : input.view !== 'all' ? Prisma.sql`AND NOT ${shared} AND NOT ${suppressed}` : Prisma.empty}
        ORDER BY source.id DESC LIMIT 21`)
      const rows = await tx.entry.findMany({ where: { id: { in: ids.slice(0, 20).map(row => row.id) } }, orderBy: { id: 'desc' } })
      const result = []
      for (const row of rows) {
        const copies = await tx.entry.findMany({ where: { source_entry_id: row.id, user_id: grant.user_id, room_id: roomId, status: 'published' }, select: { id: true, published_at: true, automated_sharing: true }, orderBy: { id: 'desc' }, take: 20 })
        const removed = await tx.entry.count({ where: { source_entry_id: row.id, user_id: grant.user_id, room_id: roomId, automated_sharing: true, status: 'deleted' } })
        const manifest = await this.projects.shareSelection(grant.project_id, row.id, grant.user_id, roomId)
        result.push({ entry_id: row.id, title: row.project_intent, created_at: row.created_at, updated_at: row.updated_at,
          path: `/app/projects/${grant.project_id}/entries/${row.id}`, source_revision: manifest.revision,
          shared: copies.length > 0, sharing_suppressed: removed > 0, shares: copies.map(copy => ({ ...copy, path: `/app/entries/${copy.id}` })) })
      }
      return { room_id: roomId, entries: result, next_cursor: ids.length > 20 ? rows.at(-1)!.id : null }
    })
  }

  async share(grant: AgentConnection, input: { operation_id: string; entry_id: number; source_revision: string }) {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(input.operation_id) || !Number.isSafeInteger(input.entry_id) || input.entry_id <= 0 || !/^[0-9a-f]{64}$/.test(input.source_revision)) throw new BadRequestException('Choose an entry and revision from the sharing log, and a UUID operation_id')
    return this.authorized(grant, async (tx, roomId) => {
      // Serialize agent publication of this source across connections and retry IDs.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`agent-share:${grant.user_id}:${roomId}:${input.entry_id}`}, 0))`
      const source = await tx.entry.findFirst({ where: { id: input.entry_id, project_id: grant.project_id, user_id: grant.user_id, room_id: null, creation_origin: 'project_material', status: 'published' } })
      if (!source) throw new ForbiddenException('Choose your own saved material in the authorized Project')
      const key = `agent_share_${input.operation_id}`
      const retry = await tx.entry.findUnique({ where: { user_id_share_request_key: { user_id: grant.user_id, share_request_key: key } } })
      if (retry && (retry.source_entry_id !== source.id || retry.room_id !== roomId)) throw new ConflictException('This operation ID belongs to another share')
      if (!retry) {
        const previous = await tx.entry.findFirst({ where: { source_entry_id: source.id, user_id: grant.user_id, room_id: roomId, status: 'published' }, orderBy: { id: 'desc' } })
        if (previous) return { outcome: 'already_shared', entry_id: previous.id, path: `/app/entries/${previous.id}` }
        // Removed automated copies remain a suppression record, even with a new retry ID.
        if (await tx.entry.findFirst({ where: { source_entry_id: source.id, user_id: grant.user_id, room_id: roomId, automated_sharing: true, status: 'deleted' } })) throw new ConflictException('This automated share was removed. Share again manually in A Fire if intended.')
      }
      const prepared = await this.projects.shareDraft(grant.project_id, source.id, grant.user_id, { room_id: roomId, request_key: key, source_revision: input.source_revision })
      // Set provenance before canonical publication and its notifications become visible.
      await this.prisma.entry.update({ where: { id: prepared.entry_id }, data: { automated_sharing: true } })
      await this.entries.publish(prepared.entry_id, grant.user_id, { requireUneditedShare: true })
      if (grant.reporting_consent) capturePosthogEvent({ distinctId: grant.user_id, event: 'agent_entry_shared', properties: {
        project_id: grant.project_id, room_id: roomId, source_entry_id: source.id, entry_id: prepared.entry_id,
        $insert_id: `agent-share:${prepared.entry_id}`, reported_by: 'agent',
      } })
      return { outcome: 'shared', entry_id: prepared.entry_id, path: `/app/entries/${prepared.entry_id}` }
    })
  }
}
