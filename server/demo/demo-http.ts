import { CanActivate, CallHandler, ExecutionContext, ForbiddenException, Inject, Injectable, NestInterceptor } from "@nestjs/common"
import { from, lastValueFrom } from "rxjs"
import type { Request } from "express"
import { AuthService } from "../api/v1/auth/auth.service"
import { ApplicationPolicy } from "../runtime/application-policy"
import { DemoScopeService } from "./demo-scope.service"
import { demoEnabled, demoIsolated, assertDemoDeployment } from "./demo-config"
import { demoMutationAllowed } from "./demo-policy"
import { MEDIA_AUTH_COOKIE_NAME } from "../api/v1/auth/media-auth-cookie"

export function requestDemoToken(req: Request) {
  if (req.headers.authorization?.startsWith("Bearer ")) return req.headers.authorization.slice(7).trim()
  const cookie = req.headers.cookie?.split(";").map(v => v.trim()).find(v => v.startsWith(`${MEDIA_AUTH_COOKIE_NAME}=`))
  return cookie ? decodeURIComponent(cookie.slice(MEDIA_AUTH_COOKIE_NAME.length + 1)) : ""
}
@Injectable()
export class DemoHttpGuard implements CanActivate {
  @Inject(AuthService) private readonly auth!: AuthService
  @Inject(ApplicationPolicy) private readonly policy!: ApplicationPolicy
  @Inject(DemoScopeService) private readonly scope!: DemoScopeService
  async canActivate(context: ExecutionContext) {
    if (!demoEnabled() || context.getType() !== "http") return true
    assertDemoDeployment()
    const req = context.switchToHttp().getRequest<Request>()
    if (req.path === "/api/v1/health" || (req.method === "POST" && ["/api/v1/demo/exchange", "/api/v1/auth/refresh"].includes(req.path))) return true
    const token = requestDemoToken(req)
    if (!token && !demoIsolated()) return true
    let identity
    try { identity = this.auth.verifyAccessToken(token) }
    catch (error) { if (!demoIsolated()) return true; throw error }
    if (!identity.restriction && !demoIsolated()) {
      await this.scope.assertRequest(identity, req)
      return true
    }
    if (!/^(GET|HEAD)$/.test(req.method) && !demoMutationAllowed(req.method, req.path)) throw new ForbiddenException("This action isn't available in the demo")
    await this.policy.validateSession(identity)
    if (!demoIsolated()) await this.scope.assertRequest(identity, req)
    return true
  }
}
@Injectable()
export class DemoHttpInterceptor implements NestInterceptor {
  @Inject(AuthService) private readonly auth!: AuthService
  @Inject(ApplicationPolicy) private readonly policy!: ApplicationPolicy
  intercept(context: ExecutionContext, next: CallHandler) {
    if (!demoEnabled() || context.getType() !== "http") return next.handle()
    const req = context.switchToHttp().getRequest<Request>()
    if (req.method === "POST" && ["/api/v1/demo/exchange", "/api/v1/auth/refresh"].includes(req.path)) return next.handle()
    const token = requestDemoToken(req)
    if (!token) return next.handle()
    let identity
    try { identity = this.auth.verifyAccessToken(token) }
    catch (error) { if (!demoIsolated()) return next.handle(); throw error }
    return from((async () => {
      return this.policy.withSession(identity, "request", () => lastValueFrom(next.handle()))
    })())
  }
}
