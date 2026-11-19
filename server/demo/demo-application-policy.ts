import { ForbiddenException, Inject, Injectable, UnauthorizedException } from "@nestjs/common"
import type { OneTimeToken, Prisma, PrismaClient } from "@prisma/client"
import type { AdmissionKind, ApplicationPolicyExtension, ScopedSession, SessionIdentity } from "../runtime/application-policy"
import { DemoAccessService } from "./demo-access.service"
import { withRuntimeContext } from "../runtime/runtime-policy"
import { DemoScopeService } from "./demo-scope.service"
import { PrismaService } from "../prisma/prisma.service"
import { demoEnabled, demoIsolated } from "./demo-config"
import { demoLock } from "./demo-locks"
import { assertDemoUploadQuota } from "./demo-upload-quota"

/** All isolated-demo session decisions live here. Production coexistence is a later change. */
@Injectable()
export class DemoApplicationPolicy implements ApplicationPolicyExtension {
  @Inject(DemoAccessService) private readonly access!: DemoAccessService
  @Inject(DemoScopeService) private readonly scope!: DemoScopeService
  @Inject(PrismaService) private readonly prisma!: PrismaService
  allowsResource(identity: SessionIdentity, kind: string, id: number) { return demoEnabled() ? this.scope.allows(identity, kind, id) : Promise.resolve(!identity.restriction) }
  async allowsExternalDelivery(userId: number) {
    if (demoIsolated()) return false
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { demo_generation_id: true } })
    return Boolean(user && !user.demo_generation_id)
  }
  tokenSigningSecret(claims: Record<string, unknown>) {
    if (claims.demo === undefined || demoIsolated()) return undefined
    const secret = process.env.DEMO_SIGNING_SECRET
    if (!demoEnabled() || !secret || secret.length < 32) throw new UnauthorizedException("Demo signing unavailable")
    return secret
  }
  assertStandardAuthentication() {
    if (demoIsolated()) throw new ForbiddenException("Use your demo link to sign in")
  }
  assertAccountSession(user: { demo_generation_id?: number | null }, session?: ScopedSession) {
    if (demoEnabled() && (user.demo_generation_id || session || demoIsolated())) {
      if (!user.demo_generation_id || !session) throw new UnauthorizedException("Demo session required")
    } else if (user.demo_generation_id || session) throw new UnauthorizedException("Demo session unavailable")
  }
  tokenClaims(session?: ScopedSession) {
    if (demoIsolated() && !session) throw new ForbiddenException("Demo session required")
    if (session && !demoEnabled()) throw new UnauthorizedException("Demo session unavailable")
    return session ? { demo: session.id } : {}
  }
  readIdentity(claims: Record<string, unknown>, identity: SessionIdentity): SessionIdentity {
    if (claims.restriction !== undefined) throw new UnauthorizedException("Session unavailable")
    if (claims.demo !== undefined) {
      if (!demoEnabled() || typeof claims.demo !== "string") throw new UnauthorizedException("Demo session unavailable")
      return { ...identity, restriction: { kind: "demo", id: claims.demo } }
    }
    return identity
  }
  requiresValidation(identity: SessionIdentity) { return demoEnabled() || Boolean(identity.restriction) }
  private demoIdentity(identity: SessionIdentity) {
    if (identity.restriction && identity.restriction.kind !== "demo") throw new UnauthorizedException("Session unavailable")
    return { userId: identity.userId, demoSessionId: identity.restriction?.id }
  }
  async validateSession(identity: SessionIdentity, db?: Prisma.TransactionClient) {
    const session = await this.access.validate(this.demoIdentity(identity), db)
    return session ? { scopeId: session.grant.sandbox_id, sessionId: session.id, pollIntervalMs: 1000 } : null
  }
  async refreshSession(record: OneTimeToken, db: Prisma.TransactionClient) {
    if (record.demo_session_id) {
      if (!demoEnabled()) throw new UnauthorizedException("Demo session unavailable")
      const session = await db.demoSession.findUniqueOrThrow({ where: { id: record.demo_session_id }, include: { grant: true } })
      await db.$queryRaw`SELECT id FROM demo_sandboxes WHERE id = ${session.grant.sandbox_id} FOR SHARE`
    }
    return this.access.validate({ userId: record.user_id!, demoSessionId: record.demo_session_id ?? undefined }, db)
  }
  refreshTokenFields(session?: ScopedSession) { return { demo_session_id: session?.id } }
  async withSession<T>(identity: SessionIdentity, kind: AdmissionKind, work: () => Promise<T>): Promise<T> {
    if (!this.requiresValidation(identity)) return work()
    const admission = await this.validateSession(identity)
    if (!admission) return work()
    return await demoLock(admission.scopeId, kind, async () => {
      await this.validateSession(identity)
      return withRuntimeContext({ allowExternalDelivery: false, allowTelemetry: false }, work)
    }) as T
  }
  assertUpload(prisma: PrismaClient, userId: number, bytes: number) { return assertDemoUploadQuota(prisma, userId, bytes) }
  recordActivity(identity?: SessionIdentity) { return !demoIsolated() && !identity?.restriction }
}
