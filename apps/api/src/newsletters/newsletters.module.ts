import { Module } from "@nestjs/common";
import { CampaignsModule } from "src/campaigns/campaigns.module";
import { NewslettersController } from "src/newsletters/newsletters.controller";
import { NewslettersService } from "src/newsletters/newsletters.service";
import { WorkspacesModule } from "src/workspaces/workspaces.module";

@Module({
  imports: [WorkspacesModule, CampaignsModule],
  controllers: [NewslettersController],
  providers: [NewslettersService],
})
export class NewslettersModule {}
