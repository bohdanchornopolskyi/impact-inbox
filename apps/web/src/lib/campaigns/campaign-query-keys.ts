import type { ListCampaignsQuery } from "@repo/shared";

export const campaignQueryKeys = {
  campaigns: (
    workspaceId: string,
    query: ListCampaignsQuery,
    token: string | null,
  ) => ["campaigns", workspaceId, query, token] as const,
  campaign: (workspaceId: string, campaignId: string, token: string | null) =>
    ["campaign", workspaceId, campaignId, token] as const,
  audience: (
    workspaceId: string,
    campaignId: string,
    listId: string | null,
    token: string | null,
  ) => ["campaign-audience", workspaceId, campaignId, listId, token] as const,
  sendProviders: (workspaceId: string, token: string | null) =>
    ["send-providers", workspaceId, token] as const,
};
