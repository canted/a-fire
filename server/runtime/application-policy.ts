import { Global, Inject, Injectable, Module, Optional, UnauthorizedException } from "@nestjs/common"
import type { OneTimeToken, Prisma, PrismaClient } from "@prisma/client"

/** Optional session restrictions. Ordinary permissions remain in their canonical services. */
export type SessionIdentity = { userId: number; sessionId: string | null; exp: number | null; restriction?: { kind: string; id: string } }
export type ScopedSession = { id: string; expires_at: Date }
export type SessionAdmission = { scopeId: number; sessionId: string; pollIntervalMs: number }
export type AdmissionKind = "request" | "socket" | "delivery"
export const APPLICATION_POLICY_EXTENSION = Symbol("APPLICATION_POLICY_EXTENSION")
export interface ApplicationPolicyExtension {
  assertStandardAuthentication(): void
  assertAccountSession(user: { demo_generation_id?: number | null }, session?: ScopedSession): void
  tokenSigningSecret?(claims: Record<string, unknown>): string | undefined
  tokenClaims(session?: ScopedSession): Record<string, unknown>
  readIdentity(claims: Record<string, unknown>, identity: SessionIdentity): SessionIdentity
  requiresValidation(identity: SessionIdentity): boolean
  validateSession(identity: SessionIdentity, db?: Prisma.TransactionClient): Promise<SessionAdmission | null>
  refreshSession(record: OneTimeToken, db: Prisma.TransactionClient): Promise<ScopedSession | null>
  refreshTokenFields(session?: ScopedSession): Partial<Prisma.OneTimeTokenUncheckedCreateInput>
  withSession<T>(identity: SessionIdentity, kind: AdmissionKind, work: () => Promise<T>): Promise<T>
  assertUpload(prisma: PrismaClient, userId: number, bytes: number): Promise<void>
  allowsResource?(identity: SessionIdentity, kind: string, id: number): Promise<boolean>
  allowsExternalDelivery?(userId: number): Promise<boolean>
  recordActivity(identity?: SessionIdentity): boolean
}

/** Core hook only: removing an extension must not upgrade its sessions to ordinary access. */
@Injectable()
export class ApplicationPolicy {
  @Optional() @Inject(APPLICATION_POLICY_EXTENSION)
  private readonly extension?: ApplicationPolicyExtension

  assertStandardAuthentication() { this.extension?.assertStandardAuthentication() }
  assertAccountSession(user: { demo_generation_id?: number | null }, session?: ScopedSession) {
    if (this.extension) return this.extension.assertAccountSession(user, session)
    // Retained schema marker: do not erase this rejection before retiring the accounts.
    if (user.demo_generation_id || session) throw new UnauthorizedException("Session unavailable")
  }
  tokenSigningSecret(claims: Record<string, unknown>) { return this.extension?.tokenSigningSecret?.(claims) }
  tokenClaims(session?: ScopedSession): Record<string, unknown> {
    if (this.extension) return this.extension.tokenClaims(session)
    if (session) throw new UnauthorizedException("Session unavailable")
    return {}
  }
  readIdentity(claims: Record<string, unknown>, identity: SessionIdentity): SessionIdentity {
    if (this.extension) return this.extension.readIdentity(claims, identity)
    // `demo` is the legacy restricted-session claim. Never silently drop it.
    if (claims.demo !== undefined || claims.restriction !== undefined) throw new UnauthorizedException("Session unavailable")
    return identity
  }
  requiresValidation(identity: SessionIdentity) { return this.extension?.requiresValidation(identity) ?? Boolean(identity.restriction) }
  validateSession(identity: SessionIdentity, db?: Prisma.TransactionClient): Promise<SessionAdmission | null> {
    if (this.extension) return this.extension.validateSession(identity, db)
    if (identity.restriction) return Promise.reject(new UnauthorizedException("Session unavailable"))
    return Promise.resolve(null)
  }
  async refreshSession(record: OneTimeToken, db: Prisma.TransactionClient): Promise<ScopedSession | null> {
    if (this.extension) return this.extension.refreshSession(record, db)
    if (record.demo_session_id) throw new UnauthorizedException("Session unavailable")
    return null
  }
  refreshTokenFields(session?: ScopedSession): Partial<Prisma.OneTimeTokenUncheckedCreateInput> {
    if (this.extension) return this.extension.refreshTokenFields(session)
    if (session) throw new UnauthorizedException("Session unavailable")
    return {}
  }
  async withSession<T>(identity: SessionIdentity, kind: AdmissionKind, work: () => Promise<T>): Promise<T> {
    if (this.extension) return this.extension.withSession(identity, kind, work)
    await this.validateSession(identity)
    return work()
  }
  async assertUpload(prisma: PrismaClient, userId: number, bytes: number) { await this.extension?.assertUpload(prisma, userId, bytes) }
  allowsResource(identity: SessionIdentity, kind: string, id: number) { return this.extension?.allowsResource?.(identity, kind, id) ?? Promise.resolve(!identity.restriction) }
  allowsExternalDelivery(userId: number) { return this.extension?.allowsExternalDelivery?.(userId) ?? Promise.resolve(true) }
  recordActivity(identity?: SessionIdentity) { return this.extension?.recordActivity(identity) ?? true }
}

@Global()
@Module({ providers: [ApplicationPolicy], exports: [ApplicationPolicy] })
export class ApplicationPolicyModule {}
