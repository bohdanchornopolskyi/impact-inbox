import { Module } from "@nestjs/common";
import { BillingModule } from "src/billing/billing.module";
import { EmailModule } from "src/email/email.module";
import { InvitesController } from "src/invites/invites.controller";
import { InvitesService } from "src/invites/invites.service";

@Module({
  imports: [EmailModule, BillingModule],
  controllers: [InvitesController],
  providers: [InvitesService],
  exports: [InvitesService],
})
export class InvitesModule {}
