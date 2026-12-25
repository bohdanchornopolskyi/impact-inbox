import type {
  CampaignData,
  CampaignDetailData,
  CreateCampaignInput,
  ListCampaignsQuery,
  TestSendInput,
  UpdateCampaignInput,
} from "@repo/shared";
import { apiRequest } from "@/lib/api-client";

function campaignsPath(workspaceId: string, suffix = ""): string {
  return `/workspaces/${workspaceId}/campaigns${suffix}`;
}

export function listCampaigns(
  token: string,
  workspaceId: string,
  query: ListCampaignsQuery = {},
): Promise<CampaignData[]> {
  const params = new URLSearchParams();
  if (query.search) params.set("search", query.search);
  if (query.status) params.set("status", query.status);
  if (query.templateId) params.set("templateId", query.templateId);
  if (query.newsletterId) params.set("newsletterId", query.newsletterId);
  if (query.limit) params.set("limit", String(query.limit));
  const qs = params.toString();
  return apiRequest<CampaignData[]>(
    `${campaignsPath(workspaceId)}${qs ? `?${qs}` : ""}`,
    { token },
  );
}

export function getCampaign(
  token: string,
  workspaceId: string,
  campaignId: string,
): Promise<CampaignDetailData> {
  return apiRequest<CampaignDetailData>(
    campaignsPath(workspaceId, `/${campaignId}`),
    { token },
  );
}

export function getCampaignAudience(
  token: string,
  workspaceId: string,
  campaignId: string,
): Promise<{ eligibleCount: number }> {
  return apiRequest<{ eligibleCount: number }>(
    campaignsPath(workspaceId, `/${campaignId}/audience`),
    { token },
  );
}

export function createCampaign(
  token: string,
  workspaceId: string,
  input: CreateCampaignInput,
): Promise<CampaignDetailData> {
  return apiRequest<CampaignDetailData>(campaignsPath(workspaceId), {
    token,
    method: "POST",
    body: input,
  });
}

export function updateCampaign(
  token: string,
  workspaceId: string,
  campaignId: string,
  input: UpdateCampaignInput,
): Promise<CampaignDetailData> {
  return apiRequest<CampaignDetailData>(
    campaignsPath(workspaceId, `/${campaignId}`),
    { token, method: "PATCH", body: input },
  );
}

export function deleteCampaign(
  token: string,
  workspaceId: string,
  campaignId: string,
): Promise<unknown> {
  return apiRequest<unknown>(campaignsPath(workspaceId, `/${campaignId}`), {
    token,
    method: "DELETE",
  });
}

export function sendCampaign(
  token: string,
  workspaceId: string,
  campaignId: string,
): Promise<CampaignDetailData> {
  return apiRequest<CampaignDetailData>(
    campaignsPath(workspaceId, `/${campaignId}/send`),
    { token, method: "POST" },
  );
}

export function scheduleCampaign(
  token: string,
  workspaceId: string,
  campaignId: string,
  input: { scheduledAt: string },
): Promise<CampaignDetailData> {
  return apiRequest<CampaignDetailData>(
    campaignsPath(workspaceId, `/${campaignId}/schedule`),
    { token, method: "POST", body: input },
  );
}

export function cancelCampaign(
  token: string,
  workspaceId: string,
  campaignId: string,
): Promise<CampaignDetailData> {
  return apiRequest<CampaignDetailData>(
    campaignsPath(workspaceId, `/${campaignId}/cancel`),
    { token, method: "POST" },
  );
}

export function duplicateCampaign(
  token: string,
  workspaceId: string,
  campaignId: string,
): Promise<CampaignDetailData> {
  return apiRequest<CampaignDetailData>(
    campaignsPath(workspaceId, `/${campaignId}/duplicate`),
    { token, method: "POST" },
  );
}

export function testSendCampaign(
  token: string,
  workspaceId: string,
  campaignId: string,
  input: TestSendInput = {},
): Promise<{ sentTo: string }> {
  return apiRequest<{ sentTo: string }>(
    campaignsPath(workspaceId, `/${campaignId}/test-send`),
    { token, method: "POST", body: input },
  );
}
