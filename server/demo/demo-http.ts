import { CanActivate, CallHandler, ExecutionContext, ForbiddenException, Inject, Injectable, NestInterceptor } from "@nestjs/common"
import { from, lastValueFrom } from "rxjs"
import type { Request } from "express"
import { AuthService } from "../api/v1/auth/auth.service"
import { DemoAccessService } from "./demo-access.service"
import { demoEnabled, assertDemoDeployment } from "./demo-config"
import { demoMutationAllowed } from "./demo-policy"
import { demoLock } from "./demo-locks"
import { MEDIA_AUTH_COOKIE_NAME } from "../api/v1/auth/media-auth-cookie"

export function requestDemoToken(req: Request) {
  if (req.headers.authorization?.startsWith("Bearer ")) return req.headers.authorization.slice(7).trim()
  const cookie = req.headers.cookie?.split(";").map(v => v.trim()).find(v => v.startsWith(`${MEDIA_AUTH_COOKIE_NAME}=`))
  return cookie ? decodeURIComponent(cookie.slice(MEDIA_AUTH_COOKIE_NAME.length + 1)) : ""
}
@Injectable()
export class DemoHttpGuard implements CanActivate {
  @Inject(AuthService) private readonly auth!: AuthService
  @Inject(DemoAccessService) private readonly access!: DemoAccessService
  async canActivate(context: ExecutionContext) {
    if (!demoEnabled() || context.getType() !== "http") return true
    assertDemoDeployment()
    const req = context.switchToHttp().getRequest<Request>()
    if (req.path === "/api/v1/health" || (req.method === "POST" && ["/api/v1/demo/exchange", "/api/v1/auth/refresh"].includes(req.path))) return true
    if (!/^(GET|HEAD)$/.test(req.method) && !demoMutationAllowed(req.method, req.path)) throw new ForbiddenException("This action isn't available in the demo")
    await this.access.validate(this.auth.verifyAccessToken(requestDemoToken(req)))
    return true
  }
}
@Injectable()
export class DemoHttpInterceptor implements NestInterceptor {
  @Inject(AuthService) private readonly auth!: AuthService
  @Inject(DemoAccessService) private readonly access!: DemoAccessService
  intercept(context: ExecutionContext, next: CallHandler) {
    if (!demoEnabled() || context.getType() !== "http") return next.handle()
    const req = context.switchToHttp().getRequest<Request>()
    if (req.method === "POST" && ["/api/v1/demo/exchange", "/api/v1/auth/refresh"].includes(req.path)) return next.handle()
    const token = requestDemoToken(req)
    if (!token) return next.handle()
    return from((async () => {
      const identity = this.auth.verifyAccessToken(token)
      const session = await this.access.validate(identity)
      if (!session) throw new ForbiddenException("Demo session required")
      return demoLock(session.grant.sandbox_id, "request", async () => {
        await this.access.validate(identity)
        return lastValueFrom(next.handle())
      })
    })())
  }
}
