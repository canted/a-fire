import { AudioAssetsModule } from "../audio-assets/audio-assets.module"
import { AudioCommentsController } from "./audio-comments.controller"
import { AudioCommentsService } from "./audio-comments.service"
import { Module } from "@nestjs/common"
import { AuthModule } from "../auth/auth.module"
import { BossModule } from "../../../queue/boss.module"
import { RealtimeModule } from "../../../realtime/realtime.module"
import { LinkPreviewsModule } from "../link-previews/link-previews.module"
import { RoomAccessModule } from "../rooms/room-access.module"
import { RepliesController } from "./replies.controller"
import { RepliesService } from "./replies.service"

@Module({
  imports: [AudioAssetsModule, AuthModule, BossModule, RealtimeModule, LinkPreviewsModule, RoomAccessModule],
  controllers: [RepliesController, AudioCommentsController],
  providers: [RepliesService, AudioCommentsService],
  exports: [RepliesService, AudioCommentsService],
})
export class RepliesModule {}
