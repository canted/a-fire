import { Inject, Injectable, UnauthorizedException } from "@nestjs/common"
import { createHash, randomBytes } from "node:crypto"
import type { Prisma } from "@prisma/client"
import { PrismaService } from "../prisma/prisma.service"
import { assertDemoDeployment, demoEnabled, demoIsolated } from "./demo-config"

export const demoSecretHash = (secret: string) => createHash("sha256").update(secret).digest("hex")
export type DemoIdentity = { userId: number; demoSessionId?: string }
@Injectable()
export class DemoAccessService {
  @Inject(PrismaService) private readonly prisma!: PrismaService

  async validate(identity: DemoIdentity, db: Prisma.TransactionClient = this.prisma) {
    const user = await db.user.findUnique({ where: { id: identity.userId }, select: { demo_generation_id: true } })
    if (!user) throw new UnauthorizedException("Session unavailable")
    if (!user.demo_generation_id && !identity.demoSessionId && !demoIsolated()) return null
    if (!demoEnabled() || !user.demo_generation_id || !identity.demoSessionId) throw new UnauthorizedException("Open your demo link to sign in")
    const session = await db.demoSession.findUnique({ where: { id: identity.demoSessionId }, include: { grant: { include: { sandbox: true } }, generation: true } })
    const now = new Date()
    if (!session || session.user_id !== identity.userId || session.generation_id !== user.demo_generation_id || session.revoked_at || session.expires_at <= now || session.grant.revoked_at || session.grant.expires_at <= now || session.generation.status !== "ready" || session.generation.sandbox_id !== session.grant.sandbox_id || session.grant.sandbox.active_generation_id !== session.generation_id)
      throw new UnauthorizedException("This demo has expired or was reset. Open your link again.")
    return session
  }

  async createGrant(sandboxId: number, days = 14) {
    assertDemoDeployment()
    if (!Number.isInteger(days) || days < 1 || days > 30) throw new Error("Choose 1–30 days")
    const sandbox = await this.prisma.demoSandbox.findUniqueOrThrow({ where: { id: sandboxId } })
    if (!sandbox.active_generation_id) throw new Error("Demo is not ready")
    const secret = randomBytes(32).toString("base64url")
    const grant = await this.prisma.demoGrant.create({ data: { sandbox_id: sandboxId, secret_hash: demoSecretHash(secret), expires_at: new Date(Date.now() + days * 86400_000) } })
    return { grant, secret }
  }

  async exchange(secret: string) {
    assertDemoDeployment()
    if (!/^[a-zA-Z0-9_-]{43}$/.test(secret)) throw new UnauthorizedException("Demo link unavailable")
    return this.prisma.$transaction(async tx => {
      const hint = await tx.demoGrant.findUnique({ where: { secret_hash: demoSecretHash(secret) } })
      if (!hint) throw new UnauthorizedException("Demo link unavailable")
      await tx.$queryRaw`SELECT id FROM demo_sandboxes WHERE id = ${hint.sandbox_id} FOR SHARE`
      const grant = await tx.demoGrant.findUniqueOrThrow({ where: { id: hint.id }, include: { sandbox: true } })
      if (grant.revoked_at || grant.expires_at <= new Date() || !grant.sandbox.active_generation_id) throw new UnauthorizedException("Demo link expired or revoked")
      const generation = await tx.demoGeneration.findUniqueOrThrow({ where: { id: grant.sandbox.active_generation_id } })
      const manifest = generation.manifest as { alexId?: number; roomId?: number }
      if (generation.status !== "ready" || generation.sandbox_id !== grant.sandbox_id || !manifest.alexId || !manifest.roomId) throw new UnauthorizedException("Demo is not ready")
      const session = await tx.demoSession.create({ data: { user_id: manifest.alexId, grant_id: grant.id, generation_id: generation.id, expires_at: grant.expires_at } })
      return { session, redirect: `/app/rooms/${manifest.roomId}` }
    })
  }
}
