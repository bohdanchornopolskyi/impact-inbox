import { Module } from "@nestjs/common";
import { InviteAcceptController } from "src/invites/invite-accept.controller";
import { InviteAcceptService } from "src/invites/invite-accept.service";
import { InvitesModule } from "src/invites/invites.module";
import { MembershipModule } from "src/membership/membership.module";
import { OnboardingModule } from "src/onboarding/onboarding.module";

@Module({
  imports: [InvitesModule, MembershipModule, OnboardingModule],
  controllers: [InviteAcceptController],
  providers: [InviteAcceptService],
})
export class InviteAcceptModule {}
