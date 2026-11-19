import { ForbiddenException } from "@nestjs/common"
import type { PrismaClient } from "@prisma/client"
import { demoEnabled, demoIsolated } from "./demo-config"
/** Bounded demo storage admission; ordinary uploads retain their existing limits. */
export async function assertDemoUploadQuota(prisma: PrismaClient, userId: number, incomingBytes: number) {
  if (!demoEnabled()) return
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { demo_generation_id: true } })
  if (!user?.demo_generation_id && !demoIsolated()) return
  if (!user?.demo_generation_id) throw new ForbiddenException("Demo account required")
  const [usage] = await prisma.$queryRaw<Array<{ bytes: bigint; count: bigint }>>`
    WITH owners AS (SELECT id FROM users WHERE demo_generation_id = ${user.demo_generation_id}),
    owned_blobs AS (
      SELECT blob_id FROM audio_assets WHERE owner_id IN (SELECT id FROM owners)
      UNION SELECT blob_id FROM video_assets WHERE owner_id IN (SELECT id FROM owners)
      UNION SELECT a.blob_id FROM active_storage_attachments a WHERE
        (a.record_type = 'User' AND a.record_id IN (SELECT id FROM owners)) OR
        (a.record_type = 'Post' AND a.record_id IN (SELECT id FROM entries WHERE user_id IN (SELECT id FROM owners))) OR
        (a.record_type = 'Reply' AND a.record_id IN (SELECT id FROM replies WHERE user_id IN (SELECT id FROM owners))) OR
        (a.record_type = 'ChatMessage' AND a.record_id IN (SELECT id FROM chat_messages WHERE author_id IN (SELECT id FROM owners))) OR
        (a.record_type = 'Project' AND a.record_id IN (SELECT id FROM projects WHERE owner_id IN (SELECT id FROM owners))) OR
        (a.record_type = 'Circle' AND a.record_id IN (SELECT id FROM rooms WHERE owner_id IN (SELECT id FROM owners)))
    )
    SELECT COALESCE(SUM(byte_size), 0)::bigint AS bytes, COUNT(*)::bigint AS count
    FROM active_storage_blobs WHERE id IN (SELECT blob_id FROM owned_blobs)`
  if (incomingBytes > 50 * 1024 * 1024 || Number(usage.bytes) + incomingBytes > 256 * 1024 * 1024 || Number(usage.count) >= 100)
    throw new ForbiddenException("This demo has reached its upload allowance. Ask for a reset.")
}
