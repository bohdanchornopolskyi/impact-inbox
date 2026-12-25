import { Module } from "@nestjs/common";
import { AnalyticsController } from "src/analytics/analytics.controller";
import { AnalyticsService } from "src/analytics/analytics.service";
import { WorkspacesModule } from "src/workspaces/workspaces.module";

@Module({
  imports: [WorkspacesModule],
  controllers: [AnalyticsController],
  providers: [AnalyticsService],
})
export class AnalyticsModule {}
