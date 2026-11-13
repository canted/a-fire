import { Body, Controller, Get, Inject, Param, Post, Req, UseGuards } from '@nestjs/common'
import { AuthGuard, type AuthenticatedRequest } from '../auth/auth.guard'
import { AgentOAuthService } from './agent-oauth.service'
@Controller('api/v1/agent-authorization')
@UseGuards(AuthGuard)
export class AgentOAuthController {
  @Inject(AgentOAuthService) private readonly oauth!: AgentOAuthService
  @Get(':id') show(@Param('id') id: string) { return this.oauth.describe(id) }
  @Post(':id') decide(@Req() request: AuthenticatedRequest, @Param('id') id: string, @Body() input: { approve: boolean; project_id?: number; room_id?: number; reporting_consent?: boolean }) {
    return this.oauth.decide(request.user.id, id, input)
  }
}
