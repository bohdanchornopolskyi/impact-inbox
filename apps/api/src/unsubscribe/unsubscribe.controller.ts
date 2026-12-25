import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
} from "@nestjs/common";
import { type UnsubscribePreviewData } from "@repo/shared";
import { Public } from "src/auth/decorators/public.decorator";
import { UnsubscribeDto } from "src/unsubscribe/dto/unsubscribe.dto";
import { UnsubscribeService } from "src/unsubscribe/unsubscribe.service";

@Public()
@Controller("unsubscribe")
export class UnsubscribeController {
  constructor(private readonly unsubscribeService: UnsubscribeService) {}

  // Mail scanners open links, so a GET must never unsubscribe anyone.
  @Get("preview")
  preview(@Query("token") token: unknown): Promise<UnsubscribePreviewData> {
    return this.unsubscribeService.preview(
      typeof token === "string" ? token : "",
    );
  }

  @Post()
  @HttpCode(200)
  unsubscribe(@Body() dto: UnsubscribeDto): Promise<UnsubscribePreviewData> {
    return this.unsubscribeService.unsubscribe(dto);
  }

  // RFC 8058 also allows multipart bodies, which aren't parsed here, so the body isn't checked.
  @Post("one-click/:token")
  @HttpCode(200)
  async oneClick(@Param("token") token: string): Promise<{ success: true }> {
    await this.unsubscribeService.unsubscribe({ token, list: true });
    return { success: true };
  }
}
