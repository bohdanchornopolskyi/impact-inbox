import type {
  CampaignAnalyticsData,
  TemplateAnalyticsData,
} from "@repo/shared";
import { apiRequest } from "@/lib/api-client";

export function getCampaignAnalytics(
  token: string,
  workspaceId: string,
  campaignId: string,
): Promise<CampaignAnalyticsData> {
  return apiRequest<CampaignAnalyticsData>(
    `/workspaces/${workspaceId}/campaigns/${campaignId}/analytics`,
    { token },
  );
}

export function getTemplateAnalytics(
  token: string,
  workspaceId: string,
  templateId: string,
): Promise<TemplateAnalyticsData> {
  return apiRequest<TemplateAnalyticsData>(
    `/workspaces/${workspaceId}/templates/${templateId}/analytics`,
    { token },
  );
}
