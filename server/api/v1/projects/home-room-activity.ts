import { Prisma } from "@prisma/client"
import { availableChatAttachmentSql, availableChatMessageSql } from "../../v2/rooms/chat-visibility"

/** Activity timestamps only, within the caller's authorized member Rooms. Visits and edits do not promote tiles. */
export async function homeRoomActivity(database: Pick<Prisma.TransactionClient, "$queryRaw">, roomIds: number[]) {
  if (!roomIds.length) return new Map<number, Date>()
  const rooms = Prisma.join(roomIds)
  const now = new Date()
  const visibleEntry = Prisma.sql`e.status='published' AND (e.creation_origin IS DISTINCT FROM 'chat_attachment' OR ${availableChatAttachmentSql(Prisma.sql`e.id`, Prisma.sql`e.room_id`, now)})`
  const rows = await database.$queryRaw<{ room_id: number; activity_at: Date }[]>(Prisma.sql`
    SELECT room_id, max(activity_at) AS activity_at FROM (
      SELECT e.room_id, e.published_at AS activity_at FROM entries e WHERE e.room_id IN (${rooms}) AND ${visibleEntry}
      UNION ALL
      SELECT e.room_id, f.published_at FROM replies f JOIN entries e ON e.id=f.entry_id
        WHERE e.room_id IN (${rooms}) AND f.status='published' AND ${visibleEntry}
      UNION ALL
      SELECT m.room_id, m.created_at FROM chat_messages m WHERE m.room_id IN (${rooms}) AND ${availableChatMessageSql(Prisma.sql`m`, now)}
      UNION ALL
      SELECT m.room_id, f.published_at FROM replies f JOIN chat_messages m ON m.id=f.chat_message_id
        WHERE m.room_id IN (${rooms}) AND f.status='published' AND ${availableChatMessageSql(Prisma.sql`m`, now)}
      UNION ALL
      SELECT r.room_id, greatest(r.created_at, r.started_at, r.closed_at) FROM rounds r
        WHERE r.room_id IN (${rooms}) AND r.status IN ('active','archived')
    ) activity GROUP BY room_id HAVING max(activity_at) IS NOT NULL`)
  return new Map(rows.map(row => [row.room_id, row.activity_at]))
}
