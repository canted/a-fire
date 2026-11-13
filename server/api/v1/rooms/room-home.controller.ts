import { RoomEventsService } from "./room-events.service"
import { UnseenContentService } from "../unseen/unseen-content.service"
import { RoomsService } from "./rooms.service"
import type { UpdateRoomFeedbackSettingsInput } from "./room-feedback-settings"
import { Body, Controller, Get, Inject, Param, ParseIntPipe, Patch, Query, Req, UseGuards } from "@nestjs/common"
import type { Request } from "express"
import { AuthGuard, type RequestWithUser } from "../auth/auth.guard"
import { BoardsDetailService } from "../boards/boards.detail.service"

/** Room identity owns this read; legacy Board routes adapt the same preview owner. */
@Controller("api/v1/rooms")
@UseGuards(AuthGuard)
export class RoomHomeController {
  @Inject(UnseenContentService)
  private readonly unseen!: UnseenContentService

  @Inject(BoardsDetailService)
  private readonly detail!: BoardsDetailService

  @Inject(RoomsService)
  private readonly rooms!: RoomsService

  @Inject(RoomEventsService)
  private readonly events!: RoomEventsService

  @Get(":id/events")
  roomEvents(@Param("id", ParseIntPipe) id: number, @Req() request: Request, @Query("cursor") cursor?: string) {
    return this.events.list(id, (request as RequestWithUser).user?.id ?? 0, cursor)
  }

  @Patch(":id/feedback-settings")
  updateFeedbackSettings(@Param("id", ParseIntPipe) id: number, @Req() request: Request, @Body() body: UpdateRoomFeedbackSettingsInput) {
    return this.rooms.updateFeedbackSettings(id, (request as RequestWithUser).user?.id ?? 0, body ?? {})
  }

  @Get(":id/home")
  async home(@Param("id", ParseIntPipe) id: number, @Req() request: Request) {
    const userId = (request as RequestWithUser).user?.id ?? 0
    const home = await this.detail.fetchRoomHome(id, userId)
    const unseen = await this.unseen.countRoomEntries(userId, id)
    return { ...home, unseenEntries: Object.fromEntries(unseen) }
  }
}
