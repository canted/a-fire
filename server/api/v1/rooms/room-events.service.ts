import { Inject, Injectable } from "@nestjs/common"
import { Prisma } from "@prisma/client"
import { PrismaService } from "../../../prisma/prisma.service"
import { RoomAccessService } from "./room-access.service"
import { hasLimitedRoomHistory } from "./room-door-policy"
import { parseRoomFeedCursor } from "../rounds/room-feed-cursor"
import type { RoomEventPage, RoomHistoryEvent } from "../../../../types/room-events"

type EventRow = { id: number; kind: RoomHistoryEvent["kind"]; date: string; details: object }
const PAGE_SIZE = 5

@Injectable()
export class RoomEventsService {
  @Inject(PrismaService) private readonly prisma!: PrismaService
  @Inject(RoomAccessService) private readonly access!: RoomAccessService

  /** Every page reauthorizes under the same locks as revocation and Room policy.
   * A cursor is a position, never an access grant. No content activity is read.
   */
  async list(roomId: number, userId: number, encodedCursor?: string): Promise<RoomEventPage> {
    const cursor = parseRoomFeedCursor(encodedCursor, roomId, [0])
    return this.prisma.$transaction(async tx => {
      const access = await this.access.requireAccessInTransaction(tx, roomId, userId)
      if (hasLimitedRoomHistory(access)) return { events: [], nextCursor: null }
      const roundStatuses = access.kind === "member" ? ["active", "archived", "cancelled"] : ["active", "archived"]
      const rows = await tx.$queryRaw<EventRow[]>(Prisma.sql`
        SELECT e.id, e.kind, e.details,
          to_char(e.occurred_at, 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS date
        FROM room_events e
        WHERE e.room_id = ${roomId}
          ${cursor ? Prisma.sql`AND (e.occurred_at, e.id) < (${cursor.at}::timestamp, ${cursor.id}::integer)` : Prisma.empty}
          AND (e.round_id IS NULL OR EXISTS (
            SELECT 1 FROM rounds r WHERE r.id = e.round_id AND r.room_id = ${roomId}
              AND r.status IN (${Prisma.join(roundStatuses)})
          ))
          AND (e.side_room_id IS NULL OR EXISTS (
            SELECT 1 FROM rooms child WHERE child.id = e.side_room_id
              AND child.parent_id = ${roomId} AND child.deleted_at IS NULL
          ))
        ORDER BY e.occurred_at DESC, e.id DESC LIMIT ${PAGE_SIZE + 1}
      `)
      const page = rows.slice(0, PAGE_SIZE), last = page.at(-1)
      return {
        events: page.map(row => ({ ...row.details, kind: row.kind, id: String(row.id), date: row.date }) as RoomHistoryEvent),
        nextCursor: rows.length > PAGE_SIZE && last
          ? Buffer.from(JSON.stringify({ room: roomId, at: last.date, kind: 0, id: last.id })).toString("base64url") : null,
      }
    })
  }
}
