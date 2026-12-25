import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  UseGuards,
} from "@nestjs/common";
import {
  type CampaignAnalyticsData,
  type TemplateAnalyticsData,
} from "@repo/shared";
import { AnalyticsService } from "src/analytics/analytics.service";
import { WorkspaceGuard } from "src/workspaces/guards/workspace.guard";

@Controller("workspaces/:id")
@UseGuards(WorkspaceGuard)
export class AnalyticsController {
  constructor(private readonly analyticsService: AnalyticsService) {}

  @Get("campaigns/:campaignId/analytics")
  getCampaign(
    @Param("id") workspaceId: string,
    @Param("campaignId", ParseUUIDPipe) campaignId: string,
  ): Promise<CampaignAnalyticsData> {
    return this.analyticsService.getCampaignAnalytics(workspaceId, campaignId);
  }

  @Get("templates/:templateId/analytics")
  getTemplate(
    @Param("id") workspaceId: string,
    @Param("templateId", ParseUUIDPipe) templateId: string,
  ): Promise<TemplateAnalyticsData> {
    return this.analyticsService.getTemplateAnalytics(workspaceId, templateId);
  }
}
