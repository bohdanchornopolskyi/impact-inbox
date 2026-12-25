import { Get, Controller, Query } from "@nestjs/common";
import { type InvitePreviewData } from "@repo/shared";
import { Public } from "src/auth/decorators/public.decorator";
import { InvitePreviewQueryDto } from "src/invites/dto/invite-preview-query.dto";
import { InvitesService } from "src/invites/invites.service";

@Controller("invites")
export class InvitesController {
  constructor(private readonly invitesService: InvitesService) {}

  @Public()
  @Get("preview")
  preview(
    @Query() { token }: InvitePreviewQueryDto,
  ): Promise<InvitePreviewData> {
    return this.invitesService.preview(token);
  }
}
