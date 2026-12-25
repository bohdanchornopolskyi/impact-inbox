import { Module } from "@nestjs/common";
import { EmailEventsService } from "src/tracking/email-events.service";
import { TrackingController } from "src/tracking/tracking.controller";
import { WebhooksController } from "src/tracking/webhooks.controller";
import { WebhooksService } from "src/tracking/webhooks.service";

@Module({
  controllers: [TrackingController, WebhooksController],
  providers: [EmailEventsService, WebhooksService],
})
export class TrackingModule {}
