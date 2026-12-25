import { Module } from "@nestjs/common";
import { OverviewController } from "src/overview/overview.controller";
import { OverviewService } from "src/overview/overview.service";
import { WorkspacesModule } from "src/workspaces/workspaces.module";

@Module({
  imports: [WorkspacesModule],
  controllers: [OverviewController],
  providers: [OverviewService],
})
export class OverviewModule {}
