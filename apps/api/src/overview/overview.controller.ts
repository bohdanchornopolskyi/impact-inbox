import { Controller, Get, Param, UseGuards } from "@nestjs/common";
import { type WorkspaceOverviewData } from "@repo/shared";
import { OverviewService } from "src/overview/overview.service";
import { WorkspaceGuard } from "src/workspaces/guards/workspace.guard";

@Controller("workspaces/:id/overview")
@UseGuards(WorkspaceGuard)
export class OverviewController {
  constructor(private readonly overviewService: OverviewService) {}

  @Get()
  get(@Param("id") workspaceId: string): Promise<WorkspaceOverviewData> {
    return this.overviewService.get(workspaceId);
  }
}
