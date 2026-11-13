import { CanActivate, Controller, ExecutionContext, Inject, Injectable, Post, Req, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common'
import { FileInterceptor } from '@nestjs/platform-express'
import { IMAGE_MULTIPART_OPTIONS } from '../../../uploads/images/image-policy'
import type { Request } from 'express'
import { AgentMediaService, MEDIA_MAX_BYTES } from './agent-media.service'
type UploadRequest = Request & { capture: Awaited<ReturnType<AgentMediaService['authorize']>> }
@Injectable()
export class AgentMediaGuard implements CanActivate {
  @Inject(AgentMediaService) private readonly media!: AgentMediaService
  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<UploadRequest>()
    request.capture = await this.media.authorize(request.headers.authorization)
    return true
  }
}
@Controller('api/agent-media')
export class AgentMediaController {
  @Inject(AgentMediaService) private readonly media!: AgentMediaService
  @Post()
  @UseGuards(AgentMediaGuard)
  @UseInterceptors(FileInterceptor('file', { storage: IMAGE_MULTIPART_OPTIONS.storage, limits: { fileSize: MEDIA_MAX_BYTES, files: 1, fields: 0 } }))
  save(@Req() request: UploadRequest, @UploadedFile() file: Express.Multer.File) { return this.media.save(request.capture, file) }
}
