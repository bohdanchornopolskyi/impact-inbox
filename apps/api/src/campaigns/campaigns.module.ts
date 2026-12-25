import { Module, ServiceUnavailableException } from "@nestjs/common";
import { BillingModule } from "src/billing/billing.module";
import { CampaignReadinessService } from "src/campaigns/campaign-readiness.service";
import { CampaignSendStore } from "src/campaigns/campaign-send.store";
import { CampaignSenderService } from "src/campaigns/campaign-sender.service";
import { CampaignsController } from "src/campaigns/campaigns.controller";
import { CampaignsService } from "src/campaigns/campaigns.service";
import {
  SEND_PROVIDER_LOOKUP,
  type SendProviderLookup,
} from "src/campaigns/send-provider-lookup";
import { SendQueueService } from "src/campaigns/send-queue.service";
import { SendWorkerService } from "src/campaigns/send-worker.service";
import { ContactsModule } from "src/contacts/contacts.module";
import { TemplatesModule } from "src/templates/templates.module";
import { WorkspacesModule } from "src/workspaces/workspaces.module";

const sendProvidersNotConnected: SendProviderLookup = {
  getForSending: () =>
    Promise.reject(
      new ServiceUnavailableException("Send providers aren't available yet."),
    ),
};

@Module({
  imports: [WorkspacesModule, BillingModule, TemplatesModule, ContactsModule],
  controllers: [CampaignsController],
  providers: [
    CampaignsService,
    CampaignReadinessService,
    CampaignSendStore,
    CampaignSenderService,
    SendQueueService,
    SendWorkerService,
    // Integration: import SendProvidersModule and use `useExisting: SendProvidersService`.
    { provide: SEND_PROVIDER_LOOKUP, useValue: sendProvidersNotConnected },
  ],
})
export class CampaignsModule {}
