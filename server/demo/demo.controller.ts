import { demoEnabled } from "./demo-config"
import { Body, Controller, Inject, Post, Req, Res, HttpException, HttpStatus, NotFoundException } from "@nestjs/common"
import type { Request, Response } from "express"
import { DemoAccessService } from "./demo-access.service"
import { AuthService } from "../api/v1/auth/auth.service"
import { setMediaAuthCookie } from "../api/v1/auth/media-auth-cookie"
@Controller("api/v1/demo")
export class DemoController {
  @Inject(DemoAccessService) private readonly access!: DemoAccessService
  @Inject(AuthService) private readonly auth!: AuthService
  private attempts = new Map<string, { count: number; until: number }>()
  @Post("exchange")
  async exchange(@Body() body: { secret?: unknown }, @Req() request: Request, @Res({ passthrough: true }) response: Response) {
    if (!demoEnabled()) throw new NotFoundException()
    const now = Date.now(), key = request.ip ?? "unknown"
    for (const [ip, entry] of this.attempts) if (entry.until <= now) this.attempts.delete(ip)
    const entry = this.attempts.get(key) ?? { count: 0, until: now + 60_000 }
    if (++entry.count > 20 || this.attempts.size > 10_000) throw new HttpException("Try again in a minute", HttpStatus.TOO_MANY_REQUESTS)
    this.attempts.set(key, entry)
    const { session, redirect } = await this.access.exchange(typeof body?.secret === "string" ? body.secret : "")
    const accessToken = this.auth.issueAccessToken(session.user_id, session)
    const refreshToken = await this.auth.issueRefreshToken(session.user_id, undefined, session)
    setMediaAuthCookie(response, accessToken)
    response.setHeader("Cache-Control", "no-store")
    return { accessToken, refreshToken, redirect }
  }
}
