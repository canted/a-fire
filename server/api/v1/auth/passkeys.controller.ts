import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  Post,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import type { Request, Response } from "express";
import type {
  AuthenticationResponseJSON,
  RegistrationResponseJSON,
} from "@simplewebauthn/server";
import { AuthGuard, type AuthenticatedRequest } from "./auth.guard";
import { AuthService } from "./auth.service";
import { PasskeyRateLimit, PasskeysService } from "./passkeys.service";
import { setMediaAuthCookie } from "./media-auth-cookie";

@Controller("api/v1/auth/passkeys")
export class PasskeysController {
  @Inject(PasskeysService) private readonly passkeys!: PasskeysService;
  @Inject(AuthService) private readonly auth!: AuthService;
  @Inject(PasskeyRateLimit) private readonly limit!: PasskeyRateLimit;

  @Get()
  @UseGuards(AuthGuard)
  list(@Req() req: AuthenticatedRequest) {
    return this.passkeys.list(req.user.id);
  }

  @Post("dismiss-prompt")
  @HttpCode(204)
  @UseGuards(AuthGuard)
  dismiss(): void {
    // Compatibility for older clients dismissing the retired enrollment prompt.
  }

  @Post("registration/options")
  @UseGuards(AuthGuard)
  registrationOptions(@Req() req: AuthenticatedRequest) {
    this.limit.check(`user:${req.user.id}`);
    return this.passkeys.registrationOptions(req.user.id);
  }
  @Post("registration/verify")
  @HttpCode(204)
  @UseGuards(AuthGuard)
  register(
    @Req() req: AuthenticatedRequest,
    @Body()
    body: {
      challengeId: string;
      response: RegistrationResponseJSON;
      name: string;
    },
  ) {
    this.limit.check(`user:${req.user.id}`);
    return this.passkeys.register(
      req.user.id,
      body?.challengeId,
      body?.response,
      body?.name,
    );
  }
  @Delete(":id")
  @HttpCode(204)
  @UseGuards(AuthGuard)
  remove(@Req() req: AuthenticatedRequest, @Param("id") id: string) {
    return this.passkeys.remove(req.user.id, id);
  }

  @Post("authentication/options")
  authenticationOptions(@Req() req: Request) {
    this.limit.check(req.ip || "unknown");
    return this.passkeys.authenticationOptions();
  }
  @Post("authentication/verify")
  async authenticate(
    @Req() req: Request,
    @Body() body: { challengeId: string; response: AuthenticationResponseJSON },
    @Res({ passthrough: true }) res: Response,
  ) {
    this.limit.check(req.ip || "unknown");
    const userId = await this.passkeys.authenticate(
      body?.challengeId,
      body?.response,
    );
    const accessToken = this.auth.issueAccessToken(userId);
    const refreshToken = await this.auth.issueRefreshToken(userId);
    setMediaAuthCookie(res, accessToken);
    return { accessToken, refreshToken };
  }
}
