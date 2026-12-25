import { Body, Controller, Post } from "@nestjs/common";
import {
  type InviteAcceptResultData,
  type UserProfileData,
} from "@repo/shared";
import { Public } from "src/auth/decorators/public.decorator";
import { CurrentUser } from "src/auth/decorators/current-user.decorator";
import { InviteAcceptDto } from "src/invites/dto/invite-accept.dto";
import { InviteAcceptService } from "src/invites/invite-accept.service";

@Controller("invites")
export class InviteAcceptController {
  constructor(private readonly inviteAcceptService: InviteAcceptService) {}

  @Public()
  @Post("accept")
  accept(
    @Body() dto: InviteAcceptDto,
    @CurrentUser() user?: UserProfileData,
  ): Promise<InviteAcceptResultData> {
    return this.inviteAcceptService.acceptInvite(dto, user);
  }
}
