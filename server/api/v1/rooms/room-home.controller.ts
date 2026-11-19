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
    const activity = await this.unseen.countRoomActivity(userId, id)
    const unseen = activity.entries
    const unseenEntryAuthors = await this.unseen.roomEntryAuthors(id, [...unseen.keys()])
    const unseenPostEntries = Object.fromEntries([...activity.posts].filter(([entryId]) => unseenEntryAuthors[String(entryId)] && unseenEntryAuthors[String(entryId)] !== String(userId)))
    // Own entries are never unseen; replies on them remain unseen independently.
    const unseenEntries = Object.fromEntries([...unseen].map(([entryId, count]) => [entryId, count - (activity.posts.get(entryId) ?? 0) + (unseenPostEntries[entryId] ?? 0)]).filter(([, count]) => count > 0))
    return { ...home, unseenEntries, unseenEntryAuthors, unseenPostEntries }
  }
}
