import { Body, Controller, Get, Inject, Param, ParseIntPipe, Patch, Post, Query, Req, UseGuards } from "@nestjs/common"
import { AuthGuard, type RequestWithUser } from "../auth/auth.guard"
import { AudioCommentsService } from "./audio-comments.service"
@Controller("api/v1/entries/:entryId/audio-comments")
@UseGuards(AuthGuard)
export class AudioCommentsController {
  @Inject(AudioCommentsService) private readonly comments!: AudioCommentsService
  @Get() list(@Param("entryId", ParseIntPipe) entryId: number, @Query("audio_asset_id") asset: string | undefined, @Req() req: RequestWithUser) { return this.comments.list(entryId, req.user!.id, asset === undefined ? undefined : Number(asset)) }
  @Post() create(@Param("entryId", ParseIntPipe) entryId: number, @Body() body: { assetId?: unknown; seconds?: unknown; body?: unknown }, @Req() req: RequestWithUser) { return this.comments.create(entryId, req.user!.id, body) }
  @Patch(":replyId") update(@Param("entryId", ParseIntPipe) entryId: number, @Param("replyId", ParseIntPipe) replyId: number, @Body() body: { body?: unknown; revision?: unknown; deleted?: unknown }, @Req() req: RequestWithUser) { return this.comments.update(entryId, replyId, req.user!.id, body) }
}
