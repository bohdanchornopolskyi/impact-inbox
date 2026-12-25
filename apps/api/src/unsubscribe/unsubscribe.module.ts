import { Module } from "@nestjs/common";
import { UnsubscribeController } from "src/unsubscribe/unsubscribe.controller";
import { UnsubscribeService } from "src/unsubscribe/unsubscribe.service";

@Module({
  controllers: [UnsubscribeController],
  providers: [UnsubscribeService],
})
export class UnsubscribeModule {}
