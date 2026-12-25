import { Module } from "@nestjs/common";
import { BillingModule } from "src/billing/billing.module";
import { CampaignReadinessService } from "src/campaigns/campaign-readiness.service";
import { CampaignSendStore } from "src/campaigns/campaign-send.store";
import { CampaignSenderService } from "src/campaigns/campaign-sender.service";
import { CampaignsController } from "src/campaigns/campaigns.controller";
import { CampaignsService } from "src/campaigns/campaigns.service";
import { SendQueueService } from "src/campaigns/send-queue.service";
import { SendWorkerService } from "src/campaigns/send-worker.service";
import { ContactsModule } from "src/contacts/contacts.module";
import { SendProvidersModule } from "src/send-providers/send-providers.module";
import { TemplatesModule } from "src/templates/templates.module";
import { WorkspacesModule } from "src/workspaces/workspaces.module";

@Module({
  imports: [
    WorkspacesModule,
    BillingModule,
    TemplatesModule,
    ContactsModule,
    SendProvidersModule,
  ],
  controllers: [CampaignsController],
  providers: [
    CampaignsService,
    CampaignReadinessService,
    CampaignSendStore,
    CampaignSenderService,
    SendQueueService,
    SendWorkerService,
  ],
  exports: [CampaignsService],
})
export class CampaignsModule {}
